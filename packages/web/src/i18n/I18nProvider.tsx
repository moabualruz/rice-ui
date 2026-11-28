import type { I18nProviderProps } from '@moabualruz/rice-ui-core/contracts';
import { directionOf, MessageProvider } from '@moabualruz/rice-ui-core/i18n';
import * as stylex from '@stylexjs/stylex';
import { I18nProvider as AriaI18nProvider } from 'react-aria-components';

// I18nProvider is the web renderer of the kit i18n contract (docs/i18n.md): the product's catalog and locale for every
// kit component below it, React Aria's locale (date, number and keyboard direction behavior) and the writing direction.
// The direction lands on a `display: contents` element as `dir` and `lang`, so the kit's logical properties mirror inside
// it without adding a layout box; a product that sets `dir` on <html> gets the same result.

const s = stylex.create({ root: { display: 'contents' } });

export function I18nProvider({ locale, direction, messages, children }: I18nProviderProps) {
  const dir = direction ?? directionOf(locale);
  return (
    <MessageProvider locale={locale} direction={dir} messages={messages}>
      <AriaI18nProvider locale={locale}>
        <div dir={dir} lang={locale} {...stylex.props(s.root)}>
          {children}
        </div>
      </AriaI18nProvider>
    </MessageProvider>
  );
}
