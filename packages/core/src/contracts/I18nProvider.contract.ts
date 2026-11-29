import type { ReactNode } from 'react';

import type { Direction, KitMessages } from '../i18n.js';

// The I18nProvider contract: the one props type the web (packages/web/src/i18n/I18nProvider.tsx) and native
// (packages/native/src/I18nProvider.tsx) providers take (docs/STANDARD.md, docs/i18n.md).

export type I18nProviderProps = {
  /** BCP 47 locale tag, for example "en", "ar" or "ar-EG". */
  locale: string;
  /** Overrides the direction derived from the locale. */
  direction?: Direction;
  /** The product's catalog: any subset of the kit message keys. A missing key falls back to the enclosing provider, then English. */
  messages?: Partial<KitMessages>;
  children?: ReactNode;
};
