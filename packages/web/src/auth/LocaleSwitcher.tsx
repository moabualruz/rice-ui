import { defaultLocaleSwitcherLabels, type LocaleSwitcherProps } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';

import { Select } from '../forms/Select';
import { navigation } from './shared';

// LocaleSwitcher is the realm's supported languages as a Select (docs/auth.md). Choosing a language with an `href` (the
// theme's kc_locale URL) navigates to it; otherwise onSelect gets the tag (an app sends it as ui_locales). Each option is
// the language's own name as text. It renders nothing for fewer than two locales.

export type { LocaleOption, LocaleSwitcherLabels, LocaleSwitcherProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultLocaleSwitcherLabels };

export function LocaleSwitcher({ locales, current, onSelect, labels, testID }: LocaleSwitcherProps) {
  const l = useLabels('localeSwitcher', labels);
  if (locales.length < 2) return null;
  const choose = (tag: string) => {
    if (tag === current) return;
    const option = locales.find((locale) => locale.tag === tag);
    if (option?.href) navigation.assign(option.href);
    else onSelect?.(tag);
  };
  return (
    <div data-testid={testID}>
      <Select
        label={l.label}
        items={locales.map((locale) => ({ id: locale.tag, label: locale.label }))}
        value={current}
        onChange={(key) => (key === null ? undefined : choose(String(key)))}
      />
    </div>
  );
}
