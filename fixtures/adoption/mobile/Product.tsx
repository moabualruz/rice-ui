import { DataList, listColumnHelper, ScreenContainer, ThemeProvider, useTheme } from '@moabualruz/rice-ui-native';
import { fetch as streamingFetch } from 'expo/fetch';
import { Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Item, useItems } from '../shared/useItems';

const helper = listColumnHelper<Item>();
const columns = helper.columns([helper.accessor('name', { header: 'Name' })]);
const server = process.env.EXPO_PUBLIC_PRODUCT_URL ?? 'http://127.0.0.1:4187';

function Inventory() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { rows, live, error } = useItems(server, streamingFetch as typeof fetch);
  return (
    <ScreenContainer insets={insets}>
      <Text role="heading" style={{ color: theme.fg, fontSize: theme.fs5 }}>
        Product-owned inventory
      </Text>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.fg }}>{`Live: ${live}`}</Text>
      {!!error && <Text style={{ color: theme.fg }}>{error}</Text>}
      <View style={{ flex: 1, minHeight: 240 }}>
        <DataList accessibilityLabel="Product items" testID="product-items" data={rows} columns={columns} getRowId={(row: Item) => row.id} />
      </View>
    </ScreenContainer>
  );
}

export default function Product() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <Inventory />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
