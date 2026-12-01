import { directionOf } from '@moabualruz/rice-ui-core/i18n';
import type { ThemeMode, ThemeName } from '@moabualruz/rice-ui-tokens/values';
import { AuthLayout, AuthNotice, I18nProvider, LocaleSwitcher, ThemeRoot } from '@moabualruz/rice-ui-web';
import { type ReactNode, useEffect, useState } from 'react';
import { attemptedUsername, layoutLabels, locales, pageMessage, realmName, text } from './adapt';
import type { I18n } from './i18n';
import type { KcContext } from './KcContext';

// The frame of every page: the rice theme the realm picked (Keycloak login theme rice, rice-atelier or rice-terminal),
// the light or dark mode of the device, the realm locale and direction, and AuthLayout with the locale switcher, the
// page message, the attempted username and Try another way.

const THEMES: Record<string, ThemeName> = { rice: 'observatory', 'rice-atelier': 'atelier', 'rice-terminal': 'terminal' };

function useMode(): ThemeMode {
  const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : undefined;
  const [mode, setMode] = useState<ThemeMode>(query?.matches ? 'dark' : 'light');
  useEffect(() => {
    if (!query) return;
    const change = (event: MediaQueryListEvent) => setMode(event.matches ? 'dark' : 'light');
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, [query]);
  return mode;
}

export type FrameProps = {
  kcContext: KcContext;
  i18n: I18n;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Field names whose error replaces the page message (Keycloak shows one or the other). */
  hideMessageForFields?: string[];
  showMessage?: boolean;
};

export function Frame({ kcContext, i18n, title, children, footer, hideMessageForFields, showMessage = true }: FrameProps) {
  const theme = THEMES[kcContext.themeName] ?? 'observatory';
  const mode = useMode();
  const locale = i18n.currentLanguage.languageTag;
  const direction = kcContext.locale?.rtl ? 'rtl' : directionOf(locale);
  useEffect(() => {
    const html = document.documentElement;
    html.lang = locale;
    html.dir = direction;
    html.dataset.theme = theme;
    html.dataset.mode = mode;
    document.title = `${title} - ${realmName(kcContext)}`;
  }, [locale, direction, theme, mode, title, kcContext]);
  const message = showMessage ? pageMessage(kcContext, hideMessageForFields ? { hideFieldErrors: hideMessageForFields } : {}) : undefined;
  const user = attemptedUsername(kcContext, i18n);
  const tryAnotherWay = kcContext.auth?.showTryAnotherWayLink ? (
    <AuthNotice paragraphs={[]} formAction={kcContext.url.loginAction} actions={[{ label: text(i18n, 'doTryAnotherWay'), name: 'tryAnotherWay', value: 'on', variant: 'link' }]} />
  ) : null;
  return (
    <div data-kc-page={kcContext.pageId} data-rice-mode={mode} dir={direction} lang={locale}>
      <ThemeRoot theme={theme} mode={mode} paint dir={direction} lang={locale}>
        <I18nProvider locale={locale} direction={direction}>
          <AuthLayout
            title={title}
            realmName={realmName(kcContext)}
            {...(message ? { message } : {})}
            {...(user ? { attemptedUsername: user } : {})}
            header={<LocaleSwitcher locales={locales(i18n)} current={locale} labels={{ label: text(i18n, 'riceLanguage') }} />}
            footer={
              footer || tryAnotherWay ? (
                <>
                  {tryAnotherWay}
                  {footer}
                </>
              ) : undefined
            }
            labels={layoutLabels(i18n)}
          >
            {children}
          </AuthLayout>
        </I18nProvider>
      </ThemeRoot>
    </div>
  );
}
