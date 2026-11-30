import { defaultLocaleSwitcherLabels, type LocaleSwitcherProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { Linking, View } from 'react-native';

import { Select } from '../forms/Select.tsx';
import { useChoiceLabels } from './actions.tsx';

// LocaleSwitcher is the native renderer of the shared LocaleSwitcher contract (docs/auth.md): the kit Select sheet over
// the realm's languages, each named in its own language. Choosing a language with an href opens the URL in the system
// browser; otherwise `onSelect` gets the tag (the app sends it as ui_locales). Fewer than two languages render nothing.

export type { LocaleOption, LocaleSwitcherLabels, LocaleSwitcherProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultLocaleSwitcherLabels };

export function LocaleSwitcher(props: LocaleSwitcherProps) {
  const l = useLabels('localeSwitcher', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const choice = useChoiceLabels();
  if (props.locales.length < 2) return null;
  const choose = (tag: string) => {
    const option = props.locales.find((locale) => locale.tag === tag);
    if (option?.href) void Linking.openURL(option.href);
    else props.onSelect?.(tag);
  };
  return (
    <View testID={props.testID ?? 'locale-switcher'} style={{ direction }}>
      <Select
        label={l.label}
        items={props.locales.map((locale) => ({ id: locale.tag, label: locale.label }))}
        selectedKey={props.current}
        onSelectionChange={choose}
        labels={choice}
      />
    </View>
  );
}
