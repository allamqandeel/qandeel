/**
 * The Personal PEEKs' scroll: the content's window, then the room kept under it for the bottom inset (during a call, the
 * call box; MAP-RECOVERY-01 FIX-3).
 *
 * R3 WP1 (Product Owner decision after the HONOR round): the keyboard lifts the sheet and covers what the inset was kept
 * for, which left it as an empty band under a cramped, clipped window. While the sheet is lifted that room belongs to the
 * content; it goes back when the keyboard leaves, and the content returns to where the person left it. The two heights
 * together never change for a content that overflows, so the sheet itself does not move.
 */
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { ScrollView, TextInput, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

/** How far the open keyboard lifts the sheet this content is in (0: no keyboard, or not a PEEK). Provided by the sheet. */
export const SheetLift = createContext(0);

export function CosmosPeekScroll({ room, inset, insetTestID, onContentHeight, children }: {
  /** The window's height above the inset, with no keyboard. */
  readonly room: number;
  readonly inset: number;
  readonly insetTestID: string;
  readonly onContentHeight: (height: number) => void;
  readonly children: ReactNode;
}) {
  const given = Math.min(inset, useContext(SheetLift));
  const [content, setContent] = useState(0);
  const scroller = useRef<ScrollView>(null);
  const body = useRef<View>(null);
  const at = useRef(0);
  /**
   * Where the person left the content, with no keyboard. Android moves a focused field into the small window before the
   * keyboard is up; that is not the person's place, and the larger window shows the field from there.
   */
  const left = useRef(0);
  const settled = useRef(0);
  const window = room + given;
  const overflows = content > window + 0.5;
  const onLayout = (event: LayoutChangeEvent) => {
    if (settled.current === given) return;
    settled.current = given;
    const height = event.nativeEvent.layout.height;
    const place = Math.min(left.current, Math.max(0, content - height));
    const go = (to: number) => { if (Math.abs(to - at.current) > 0.5) scroller.current?.scrollTo({ y: to, animated: false }); };
    const field = given > 0 ? TextInput.State.currentlyFocusedInput() : null;
    if (field === null || body.current === null) { go(place); return; }
    // The field being typed in is always whole in the window: from the person's place, moved only as far as that needs.
    field.measureLayout(body.current, (_x, y, _width, tall) => go(Math.max(0, Math.min(y, Math.max(place, y + tall - height)))), () => go(place));
  };
  const onLeft = (event: NativeSyntheticEvent<NativeScrollEvent>) => { if (given === 0) left.current = event.nativeEvent.contentOffset.y; };
  return (
    <>
      <ScrollView ref={scroller} style={{ maxHeight: window }} scrollEnabled={overflows} nestedScrollEnabled showsVerticalScrollIndicator={overflows} indicatorStyle="white"
        alwaysBounceVertical={false} keyboardShouldPersistTaps="handled" onLayout={onLayout} scrollEventThrottle={16} onScroll={(event) => { at.current = event.nativeEvent.contentOffset.y; }}
        onScrollEndDrag={onLeft} onMomentumScrollEnd={onLeft}
        onContentSizeChange={(_width: number, height: number) => { setContent(Math.round(height)); onContentHeight(Math.round(height)); }}>
        <View ref={body} collapsable={false}>{children}</View>
      </ScrollView>
      <View testID={insetTestID} pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ height: inset - given }} />
    </>
  );
}
