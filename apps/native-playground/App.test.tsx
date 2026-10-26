import { cleanup, render } from '@testing-library/react-native';

const mockCatalogEvaluation = jest.fn();
jest.mock('./catalog/Catalog', () => {
  mockCatalogEvaluation();
  return { Catalog: () => null, FederationCatalog: () => null, GraphCatalog: () => null, ViewersCatalog: () => null };
});

const previousScreen = process.env.EXPO_PUBLIC_RICE_SCREEN;
afterEach(() => cleanup());
afterAll(() => {
  if (previousScreen === undefined) delete process.env.EXPO_PUBLIC_RICE_SCREEN;
  else process.env.EXPO_PUBLIC_RICE_SCREEN = previousScreen;
});

test('an unrelated component screen does not evaluate native catalog cases', async () => {
  process.env.EXPO_PUBLIC_RICE_SCREEN = 'component';
  const App = require('./App').default;
  await render(<App />);
  expect(mockCatalogEvaluation).not.toHaveBeenCalled();
});
