// The LocaleSwitcher contract: the realm's supported languages (Keycloak `locale.supported`, or the product's
// projection in an app). Web (packages/web/src/auth/LocaleSwitcher.tsx, a Select) and native
// (packages/native/src/auth/LocaleSwitcher.tsx, the sheet Select). Renders nothing for fewer than two locales.

export type LocaleOption = {
  tag: string;
  /** The language's own name ("Deutsch"), plain text. */
  label: string;
  /** The theme's switch URL (Keycloak `locale.supported[].url`); an app passes onSelect instead. */
  href?: string;
};

export type LocaleSwitcherLabels = { label: string };

export const defaultLocaleSwitcherLabels: LocaleSwitcherLabels = { label: 'Language' };

export type LocaleSwitcherProps = {
  locales: LocaleOption[];
  /** The current tag. */
  current: string;
  /** Called with the tag when the chosen option has no href. */
  onSelect?: (tag: string) => void;
  labels?: Partial<LocaleSwitcherLabels>;
  testID?: string;
};
