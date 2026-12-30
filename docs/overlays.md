# Overlays

Ticket rice-ui-v1/16. Popover, Menu, Tooltip, Drawer, ConfirmDialog, Toast and Notice on the web; Drawer, Menu,
ConfirmDialog, Toast, Notice and Tooltip on native. This page is the decision record; the evidence section is filled from
the runs named in the ticket.

## Components

| Web (`@moabualruz/rice-ui-web`) | Native (`@moabualruz/rice-ui-native`) | Notes |
| --- | --- | --- |
| `Popover` (non-modal panel) | `Drawer` | The web panel is anchored to its trigger; the native content opens in a bottom sheet. |
| `Menu` | `Menu` | The web menu is named by its trigger; the native menu is a sheet of 48 point rows. |
| `Tooltip` | `Tooltip` | A tooltip needs hover or focus; touch has neither, so `Tooltip` is the accessibility hint plus a long press bubble. |
| `Drawer` | `Drawer` | A modal detail panel (inline start or end on the web, bottom on native). |
| `ConfirmDialog` | `ConfirmDialog` | An alertdialog with an impact preview slot, destructive styling and an optional typed confirmation. |
| `createToastQueue`, `ToastRegion` | `createToastQueue`, `ToastRegion` | One policy, `@moabualruz/rice-ui-core/toast`. |
| `Notice` | `Notice` | The inline counterpart of a toast. |

Select and ComboBox popovers already exist (ticket 15) and are covered by the overlay keyboard specs through the shared
`Popover` surface.

## Toast policy (OQ-5)

One module per platform wraps the toast engine; both obey `@moabualruz/rice-ui-core/toast`:

- politeness follows the tone: danger is an assertive alert, every other tone a polite status;
- danger toasts and toasts with an action never close by themselves; others close after 6000 ms (never below 5000 ms);
- timers pause while the pointer is over the region or focus is inside it (web), while a finger is down or a button has
  focus (native). Unmounting the native region releases touch and focus holds. A screen reader keeps timers paused independently (WCAG 2.2.1);
- at most three show at once (the `limit` option), newest first;
- entrance motion follows `--dur-base`, which is 0 under `prefers-reduced-motion` (web) and under reduce motion (native).

On the web the list fits within the viewport. Tab reaches the list when it overflows, then the newest toast
and its controls. A new toast scrolls the list to the start unless focus is inside another toast.

For reduced motion and screen reader support, a setting change takes precedence over a delayed initial read.
If the initial read fails, the current value stays in effect and the listener continues to receive changes.

The web module is `packages/web/src/overlays/toast.tsx`, the only file that imports React Aria's `UNSTABLE_Toast*`
exports (present in 1.23.0 with the prefix). `toast.contract.test.tsx` fails when the installed
`react-aria-components` is not the exact pin (`1.23.0`, now an exact dependency) or an export the module needs
changes. The recorded fallback is `sonner` 2.0.8 (MIT) behind the same two names.

## Reuse decisions

| Candidate | License | Decision |
| --- | --- | --- |
| React Aria Components 1.22.1 `Popover`, `Menu`, `Tooltip`, `Modal`, toast | Apache-2.0 | Web base for every web overlay. |
| `sonner` 2.0.8 | MIT | Recorded web fallback for the toast module; not installed. |
| `@gorhom/bottom-sheet` 5.2.14 | MIT | Not adopted: peers `react-native-reanimated` and `react-native-gesture-handler` (native modules and a gesture root). Owned `Drawer` on `Modal`. |
| `@react-native-menu/menu` 2.0.0 | MIT | Not adopted: a native module drawing the platform menu; the app cannot control the accessibility name, order or tokens, and the last release is 2025-09. Owned `Menu` sheet. |
| `sonner-native` 0.27.0 | MIT | Not adopted: peers reanimated, gesture-handler, safe-area-context, screens, svg and worklets (six native modules). Owned toast on the shared store and core `Animated`. |
| `react-native-reanimated` 4.5.1 (Expo SDK 57 version) | MIT | Not adopted for the toast: needs the worklets runtime for an opacity and translate animation that the native driver of core `Animated` already does. |

## Focus and dismissal

- Web: React Aria returns focus to the trigger when a popover, menu, tooltip, modal or drawer closes; Escape closes all of
  them; an outside press closes `Popover`, `Menu` and `Drawer` but not an `alertdialog` (`ConfirmDialog`).
- Native: Android Back and the iOS escape gesture call `onClose` or `onRequestClose` (a `Modal` request, and
  `onAccessibilityEscape` on the sheet). `returnFocusRef` puts screen reader focus back on the opener after the overlay
  has left (`packages/native/src/overlays/focus.ts`).

