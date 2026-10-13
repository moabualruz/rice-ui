use core_foundation::base::TCFType;
use security_framework::base::Error;
use security_framework::os::macos::keychain::{SecKeychain, SecPreferencesDomain};
use security_framework_sys::base::SecKeychainRef;

#[link(name = "Security", kind = "framework")]
extern "C" {
    fn SecKeychainGetStatus(keychain: SecKeychainRef, status: *mut u32) -> i32;
}
use security_framework_sys::keychain::{
    SecKeychainGetUserInteractionAllowed, SecKeychainSetUserInteractionAllowed,
};
use std::sync::Mutex;

static KEYCHAIN_INTERACTION: Mutex<()> = Mutex::new(());

pub fn status_error(status: i32) -> &'static str {
    match status {
        -25308 => "session-storage-locked", // errSecInteractionNotAllowed
        -25291 | -25294 => "session-storage-unavailable", // errSecNotAvailable, errSecNoSuchKeychain
        _ => "session-storage-unavailable",
    }
}

struct InteractionGuard {
    previous: u8,
    restored: bool,
}

impl InteractionGuard {
    fn enter() -> Result<Self, &'static str> {
        let mut previous = 0;
        native_result(unsafe { SecKeychainGetUserInteractionAllowed(&mut previous) })?;
        native_result(unsafe { SecKeychainSetUserInteractionAllowed(0) })?;
        Ok(Self {
            previous,
            restored: false,
        })
    }

    fn restore(&mut self) -> Result<(), &'static str> {
        native_result(unsafe { SecKeychainSetUserInteractionAllowed(self.previous) })?;
        self.restored = true;
        Ok(())
    }
}

impl Drop for InteractionGuard {
    fn drop(&mut self) {
        if !self.restored {
            let _ = unsafe { SecKeychainSetUserInteractionAllowed(self.previous) };
        }
    }
}

fn native_result(status: i32) -> Result<(), &'static str> {
    if status == 0 {
        Ok(())
    } else {
        Err(status_error(status))
    }
}

pub fn noninteractive<T>(
    operation: impl FnOnce() -> Result<T, &'static str>,
) -> Result<T, &'static str> {
    // Keyring v1 uses legacy file-keychain calls. The UI flag is process-wide, so
    // serialize the entire operation and restore its prior value before unlocking.
    let _lock = KEYCHAIN_INTERACTION
        .lock()
        .map_err(|_| "session-storage-unavailable")?;
    guarded(operation)
}

fn guarded<T>(operation: impl FnOnce() -> Result<T, &'static str>) -> Result<T, &'static str> {
    let mut interaction = InteractionGuard::enter()?;
    let result = operation();
    interaction.restore()?;
    result
}

fn ensure_unlocked(keychain: &SecKeychain) -> Result<(), &'static str> {
    let mut status = 0;
    native_result(unsafe { SecKeychainGetStatus(keychain.as_concrete_TypeRef(), &mut status) })?;
    if status & 1 == 0 {
        Err("session-storage-locked")
    } else {
        Ok(())
    }
}

fn keychain_operation<T>(
    keychain: &SecKeychain,
    operation: impl FnOnce() -> Result<T, &'static str>,
) -> Result<T, &'static str> {
    ensure_unlocked(keychain)?;
    operation()
}

pub fn credential_operation<T>(
    operation: impl FnOnce() -> Result<T, &'static str>,
) -> Result<T, &'static str> {
    noninteractive(|| {
        // Legacy reads can report errSecAuthFailed when locked, and deletion can
        // succeed while locked. Check the User keychain before every operation.
        let keychain = SecKeychain::default_for_domain(SecPreferencesDomain::User)
            .map_err(|error| status_error(error.code()))?;
        keychain_operation(&keychain, operation)
    })
}

