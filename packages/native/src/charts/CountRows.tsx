import { countRows } from '@moabualruz/rice-ui-core/charts';
import type { CountRowsProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { Text, View } from 'react-native';
import { useTheme } from '../theme.tsx';

export type { CountRowsProps } from '@moabualruz/rice-ui-core/contracts';

export function CountRows(props: CountRowsProps) {
  const t = useTheme();
  const { direction = 'inherit', locale } = useI18n();
  const rows = countRows(props, locale);
  if (!rows.length) return null;
  return (
    <View testID="count-rows" style={{ direction, gap: t.sp2 }}>
      {rows.map(({ label, value, text, width }, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional and localized labels can repeat
        <View key={index} accessible accessibilityRole="image" accessibilityLabel={text}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: t.sp1 }}>
            <Text accessible={false} style={{ color: t.fg2, fontSize: t.fs1, flexShrink: 1 }}>
              {label}
            </Text>
            <Text accessible={false} style={{ color: t.fg2, fontSize: t.fs1, fontVariant: ['tabular-nums'] }}>
              {value}
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: t.rSm, overflow: 'hidden', backgroundColor: t.surfaceSunk, alignItems: 'flex-start' }}>
            <View testID="count-fill" style={{ width, height: '100%', backgroundColor: t.accent }} />
          </View>
        </View>
      ))}
    </View>
  );
}
