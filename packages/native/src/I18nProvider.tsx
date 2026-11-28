import type { I18nProviderProps } from '@moabualruz/rice-ui-core/contracts';
import { MessageProvider } from '@moabualruz/rice-ui-core/i18n';

// I18nProvider is the native renderer of the kit i18n contract (docs/i18n.md): the product's catalog, locale and writing
// direction for every kit component below it. It adds no view: each kit component sets the provider's direction on its
// own root, so a screen mirrors without a layout wrapper. Outside a provider, or when the app sets I18nManager.forceRTL,
// the platform direction applies unchanged.
export function I18nProvider({ locale, direction, messages, children }: I18nProviderProps) {
  return (
    <MessageProvider locale={locale} direction={direction} messages={messages}>
      {children}
    </MessageProvider>
  );
}