pub fn storage_error(error: keyring::Error) -> &'static str {
    match error {
        keyring::Error::NoStorageAccess(error) | keyring::Error::PlatformFailure(error) => error
            .downcast_ref::<Error>()
            .map(|error| status_error(error.code()))
            .unwrap_or("session-storage-unavailable"),
        _ => "session-storage-unavailable",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use core_foundation::base::TCFType;
    use security_framework::item::{ItemClass, ItemSearchOptions};
    use security_framework::os::macos::keychain::{CreateOptions, SecKeychain};
    use security_framework::os::macos::passwords::find_generic_password;
    use security_framework_sys::base::SecKeychainRef;
    use std::path::PathBuf;
    use std::process::Command;
    use std::time::Instant;

    #[link(name = "Security", kind = "framework")]
    extern "C" {
        fn SecKeychainLock(keychain: SecKeychainRef) -> i32;
        fn SecKeychainDelete(keychain: SecKeychainRef) -> i32;
        fn SecKeychainGetStatus(keychain: SecKeychainRef, status: *mut u32) -> i32;
    }

    fn allowed() -> bool {
        SecKeychain::user_interaction_allowed().expect("interaction state unavailable")
    }

    #[test]
    fn native_statuses_are_typed_and_sanitized_in_both_keyring_variants() {
        for (status, expected) in [
            (-25308, "session-storage-locked"),
            (-25291, "session-storage-unavailable"),
            (-25294, "session-storage-unavailable"),
            (-25292, "session-storage-unavailable"),
            (-25293, "session-storage-unavailable"),
        ] {
            assert_eq!(
                storage_error(keyring::Error::NoStorageAccess(Box::new(Error::from_code(
                    status
                )))),
                expected
            );
            assert_eq!(
                storage_error(keyring::Error::PlatformFailure(Box::new(Error::from_code(
                    status
                )))),
                expected
            );
        }
        assert_eq!(
            storage_error(keyring::Error::NoStorageAccess(Box::new(
                std::io::Error::other("private-backend-detail")
            ))),
            "session-storage-unavailable"
        );
    }

    #[test]
    fn noninteractive_restores_prior_state_on_success_and_error() {
        let _lock = KEYCHAIN_INTERACTION.lock().unwrap();
        let mut original = InteractionGuard::enter().unwrap();
        for initial in [false, true] {
            native_result(unsafe { SecKeychainSetUserInteractionAllowed(u8::from(initial)) })
                .unwrap();
            for fails in [false, true] {
                let result = guarded(|| {
                    assert!(!allowed());
                    if fails {
                        Err("fixture-failure")
                    } else {
                        Ok(())
                    }
                });
                assert_eq!(allowed(), initial);
                assert_eq!(result.is_err(), fails);
            }
            {
                let _guard = InteractionGuard::enter().unwrap();
                assert!(!allowed());
            }
            assert_eq!(allowed(), initial);
        }
        original.restore().unwrap();
    }

    #[test]
    fn concurrent_operations_keep_interaction_disabled_until_each_finishes() {
        let threads: Vec<_> = (0..8)
            .map(|_| {
                std::thread::spawn(|| {
                    noninteractive(|| {
                        assert!(!allowed());
                        std::thread::yield_now();
                        assert!(!allowed());
                        Ok(())
                    })
                    .unwrap();
                })
            })
            .collect();
        for thread in threads {
            thread.join().unwrap();
        }
    }

    fn owner_metadata() -> (Vec<u8>, Vec<u8>) {
        let inspect = |args: &[&str]| {
            let output = Command::new("/usr/bin/security")
                .args(args)
                .output()
                .unwrap();
            assert!(
                output.status.success(),
                "keychain metadata inspection failed"
            );
            output.stdout
        };
        (
            inspect(&["default-keychain", "-d", "user"]),
            inspect(&["list-keychains", "-d", "user"]),
        )
    }

    struct DisposableKeychain {
        keychain: SecKeychain,
        directory: PathBuf,
        path: PathBuf,
    }

    impl DisposableKeychain {
        fn remove(&self) -> Result<(), &'static str> {
            native_result(unsafe { SecKeychainDelete(self.keychain.as_concrete_TypeRef()) })?;
            for path in [self.path.clone(), self.path.with_extension("keychain-db")] {
                if path.exists() {
                    std::fs::remove_file(path).map_err(|_| "fixture-cleanup-failed")?;
                }
            }
            std::fs::remove_dir(&self.directory).map_err(|_| "fixture-cleanup-failed")?;
            Ok(())
        }
    }

    impl Drop for DisposableKeychain {
        fn drop(&mut self) {
            if self.directory.exists() {
                let _ = self.remove();
            }
        }
    }

    #[test]
    #[ignore = "creates and locks only a disposable keychain under RICE_KEYCHAIN_PROOF_ROOT"]
    fn disposable_locked_keychain_fails_without_interaction() {
        use std::fmt::Write;
        let root = PathBuf::from(
            std::env::var_os("RICE_KEYCHAIN_PROOF_ROOT").expect("proof root required"),
        );
        assert!(root.is_absolute() && root.is_dir());
        let before = owner_metadata();
        let directory = root.join(format!("rice-keychain-{}", std::process::id()));
        std::fs::create_dir(&directory).expect("fresh fixture directory required");
        let path = directory.join("disposable.keychain");
        let mut random = [0u8; 32];
        security_framework::random::SecRandom::default()
            .copy_bytes(&mut random)
            .unwrap();
        let mut password = String::new();
        for byte in random {
            write!(&mut password, "{byte:02x}").unwrap();
        }
        let keychain = noninteractive(|| {
            CreateOptions::new()
                .password(&password)
                .prompt_user(false)
                .create(&path)
                .map_err(|error| status_error(error.code()))
        })
        .expect("disposable keychain creation failed");
        let fixture = DisposableKeychain {
            keychain,
            directory,
            path,
        };
        drop(password);
        assert_eq!(owner_metadata(), before, "creation changed owner metadata");
        let service = "com.rice.ui.disposable-proof";
        let account = "public-fixture";
        let native_error = |error: Error| {
            println!("disposable native OSStatus={}", error.code());
            status_error(error.code())
        };
        noninteractive(|| {
            fixture
                .keychain
                .set_generic_password(service, account, b"public-nonsecret-fixture")
                .map_err(native_error)
        })
        .unwrap();
        assert_eq!(owner_metadata(), before);
        native_result(unsafe { SecKeychainLock(fixture.keychain.as_concrete_TypeRef()) }).unwrap();
        let started = Instant::now();
        let read = noninteractive(|| {
            keychain_operation(&fixture.keychain, || {
                find_generic_password(Some(&[fixture.keychain.clone()]), service, account)
                    .map(|_| ())
                    .map_err(native_error)
            })
        });
        let write = noninteractive(|| {
            keychain_operation(&fixture.keychain, || {
                fixture
                    .keychain
                    .set_generic_password(service, account, b"public-update-fixture")
                    .map_err(native_error)
            })
        });
        let clear = noninteractive(|| {
            keychain_operation(&fixture.keychain, || {
                ItemSearchOptions::new()
                    .keychains(&[fixture.keychain.clone()])
                    .class(ItemClass::generic_password())
                    .service(service)
                    .account(account)
                    .delete()
                    .map_err(native_error)
            })
        });
        assert_eq!(read, Err("session-storage-locked"));
        assert_eq!(write, Err("session-storage-locked"));
        assert_eq!(clear, Err("session-storage-locked"));
        let mut status = 0;
        native_result(unsafe {
            SecKeychainGetStatus(fixture.keychain.as_concrete_TypeRef(), &mut status)
        })
        .unwrap();
        assert_eq!(status & 1, 0, "disposable keychain was unlocked");
        assert_eq!(owner_metadata(), before, "proof changed owner metadata");
        let elapsed = started.elapsed();
        fixture
            .remove()
            .expect("disposable keychain cleanup failed");
        assert!(!fixture.directory.exists());
        assert_eq!(owner_metadata(), before, "cleanup changed owner metadata");
        println!("locked get/set/clear typed; keychain stayed locked; owner metadata unchanged; fixture removed; elapsed={elapsed:?}");
    }
}
