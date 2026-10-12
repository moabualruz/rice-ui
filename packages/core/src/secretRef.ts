// The family secret reference scheme (rice-contracts config/v1 secret-ref, v1.1.0): a reference names where a secret
// lives and never holds the value. openbao:// is canonical; bao:// and sops:// are deprecated aliases that normalize
// to openbao://; env:, file: and stdin keep their form. Headless and DOM free.
//
// The patterns below are the contract's, character for character. A string that is not a reference is not parsed
// further and is never echoed back: a caller that mistook a credential for a reference must not see it again in an
// error message, a log line or a stored draft.

const OPENBAO = /^openbao:\/\/[a-z0-9][a-z0-9_-]*(\/[A-Za-z0-9._-]+)+#[A-Za-z0-9._-]+$/;
const BAO = /^bao:\/\/[a-z0-9][a-z0-9_-]*(\/[A-Za-z0-9._-]+)+#[A-Za-z0-9._-]+$/;
const SOPS = /^sops:\/\/[a-z0-9][a-z0-9_-]*(\/[A-Za-z0-9._-]+)+#[A-Za-z0-9._-]+$/;
const ENV = /^env:[A-Z_][A-Z0-9_]*$/;
const FILE = /^file:[^\s#]+$/;
const STDIN = /^stdin(:[a-z][a-z0-9-]*)?$/;

export type SecretScheme = 'openbao' | 'bao' | 'sops' | 'env' | 'file' | 'stdin';

export type SecretRef = {
  /** The reference as entered (the string form; a file object is read through its ref). */
  input: string;
  scheme: SecretScheme;
  /** The canonical form: the alias scheme replaced by openbao. */
  canonical: string;
  /** Set for the two deprecated aliases. */
  aliasOf?: 'openbao';
  deprecated?: true;
  /** True for a file reference given with its permission-check flag; the string form implies true. */
  permissionCheck?: boolean;
};

export type FileRefObject = { ref: string; permissionCheck: boolean };

/** parseSecretRef reads a reference string or a file reference object; it returns undefined for anything else. */
export function parseSecretRef(input: unknown): SecretRef | undefined {
  if (typeof input === 'object' && input !== null && !Array.isArray(input)) {
    const { ref, permissionCheck, ...rest } = input as Record<string, unknown>;
    if (typeof ref !== 'string' || typeof permissionCheck !== 'boolean' || Object.keys(rest).length > 0 || !FILE.test(ref)) return undefined;
    return { input: ref, scheme: 'file', canonical: ref, permissionCheck };
  }
  if (typeof input !== 'string') return undefined;
  if (OPENBAO.test(input)) return { input, scheme: 'openbao', canonical: input };
  if (BAO.test(input)) return { input, scheme: 'bao', canonical: `openbao://${input.slice('bao://'.length)}`, aliasOf: 'openbao', deprecated: true };
  if (SOPS.test(input)) return { input, scheme: 'sops', canonical: `openbao://${input.slice('sops://'.length)}`, aliasOf: 'openbao', deprecated: true };
  if (ENV.test(input)) return { input, scheme: 'env', canonical: input };
  if (FILE.test(input)) return { input, scheme: 'file', canonical: input, permissionCheck: true };
  if (STDIN.test(input)) return { input, scheme: 'stdin', canonical: input };
  return undefined;
}

export const isSecretRef = (input: unknown): boolean => parseSecretRef(input) !== undefined;

/** The shape explain, diff and plans use for a secret value: the reference and a marker, never the value. */
export type RedactedSecret = { ref: string | FileRefObject; redaction: 'redacted' };

export function isRedactedSecret(value: unknown): value is RedactedSecret {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.redaction === 'redacted' && Object.keys(v).length === 2 && parseSecretRef(v.ref) !== undefined;
}

/**
 * secretRefText is the text safe to show for a secret-typed value: the canonical reference of a valid reference or of
 * a redacted record, or undefined for anything else (an empty value, a raw credential, a number). It never returns
 * the input of a string that is not a reference.
 */
export function secretRefText(value: unknown): string | undefined {
  const ref = isRedactedSecret(value) ? parseSecretRef(value.ref) : parseSecretRef(value);
  return ref?.canonical;
}
