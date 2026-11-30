import type { PageNavigationProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { useLayoutEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// PageNavigation on native: the same toolbar of view buttons as the web, without tab panels. React Native has no pressed
// state on a plain button, so the selected view is exposed through the selected state. The row wraps and mirrors in
// right-to-left through `direction` on the root.

// PageNavigation takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { PageNavigationProps, PageView } from '@moabualruz/rice-ui-core/contracts';

export function PageNavigation({ label, value, views, onChange, focusOnMount = false }: PageNavigationProps) {
  const t = useTheme();
  const direction = useI18n().direction ?? 'inherit';
  const buttons = useRef(new Map<string, View>());
  const initial = useRef(focusOnMount ? value : null);
  // Focus once on mount only, to the value it mounted with.
  useLayoutEffect(() => {
    if (initial.current !== null) buttons.current.get(initial.current)?.focus?.();
  }, []);
  const side = Math.max(t.controlMd, t.targetMin);
  return (
    <View role="toolbar" accessibilityLabel={label} style={{ direction, flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>
      {views.map((view) => {
        const selected = value === view.id;
        return (
          <Pressable
            key={view.id}
            ref={(node) => {
              if (node) buttons.current.set(view.id, node);
              else buttons.current.delete(view.id);
            }}
            accessibilityRole="button"
            accessibilityLabel={view.label}
            accessibilityState={{ selected }}
            testID={view.testID}
            onPress={() => onChange(view.id)}
            style={{
              minHeight: side,
              minWidth: side,
              justifyContent: 'center',
              paddingHorizontal: t.sp5,
              borderRadius: t.rAction,
              borderWidth: 1,
              borderColor: selected ? t.accent : t.border,
              backgroundColor: selected ? t.accentSoft : 'transparent',
            }}
          >
            <Text style={{ color: selected ? t.fg : t.fg2, fontSize: t.fs2, fontWeight: '600' }}>{view.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
