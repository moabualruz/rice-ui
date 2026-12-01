import { defaultIdentityProviderListLabels, type IdentityProviderItem, type IdentityProviderListProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { Linking, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';

// IdentityProviderList is the native renderer of the shared IdentityProviderList contract (docs/auth.md): one button per
// identity provider, named in text by its display name (no brand logo), each with the accessible name "Sign in with
// {provider}". A provider with an href opens it in the system browser; otherwise `onSelect` gets the alias (the app starts
// the authorization request with kc_idp_hint). An empty list renders nothing.

export type { IdentityProviderItem, IdentityProviderListLabels, IdentityProviderListProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultIdentityProviderListLabels };

export function IdentityProviderList(props: IdentityProviderListProps) {
  const t = useTheme();
  const l = useLabels('identityProviders', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  if (props.providers.length === 0) return null;
  const choose = (provider: IdentityProviderItem) => {
    if (provider.href) void Linking.openURL(provider.href);
    else props.onSelect?.(provider.alias);
  };
  return (
    <View testID={props.testID ?? 'identity-providers'} role="group" accessibilityLabel={l.heading} style={{ direction, gap: t.sp4 }}>
      <Text accessibilityRole="header" style={{ color: t.fg2, fontSize: t.fs2, fontWeight: '600' }}>
        {l.heading}
      </Text>
      {props.providers.map((provider) => (
        <Button
          key={provider.alias}
          accessibilityLabel={formatMessage(l.continueWith, { provider: provider.displayName })}
          isDisabled={props.isDisabled}
          onPress={() => choose(provider)}
          testID={`identity-provider-${provider.alias}`}
        >
          {provider.displayName}
        </Button>
      ))}
    </View>
  );
}
