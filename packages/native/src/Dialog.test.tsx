import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Button } from './Button';
import { Dialog } from './Dialog';
import { ThemeProvider } from './theme';

test('a visible dialog has the dialog role, is named by its title and marks itself modal', async () => {
  await render(
    <Dialog visible title="Delete item" onRequestClose={() => {}} actions={<Button>Close</Button>}>
      This cannot be undone.
    </Dialog>,
  );
  // RNTL role queries match accessibility elements only; the container must not be `accessible` (that would
  // fold its buttons into one VoiceOver element), so its role, name and modal flag are asserted as props.
  const dialog = screen.getByLabelText('Delete item', { exact: true, hidden: true });
  expect(dialog.props.role).toBe('dialog');
  expect(dialog.props.accessibilityViewIsModal).toBe(true);
  expect(dialog.props['aria-modal']).toBe(true);
  expect(screen.getByRole('heading', { name: 'Delete item' })).toBeOnTheScreen();
  expect(screen.getByText('This cannot be undone.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();
});

test('a hidden dialog renders nothing', async () => {
  await render(
    <Dialog visible={false} title="Delete item" onRequestClose={() => {}}>
      <Text>Body</Text>
    </Dialog>,
  );
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('the Modal close request (Android back) calls onRequestClose; an alertdialog uses its role', async () => {
  const close = jest.fn();
  await render(
    <Dialog visible testID="dlg" role="alertdialog" title="Sure?" onRequestClose={close}>
      <Text>Body</Text>
    </Dialog>,
  );
  expect(screen.getByLabelText('Sure?', { hidden: true }).props.role).toBe('alertdialog');
  await fireEvent(screen.getByTestId('dlg', { hidden: true }), 'requestClose');
  expect(close).toHaveBeenCalledTimes(1);
});

test('the action row wraps, so large text moves an action to its own line instead of clipping it', async () => {
  await render(
    <Dialog visible title="Delete item" onRequestClose={() => {}} actions={<Button>Cancel</Button>}>
      Body
    </Dialog>,
  );
  type Node = { props: { style?: unknown }; parent: unknown };
  let node = screen.getByRole('button', { name: 'Cancel' }).parent as unknown as Node;
  // The action row is the first ancestor whose style sets flexDirection row.
  const flat = (style: unknown): Record<string, unknown> => (Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : ((style as Record<string, unknown>) ?? {}));
  while (node && flat(node.props.style).flexDirection !== 'row') node = node.parent as typeof node;
  expect(flat(node.props.style).flexWrap).toBe('wrap');
});

test('a tall dialog scrolls through its actions with the keyboard open and respects reduced motion', async () => {
  const close = jest.fn();
  const body = 'Details\n'.repeat(20);
  await render(
    <ThemeProvider reduceMotion>
      <Dialog visible title="Review" testID="dialog" onRequestClose={close} actions={<Button>Confirm</Button>}>
        {body}
      </Dialog>
    </ThemeProvider>,
  );
  const card = screen.getByLabelText('Review', { hidden: true });
  expect(card).toHaveStyle({ maxHeight: '100%' });
  for (const child of [screen.getByText(/Details/), screen.getByRole('button', { name: 'Confirm' })]) {
    let node = child.parent;
    while (node && !node.props.keyboardShouldPersistTaps) node = node.parent;
    expect(node?.props.keyboardShouldPersistTaps).toBe('handled');
  }
  expect(screen.getByTestId('dialog', { hidden: true }).props.animationType).toBe('none');
  await fireEvent(card, 'accessibilityEscape');
  expect(close).toHaveBeenCalledTimes(1);
});
