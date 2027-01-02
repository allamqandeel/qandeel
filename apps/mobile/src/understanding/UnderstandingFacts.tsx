/**
 * Protection & Memory Control, part 6 (migration 0321) — «ما يتذكره أنديل» on the first view of ANDEEL Understanding: the facts ANDEEL
 * keeps, in its words, and «تصحيح» on each. One is corrected at a time, in place; confirming it is the whole act. There is no editing of an
 * understanding here. Below them (0343), what ANDEEL does not rely on and has not erased: one press relies on it again; erasing it asks first. "Saved" is said only when the server has said so.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Control, MIN_TARGET, knowledgeCorrectionsCopy, typeStyle, type ConversationPalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import type { UnderstandingFactView, UnderstandingStoppedView } from '../runtime-entry';
import type { UnderstandingCopy } from './copy';
import type { UnderstandingController, UnderstandingFactsState, UnderstandingStoppedState } from './understanding-controller';

const ROW_START = 24;
const ROW_END = 20;
const BUSY_OPACITY = 0.6;
/** What the server takes. */
const MAX_TEXT = 280;

interface Drawn {
  readonly copy: UnderstandingCopy;
  readonly language: ChromeLanguage;
  readonly palette: ConversationPalette;
  readonly writing: 'rtl' | 'ltr';
}

function Act({ label, name = label, onPress, disabled = false, busy = false, testID, language, palette, writing }: Drawn & {
  readonly label: string; readonly name?: string; readonly onPress: () => void; readonly disabled?: boolean; readonly busy?: boolean; readonly testID: string;
}) {
  return (
    <Control palette={palette} language={language} accessibilityLabel={name} accessibilityState={{ busy, disabled: disabled || busy }} onPress={disabled || busy ? () => undefined : onPress} testID={testID}
      style={{ minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 12, justifyContent: 'center', opacity: disabled || busy ? BUSY_OPACITY : 1 }}>
      <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: writing }}>{label}</Text>
    </Control>
  );
}

function Said({ text, error, testID, palette, writing }: Drawn & { readonly text: string; readonly error: boolean; readonly testID: string }) {
  return (
    <Text accessibilityLiveRegion="polite" testID={testID}
      style={{ ...typeStyle('supporting'), color: error ? palette.error : palette.secondary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingVertical: 4, writingDirection: writing }}>
      {text}
    </Text>
  );
}

/** The one fact that is being corrected: its words, to be written as they should be. */
function Correction({ fact, state, onConfirm, onCancel, ...drawn }: Drawn & {
  readonly fact: UnderstandingFactView; readonly state: 'IDLE' | 'SENDING' | 'FAILED'; readonly onConfirm: (text: string) => void; readonly onCancel: () => void;
}) {
  const { copy, language, palette, writing } = drawn;
  const [text, setText] = useState(fact.text);
  // A field that leaves the screen takes its keyboard with it (S6-06).
  const input = useRef<TextInput | null>(null);
  useLayoutEffect(() => () => { input.current?.blur(); }, []);
  const busy = state === 'SENDING';
  const same = text.trim() === '' || text.replace(/\s+/gu, ' ').trim() === fact.text.trim();
  return (
    <View testID="andeel-understanding-fact-correction" style={{ paddingVertical: 8 }}>
      <View style={{ paddingStart: ROW_START, paddingEnd: ROW_END }}>
        <Text style={{ ...typeStyle('metadata'), color: palette.secondary, paddingBottom: 4, writingDirection: writing }}>{copy.facts.field}</Text>
        <TextInput
          ref={input}
          testID="andeel-understanding-fact-field"
          value={text}
          onChangeText={setText}
          editable={!busy}
          multiline
          maxLength={MAX_TEXT}
          accessibilityLabel={copy.facts.field}
          accessibilityLanguage={language}
          accessibilityState={{ disabled: busy }}
          autoComplete="off"
          importantForAutofill="no"
          selectionColor={palette.primary}
          cursorColor={palette.primary}
          style={{
            ...typeStyle('body'), color: palette.primary, backgroundColor: palette.field, minHeight: 72, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9,
            textAlign: writing === 'rtl' ? 'right' : 'left', textAlignVertical: 'top', writingDirection: writing,
          }}
        />
      </View>
      {state === 'FAILED' ? <Said {...drawn} text={copy.facts.failed} error testID="andeel-understanding-fact-failed" /> : null}
      <View style={{ flexDirection: 'row', paddingStart: ROW_START - 12, columnGap: 4 }}>
        <Act {...drawn} label={copy.facts.confirm} disabled={same} busy={busy} onPress={() => onConfirm(text)} testID="andeel-understanding-fact-confirm" />
        <Act {...drawn} label={knowledgeCorrectionsCopy(language).cancel} disabled={busy} onPress={onCancel} testID="andeel-understanding-fact-cancel" />
      </View>
    </View>
  );
}

