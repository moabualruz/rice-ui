// Password strength as hints, headless (web and native). The rules and the score are adapted from the rice-ai-gateway
// console (QuantumNous/new-api@04dfcbb7128982d78b63a2ecb15f6d20c7305f44, web/src/components/password-strength-utils.ts,
// AGPL-3.0-or-later as that file states; origin recorded in the PasswordStrength manifest entry and docs/ORIGIN.md).
// Only the length policy decides whether a password is accepted; the other rules never block one.

// A password is only guessable as a whole: one of these, ignoring case, with nothing after it but digits, symbols or
// spaces. 'Password123!' matches; 'administrator forest lake' does not.
const COMMON = ['password', 'passw0rd', 'qwerty', 'letmein', 'welcome', 'admin', 'iloveyou', 'monkey', 'dragon', 'abc123', '111111', '123123', '123456'];
const COMMON_SUFFIX = /^[\p{N}\p{P}\p{S}\s]*$/u;
// Character runs people type in order; stepping through one in a single direction (wrapping) is a guess.
const RUNS = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const LOWER = /\p{Ll}/u;
const UPPER = /\p{Lu}/u;
const DIGIT = /\p{N}/u;
const SYMBOL = /[\p{P}\p{S}]/u;

export type PasswordRuleId = 'length' | 'long' | 'case' | 'digit' | 'symbol';
export type PasswordScore = 0 | 1 | 2 | 3 | 4;
export type PasswordLengthState = 'empty' | 'too-short' | 'valid' | 'too-long';
export type PasswordConfirmation = 'empty' | 'match' | 'mismatch';

export type PasswordPolicy = {
  /** Fewest characters accepted. Defaults to 8. */
  minLength?: number;
  /** Most characters accepted. Defaults to 128. */
  maxLength?: number;
  /** Length that earns the long rule and most of the score (OWASP ASVS 5.0 6.2.1). Defaults to 15. */
  recommendedLength?: number;
};

export type PasswordStrength = {
  score: PasswordScore;
  guessable: boolean;
  /** True when the length policy accepts the password; the only rule that blocks. */
  acceptable: boolean;
  /** Unicode characters, the way a server that counts code points sees them. */
  characters: number;
  lengthState: PasswordLengthState;
  rules: { id: PasswordRuleId; met: boolean }[];
};

export const countCharacters = (value: string): number => [...value].length;

function guessable(password: string): boolean {
  const lower = password.toLowerCase();
  if (COMMON.some((word) => lower.startsWith(word) && COMMON_SUFFIX.test(lower.slice(word.length)))) return true;
  const chars = [...lower];
  // Below four characters nearly every start of a word is a run or a repeat.
  if (chars.length < 4) return false;
  if (chars.every((c) => c === chars[0])) return true;
  for (const run of RUNS) {
    const at = chars.map((c) => run.indexOf(c));
    if (at.includes(-1)) continue;
    for (const step of [1, run.length - 1]) if (at.every((p, i) => i === 0 || p === (at[i - 1] + step) % run.length)) return true;
  }
  return false;
}

// Length decides most of the score; mixing character kinds only helps shorter passwords.
function score(characters: number, acceptable: boolean, variety: number, recommended: number): PasswordScore {
  if (characters === 0) return 0;
  if (!acceptable) return 1;
  const good = Math.max(1, recommended - 3);
  if (characters < good) return variety >= 2 ? 2 : 1;
  if (characters < recommended) return variety >= 3 ? 3 : 2;
  return characters >= recommended + 5 || variety >= 2 ? 4 : 3;
}

export function passwordStrength(password: string, policy: PasswordPolicy = {}): PasswordStrength {
  const { minLength = 8, maxLength = 128, recommendedLength = 15 } = policy;
  const characters = countCharacters(password);
  const lengthState: PasswordLengthState = characters === 0 ? 'empty' : characters < minLength ? 'too-short' : characters > maxLength ? 'too-long' : 'valid';
  const acceptable = lengthState === 'valid';
  const kinds = { lower: LOWER.test(password), upper: UPPER.test(password), digit: DIGIT.test(password), symbol: SYMBOL.test(password) };
  const variety = Object.values(kinds).filter(Boolean).length;
  const isGuessable = guessable(password);
  return {
    score: score(characters, acceptable && !isGuessable, variety, recommendedLength),
    guessable: isGuessable,
    acceptable,
    characters,
    lengthState,
    rules: [
      { id: 'length', met: acceptable },
      { id: 'long', met: characters >= recommendedLength },
      { id: 'case', met: kinds.lower && kinds.upper },
      { id: 'digit', met: kinds.digit },
      { id: 'symbol', met: kinds.symbol },
    ],
  };
}

export const passwordConfirmation = (password: string, confirmation: string): PasswordConfirmation => (!confirmation ? 'empty' : password === confirmation ? 'match' : 'mismatch');
