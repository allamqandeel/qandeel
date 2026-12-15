/**
 * ISR-01 S1-D — the person's own deletion of a topic or a Reading, on the PEEK, drawn exactly as the PEEK's other acts
 * (the sheet's chips; the integration layer defines no colour). ONE act asks; a short confirmation in place says what
 * will happen («حذف» / «إلغاء»); only the confirmed act sends anything. While it is on its way nothing else is sent. A
 * failure says the S4-01 neutral refusal and offers «إعادة المحاولة», which is the SAME deletion (the caller reuses its
 * command). On success nothing is said: the item leaves the screen (the caller removes it).
 *
 * Words: the caller's PROPOSED act and confirmation (`understandingDeletionCopy`), and the reused confirm / cancel /
 * refusal / retry rows. No word is written here.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { understandingDeletionCopy, type UnderstandingDeletionResult } from '../../conversation';
import { cosmosPeekChipStyles } from '../../cosmos/product';
import type { ProductLocale } from '../locale/product-locale';

const peekStyles = cosmosPeekChipStyles;

export function PeekDeleteAct({ language, act, confirmation, onDelete, testID }: {
  readonly language: ProductLocale['language'];
  /** The act's words (PROPOSED). */
  readonly act: string;
  /** The confirmation's words (PROPOSED). */
  readonly confirmation: string;
  readonly onDelete: () => Promise<UnderstandingDeletionResult>;
  readonly testID: string;
}) {
  const copy = understandingDeletionCopy(language);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const rtl = language === 'ar';
  const direction = { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' } as const;

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    const result = await onDelete();
    // On success the caller removes the item (and usually this act with it); nothing is said.
    setBusy(false);
    setFailed(result !== 'DELETED');
    if (result === 'DELETED') setAsking(false);
  };
  const chip = (id: string, label: string, onPress: () => void, state?: { readonly busy?: boolean; readonly disabled?: boolean }) => (
    <Pressable key={id} testID={id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={state} onPress={onPress} style={peekStyles.press}>
      <View style={peekStyles.chip}><Text style={peekStyles.chipText}>{label}</Text></View>
    </Pressable>
  );

  if (!asking) {
    return (
      <View testID={testID} style={peekStyles.acts} pointerEvents="box-none">
        {chip(`${testID}:ask`, act, () => { setFailed(false); setAsking(true); })}
      </View>
    );
  }
  return (
    <View testID={testID} style={[peekStyles.acts, { width: '100%' }]} pointerEvents="box-none">
      <Text testID={`${testID}:explanation`} style={[peekStyles.chipText, direction, { width: '100%' }]}>{confirmation}</Text>
      {failed ? <Text testID={`${testID}:failed`} style={[peekStyles.chipText, direction, { width: '100%' }]}>{copy.failed}</Text> : null}
      {chip(`${testID}:confirm`, failed ? copy.tryAgain : copy.confirm, () => { void confirm(); }, { busy })}
      {chip(`${testID}:cancel`, copy.cancel, () => { if (!busy) { setAsking(false); setFailed(false); } }, { disabled: busy })}
    </View>
  );
}