export function UnderstandingFacts({ controller, facts, ...drawn }: Drawn & { readonly controller: UnderstandingController; readonly facts: UnderstandingFactsState }) {
  const { copy, language, palette, writing } = drawn;
  const [open, setOpen] = useState<string | null>(null);
  const { correction } = facts;
  const choose = (ref: string | null) => { controller.clearFactCorrection(); setOpen(ref); };
  const confirm = (ref: string, text: string) => {
    void controller.correctFact(ref, text).then((result) => { if (result === 'SAVED' || result === 'CHANGED') setOpen(null); });
  };
  if (facts.status === 'LOADING' && facts.items.length === 0) return null;
  return (
    <View testID="andeel-understanding-facts">
      <Text accessibilityRole="header" accessibilityLanguage={language}
        style={{ ...typeStyle('metadata'), color: palette.tertiary, paddingTop: 22, paddingBottom: 4, paddingStart: ROW_START, paddingEnd: ROW_END, writingDirection: writing }}>
        {copy.facts.title}
      </Text>
      {correction?.state === 'SAVED' ? <Said {...drawn} text={copy.facts.saved} error={false} testID="andeel-understanding-fact-saved" /> : null}
      {correction?.state === 'CHANGED' ? <Said {...drawn} text={copy.facts.changed} error testID="andeel-understanding-fact-changed" /> : null}
      {facts.status === 'UNAVAILABLE' ? (
        <View testID="andeel-understanding-facts-unavailable">
          <Said {...drawn} text={copy.unavailable} error testID="andeel-understanding-facts-unavailable-text" />
          <View style={{ flexDirection: 'row', paddingStart: ROW_START - 12 }}><Act {...drawn} label={copy.tryAgain} onPress={controller.refresh} testID="andeel-understanding-facts-retry" /></View>
        </View>
      ) : null}
      {facts.status === 'READY' && facts.items.length === 0 ? <Said {...drawn} text={copy.facts.empty} error={false} testID="andeel-understanding-facts-empty" /> : null}
      {facts.items.map((fact) => (
        <View key={fact.ref} testID={`andeel-understanding-fact-${fact.ref}`}>
          <Text style={{ ...typeStyle('body'), color: palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingTop: 8, writingDirection: writing }}>{fact.text}</Text>
          {open === fact.ref ? (
            <Correction {...drawn} fact={fact} onConfirm={(text) => confirm(fact.ref, text)} onCancel={() => choose(null)}
              state={correction !== null && 'ref' in correction && correction.ref === fact.ref ? correction.state : 'IDLE'} />
          ) : (
            <View style={{ flexDirection: 'row', paddingStart: ROW_START - 12 }}>
              <Act {...drawn} label={copy.facts.correct} name={`${copy.facts.correct}: ${fact.text}`} disabled={correction?.state === 'SENDING'} onPress={() => choose(fact.ref)} testID={`andeel-understanding-fact-${fact.ref}-correct`} />
            </View>
          )}
        </View>
      ))}
      {facts.status !== 'UNAVAILABLE' && facts.more !== 'NONE' ? (
        <View style={{ flexDirection: 'row', paddingStart: ROW_START - 12 }}>
          <Act {...drawn} label={facts.more === 'FAILED' ? copy.tryAgain : copy.factsMore} busy={facts.more === 'LOADING'} onPress={controller.readMoreFacts} testID="andeel-understanding-facts-more" />
        </View>
      ) : null}
    </View>
  );
}

