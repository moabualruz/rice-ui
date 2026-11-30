import type { AuthAction } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { Linking, Pressable, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import type { FormLabels } from '../forms/labels.ts';
import { useTheme } from '../theme.tsx';

// The shared action handling of the native authentication renderers (docs/auth.md). Native has no HTML form, so an
// action's `name` and `value` (a named submit button of the theme form) are accepted and ignored: `onPress` runs in the
// app, and an action with only `href` opens the URL with the system browser through Linking.

/** runAuthAction runs an action the native way: onPress first, else the href in the system browser. */
export function runAuthAction(action: AuthAction): void {
  if (action.onPress) action.onPress();
  else if (action.href) void Linking.openURL(action.href);
}

/** AuthActionControl draws one action: a link variant as a link, the others as a kit Button. */
export function AuthActionControl({ action, isDisabled }: { action: AuthAction; isDisabled?: boolean }) {
  const t = useTheme();
  if (action.variant === 'link') {
    return (
      <Pressable
        role="link"
        accessibilityLabel={action.label}
        accessibilityState={{ disabled: !!isDisabled }}
        disabled={isDisabled}
        onPress={() => runAuthAction(action)}
        testID={action.testID}
        style={{ minHeight: t.targetMin, minWidth: t.targetMin, justifyContent: 'center', opacity: isDisabled ? 0.55 : 1 }}
      >
        <Text style={{ color: t.accentText, fontSize: t.fs2, fontWeight: '600', textDecorationLine: 'underline' }}>{action.label}</Text>
      </Pressable>
    );
  }
  return (
    <Button variant={action.variant === 'primary' ? 'primary' : 'default'} isDisabled={isDisabled} onPress={() => runAuthAction(action)} testID={action.testID}>
      {action.label}
    </Button>
  );
}

/** AuthActionRow lays out a list of actions, wrapping on a narrow screen. Nothing is drawn for an empty list. */
export function AuthActionRow({ actions, isDisabled, testID }: { actions?: AuthAction[]; isDisabled?: boolean; testID?: string }) {
  const t = useTheme();
  if (!actions?.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4 }} testID={testID}>
      {actions.map((action) => (
        <AuthActionControl key={action.testID ?? action.label} action={action} isDisabled={isDisabled} />
      ))}
    </View>
  );
}

/**
 * useChoiceLabels hands the catalog words of the field scope (required, error prefix) to the kit choice controls
 * (Select, CheckboxGroup, RadioGroup), which read only their labels prop, so an auth screen speaks one catalog.
 */
export function useChoiceLabels(): Partial<FormLabels> {
  const field = useLabels('field');
  return { required: field.required, errorPrefix: field.errorPrefix };
}
