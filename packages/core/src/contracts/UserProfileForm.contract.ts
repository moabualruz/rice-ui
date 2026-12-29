import type { AuthProfileField } from '../authProfile.js';
import type { AuthPasswordPolicy } from '../authRealm.js';
import type { AuthAction, AuthFormTarget, PasswordPolicyLabels } from './authTypes.js';
import { defaultPasswordPolicyLabels } from './authTypes.js';

// The UserProfileForm contract: the Keycloak declarative user profile as a form, for registration, update profile,
// identity provider review and the in-app profile screen. Web (packages/web/src/auth/UserProfileForm.tsx) and native
// (packages/native/src/auth/UserProfileForm.tsx). The fields come from core `normalizeUserProfile` (theme context or
// Account REST metadata); groups become sections with their header and description; each field is checked on blur with
// core `validateProfileField`, and a server error for the field wins. Posted names are the attribute names (a
// multivalued attribute posts one value per input under the same name), `password` and `password-confirm`.

export type UserProfileFormLabels = PasswordPolicyLabels & {
  submit: string;
  submitting: string;
  password: string;
  passwordConfirm: string;
  passwordMismatch: string;
  addValue: string;
  removeValue: string;
  choose: string;
  // Problem templates: {label} is the field label, {min} and {max} the bound.
  required: string;
  lengthMin: string;
  lengthMax: string;
  pattern: string;
  email: string;
  uri: string;
  integer: string;
  number: string;
  numberMin: string;
  numberMax: string;
  option: string;
  valuesMin: string;
  valuesMax: string;
};

export const defaultUserProfileFormLabels: UserProfileFormLabels = {
  ...defaultPasswordPolicyLabels,
  submit: 'Save',
  submitting: 'Saving',
  password: 'Password',
  passwordConfirm: 'Confirm password',
  passwordMismatch: 'The passwords do not match.',
  addValue: 'Add {label}',
  removeValue: 'Remove {label} {index}',
  choose: 'Choose',
  required: '{label} is required.',
  lengthMin: '{label} needs at least {min} characters.',
  lengthMax: '{label} allows at most {max} characters.',
  pattern: '{label} is not in the expected format.',
  email: '{label} is not a valid email address.',
  uri: '{label} is not a valid address.',
  integer: '{label} must be a whole number.',
  number: '{label} must be a number.',
  numberMin: '{label} must be at least {min}.',
  numberMax: '{label} must be at most {max}.',
  option: 'Choose one of the listed values for {label}.',
  valuesMin: '{label} needs at least {min} values.',
  valuesMax: '{label} allows at most {max} values.',
};

export type UserProfileFormValues = { attributes: Record<string, string[]>; password?: string };

export type UserProfileFormProps = AuthFormTarget & {
  fields: AuthProfileField[];
  /** Controlled values per attribute; leave out for an uncontrolled form that starts from the fields' values. */
  values?: Record<string, string[]>;
  onChange?: (values: Record<string, string[]>) => void;
  /** Server errors per field name, plain text (`password` and `password-confirm` included). */
  errors?: Record<string, string>;
  /** Adds the password and confirmation fields with the policy hints (registration). */
  password?: { policy?: AuthPasswordPolicy; confirm: boolean };
  /** The username and email the notUsername and notEmail hints compare against. */
  identity?: { username?: string; email?: string };
  /** Secondary actions under the submit (Back to login, Cancel). */
  actions?: AuthAction[];
  isPending?: boolean;
  /** Called with valid values when there is no formAction. On web, rejection announces the errors and focuses the first invalid control. */
  onSubmit?: (values: UserProfileFormValues) => void;
  labels?: Partial<UserProfileFormLabels>;
  testID?: string;
};