/** One matter: its facts, or the person's own words when no fact is known. */
function Stopped({ matter, state, disabled, onRely, onErase, onOpen, ...drawn }: Drawn & {
  readonly matter: UnderstandingStoppedView; readonly state: UnderstandingStoppedState['act']; readonly disabled: boolean;
  readonly onRely: () => void; readonly onErase: () => void; readonly onOpen: () => void;
}) {
  const { copy, palette, writing } = drawn;
  const [asking, setAsking] = useState(false);
  const own = state !== null && 'ref' in state && state.ref === matter.ref ? state : null;
  const busy = own?.state === 'SENDING';
  const named = matter.facts.length > 0 ? matter.facts.join(' ') : matter.asked ?? '';
  const id = `andeel-understanding-stopped-${matter.ref}`;
  const line = { ...typeStyle('body'), color: palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingTop: 8, writingDirection: writing };
  return (
    <View testID={id}>
      {matter.facts.length === 0 ? <Text style={{ ...typeStyle('metadata'), color: palette.secondary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingTop: 8, writingDirection: writing }}>{copy.stopped.asked}</Text> : null}
      {matter.facts.length === 0 ? <Text style={line}>{matter.asked}</Text> : matter.facts.map((fact, index) => <Text key={index} style={line}>{fact}</Text>)}
      {asking ? <Said {...drawn} text={copy.stopped.eraseQuestion} error={false} testID={`${id}-question`} /> : null}
      {own?.state === 'FAILED' ? <Said {...drawn} text={copy.stopped.failed} error testID={`${id}-failed`} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingStart: ROW_START - 12, columnGap: 4 }}>
        {asking ? (
          <>
            <Act {...drawn} label={copy.stopped.eraseConfirm} name={`${copy.stopped.eraseConfirm}: ${named}`} disabled={disabled} busy={busy} onPress={onErase} testID={`${id}-erase-confirm`} />
            <Act {...drawn} label={knowledgeCorrectionsCopy(drawn.language).cancel} disabled={busy} onPress={() => setAsking(false)} testID={`${id}-erase-cancel`} />
          </>
        ) : (
          <>
            <Act {...drawn} label={copy.stopped.rely} name={`${copy.stopped.rely}: ${named}`} disabled={disabled} busy={busy} onPress={onRely} testID={`${id}-rely`} />
            <Act {...drawn} label={copy.stopped.erase} name={`${copy.stopped.erase}: ${named}`} disabled={disabled || busy} onPress={() => { onOpen(); setAsking(true); }} testID={`${id}-erase`} />
          </>
        )}
      </View>
    </View>
  );
}

/** 0343. Absent while there is nothing in it; what could not be read is said, never taken for "nothing". */
export function UnderstandingStopped({ controller, stopped, ...drawn }: Drawn & { readonly controller: UnderstandingController; readonly stopped: UnderstandingStoppedState }) {
  const { copy, language, palette, writing } = drawn;
  const { act, items, status } = stopped;
  if (items.length === 0 && act === null && status !== 'UNAVAILABLE') return null;
  const settle = (ref: string, what: 'RELY' | 'ERASE') => { void controller.settleStopped(ref, what); };
  return (
    <View testID="andeel-understanding-stopped">
      <Text accessibilityRole="header" accessibilityLanguage={language}
        style={{ ...typeStyle('metadata'), color: palette.tertiary, paddingTop: 22, paddingBottom: 4, paddingStart: ROW_START, paddingEnd: ROW_END, writingDirection: writing }}>
        {copy.stopped.title}
      </Text>
      {items.length > 0 ? <Said {...drawn} text={copy.stopped.note} error={false} testID="andeel-understanding-stopped-note" /> : null}
      {act?.state === 'DONE' ? <Said {...drawn} text={act.act === 'ERASE' ? copy.stopped.erased : copy.stopped.relied} error={false} testID="andeel-understanding-stopped-done" /> : null}
      {act?.state === 'CHANGED' ? <Said {...drawn} text={copy.stopped.changed} error testID="andeel-understanding-stopped-changed" /> : null}
      {status === 'UNAVAILABLE' ? (
        <View testID="andeel-understanding-stopped-unavailable">
          <Said {...drawn} text={copy.unavailable} error testID="andeel-understanding-stopped-unavailable-text" />
          <View style={{ flexDirection: 'row', paddingStart: ROW_START - 12 }}><Act {...drawn} label={copy.tryAgain} onPress={controller.refresh} testID="andeel-understanding-stopped-retry" /></View>
        </View>
      ) : null}
      {items.map((matter) => (
        <Stopped key={matter.ref} {...drawn} matter={matter} state={act} disabled={act?.state === 'SENDING'} onOpen={controller.clearStoppedAct}
          onRely={() => settle(matter.ref, 'RELY')} onErase={() => settle(matter.ref, 'ERASE')} />
      ))}
    </View>
  );
}
