import type { I18nProviderProps } from '@moabualruz/rice-ui-core/contracts';
import { type Direction, directionOf, MessageProvider } from '@moabualruz/rice-ui-core/i18n';
import * as stylex from '@stylexjs/stylex';
import { useCallback, useState } from 'react';
import { UNSAFE_PortalProvider as PortalProvider } from 'react-aria';
import { I18nProvider as AriaI18nProvider, isRTL } from 'react-aria-components';

// I18nProvider is the web renderer of the kit i18n contract (docs/i18n.md): the product's catalog and locale for every
// kit component below it, React Aria's locale (date, number and keyboard direction behavior) and the writing direction.
// The direction lands on a `display: contents` element as `dir` and `lang`, so the kit's logical properties mirror inside
// it without adding a layout box; a product that sets `dir` on <html> gets the same result.
//
// React Aria portals Dialog, Popover, Menu and Tooltip; a portal provider points those portals at the same element, so
// an overlay inherits the provider's dir, lang and any theme scope around it instead of landing on document.body. An
// overlay open on first render waits one commit for that element, so it mounts once, inside the provider.
// React Aria takes its direction from the locale only, so a forced direction that disagrees with the locale reaches it
// through ariaLocale.

const s = stylex.create({ root: { display: 'contents' } });

/**
 * ariaLocale is the locale React Aria receives: the product locale when its direction already matches, otherwise the same
 * locale with a script subtag of that direction (Arab for right to left, Latn for left to right), so React Aria's keyboard
 * and layout direction follow the forced direction. Number and date formats follow the script subtag in that case.
 */
export function ariaLocale(locale: string, direction: Direction): string {
  try {
    if ((isRTL(locale) ? 'rtl' : 'ltr') === direction) return locale;
    return new Intl.Locale(locale, { script: direction === 'rtl' ? 'Arab' : 'Latn' }).toString();
  } catch {
    return direction === 'rtl' ? 'ar' : 'en';
  }
}

export function I18nProvider({ locale, direction, messages, children }: I18nProviderProps) {
  const dir = direction ?? directionOf(locale);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => setContainer(node), []);
  const getContainer = useCallback(() => container, [container]);
  return (
    <MessageProvider locale={locale} direction={dir} messages={messages}>
      <AriaI18nProvider locale={ariaLocale(locale, dir)}>
        <PortalProvider getContainer={getContainer}>
          <div ref={ref} dir={dir} lang={locale} {...stylex.props(s.root)}>
            {children}
          </div>
        </PortalProvider>
      </AriaI18nProvider>
    </MessageProvider>
  );
}
