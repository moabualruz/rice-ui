import { type ReactNode, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Dialog, type DialogProps } from '../Dialog.tsx';
import { TextField } from '../forms/TextField.tsx';
import { useTheme } from '../theme.tsx';

// ConfirmDialog is the native counterpart of the web ConfirmDialog: an alertdialog (a backdrop press does not dismiss
// it) with the question, a preview slot for the impact, and two actions. A destructive confirm is drawn in the danger
// color; with confirmText it stays disabled until that exact text is typed. The wording is the product's.
export type ConfirmLabels = {
  confirm: string;
  cancel: string;
  /** The label of the field that asks for the confirm text. */
  typeToConfirm: (text: string) => string;
};

export const defaultConfirmLabels: ConfirmLabels = {
  confirm: 'Confirm',
  cancel: 'Cancel',
  typeToConfirm: (text) => `Type ${text} to confirm`,
};

export type ConfirmDialogProps = Pick<DialogProps, 'visible' | 'title' | 'returnFocusRef'> & {
  /** The question and the consequence, in the product's words. */
  children: string;
  /** The impact of the action (what is removed, how many items); scrolled when long. */
  preview?: ReactNode;
  destructive?: boolean;
  /** When set, confirming needs this exact text typed in. */
  confirmText?: string;
  /** Called when the person confirms; the caller closes the dialog. */
  onConfirm: () => void;
  /** Called by Cancel, Back and the escape gesture. */
  onRequestClose: () => void;
  labels?: Partial<ConfirmLabels>;
};

export function ConfirmDialog({ children, preview, destructive, confirmText, onConfirm, onRequestClose, labels, ...rest }: ConfirmDialogProps) {
  const t = useTheme();
  const l = { ...defaultConfirmLabels, ...labels };
  const [typed, setTyped] = useState('');
  const blocked = confirmText !== undefined && typed !== confirmText;
  const close = () => {
    setTyped('');
    onRequestClose();
  };
  return (
    <Dialog
      {...rest}
      role="alertdialog"
      onRequestClose={close}
      actions={
        <>
          <Button onPress={close}>{l.cancel}</Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            disabled={blocked}
            onPress={() => {
              setTyped('');
              onConfirm();
            }}
          >
            {l.confirm}
          </Button>
        </>
      }
    >
      <View style={{ gap: t.sp5 }}>
        <Text style={{ color: t.fg2, fontSize: t.fs2, lineHeight: t.fs2 * t.lhBody }}>{children}</Text>
        {preview ? (
          <ScrollView
            style={{ maxHeight: 160, padding: t.sp4, borderRadius: t.rMd, backgroundColor: t.surfaceSunk, borderWidth: 1, borderColor: t.border }}
            testID="confirm-preview"
          >
            {preview}
          </ScrollView>
        ) : null}
        {confirmText !== undefined ? <TextField label={l.typeToConfirm(confirmText)} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} /> : null}
      </View>
    </Dialog>
  );
}