The native dialog fits above the keyboard. The title, content and actions scroll together, including when
large text wraps the buttons. A tap can activate an action while the keyboard is open. With reduced motion
enabled, dialogs, drawers and menus open without animation.

## Confirmation lifecycle (0.3.0)

An uncontrolled `ConfirmDialog` uses a `Button` trigger (rendered as the internal React Aria trigger) and does not receive `isOpen`. Confirm invokes `onConfirm` once and
closes immediately, including when the callback returns a promise; Cancel and Escape close without confirming. A controlled dialog
passes `isOpen` with `onOpenChange` and the owner must apply the requested state. Keep the trigger's React key stable if focus must
return to it: replacing that element after an API response removes the original focus target. Typed confirmation is cleared on
open-state transitions, including Cancel and Escape, so reopening always requires a new acknowledgement.

The rice-edit 0.2.0 report of buttons leaving an uncontrolled dialog open could not be reproduced: pointer press, async callbacks,
parent updates and keyed trigger replacement all dismissed in Chromium. No original failing usage was retained. The regression did
find a separate defect: Cancel and Escape kept the typed phrase on reopen, enabling a destructive action without retyping. Four
Chromium cases failed before the reset fix and passed afterwards. The async keyed-trigger case also confirmed the documented focus
limitation; it is not claimed to restore focus to an element that no longer exists. `overlays.spec.ts` has 14 confirmation tests at
desktop and 200 percent zoom; `ConfirmDialog.test.tsx` has 7 unit tests. React Aria Components 1.22.1 (Apache-2.0) remains the base.

## Evidence

All local, 2026-10-12 and 2026-10-13, this MacBook. Hosted CI runs no device flows.

- Web unit and axe (jsdom): `packages/web/src/overlays/*.test.tsx`, 31 tests; the toast contract test pins React Aria Components.
- Web real browser (Chromium, Playwright): `packages/web/e2e/overlays.spec.ts` (6 specs at the desktop width and at 640 CSS
  px with a device scale factor of 2) and the all-stories specs (axe in 3 themes x 2 modes at 320, 768 and 1280 px, reflow,
  target size, forced colors, reduced motion) with `STORY_FILTER='^overlays-'`: 82 passed, the only failure being the
  catalog size assertion that a filtered list cannot meet.
- Core policy: `packages/core/src/toast.test.ts`, 20 tests (policy table, store ordering, limit, pause and resume).
- Native unit (RNTL): `packages/native/src/overlays/overlays.test.tsx`, 17 tests.
- Maestro overlay flow, `apps/native-playground/.maestro/overlays.yaml`, release builds of the catalog screen: Android
  emulator (AVD rice-ui-p05, emulator-5558, API 36) exit 0, 89 steps, 115 s; iPhone 17 simulator (iOS 27.0) exit 0, 88
  steps, 128 s. Logs and four screenshots per platform are in `docs/prototype-evidence/overlays/`. An earlier Android attempt
  failed twice at launch with `device offline` (the emulator dropped its adb connection under host load) and was rerun
  unchanged; it is not a product result.
- TalkBack 16 on the Pixel 7 emulator (`apps/native-playground/a11y/android-overlays-scenarios.sh`, 11 checks, 0 failures):
  opening the sheet speaks its heading and content; the traversal is heading, content, Close and never the page behind;
  Back closes it and the opener (Open filters) is spoken again; the menu rows are spoken as menu items, the disabled row as
  disabled, the section title as a heading; an error and a status toast are spoken when they appear; a status toast is still
  reachable 9 seconds after it appeared (with a screen reader on the timer is paused). `uiautomator` restarts TalkBack, so
  coordinates are read with TalkBack off and the observed part uses injected taps and TalkBack's own log. The verbosity
  preset was `pref_verbosity_preset_value_high` before and after the run (`android-verbosity.txt`).
- VoiceOver on the iPhone 17 simulator (`ios-overlays-scenarios.sh`, 15 checks, 0 failures): the focus targets are the sheet
  heading, content and Close, the menu rows and heading, the confirm dialog title, preview and both actions, and none of the
  page behind. Only the focus target is captured (label and frame), not the spoken role; the escape gesture cannot be
  synthesized, so closing by it is covered by the unit test of `onAccessibilityEscape`.

## Findings that changed the code

- A toast container with `role="alert"` is merged by TalkBack into one node whose label includes the Dismiss button; the role
  now sits on the text container only.
- `setAccessibilityFocus` on a wrapper View that is not an accessibility element does nothing, so TalkBack went to the top of
  the page after Back. `Button` now forwards its ref and `returnFocusRef` takes the Pressable itself.
- A scrolling popover or preview region was flagged by axe (`scrollable-region-focusable`); `useScrollFocus` makes it a tab
  stop only while it overflows.
