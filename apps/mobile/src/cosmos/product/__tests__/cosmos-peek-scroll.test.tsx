/**
 * R3 WP1 (H-2, HONOR 2026-12-30): with the keyboard open the PEEK's content takes the room kept for the call box, which the
 * keyboard covers; without it everything is as before, and the content rests where it did.
 */
import { cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { CosmosPeekScroll, SheetLift } from '../sheet/CosmosPeekScroll';

const ROOM = 128;
const INSET = 76;
const CONTENT = 285;
const tree = (lift: number, inset = INSET) => (
  <SheetLift.Provider value={lift}>
    <CosmosPeekScroll room={ROOM} inset={inset} insetTestID="inset" onContentHeight={() => undefined}><Text testID="words">words</Text></CosmosPeekScroll>
  </SheetLift.Provider>
);
const hidden = { includeHiddenElements: true } as const;
function scrollOf(view: RenderResult) {
  let node = view.getByTestId('words').parent;
  while (node !== null && StyleSheet.flatten(node.props.style)?.maxHeight === undefined) node = node.parent;
  return node!;
}
const heights = (view: RenderResult) => ({
  window: StyleSheet.flatten(scrollOf(view).props.style).maxHeight, spacer: StyleSheet.flatten(view.getByTestId('inset', hidden).props.style).height,
});

describe('R3 WP1: the PEEK\'s scroll while the keyboard is open', () => {
  const scrollTo = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (to: unknown) => void }, 'scrollTo');
  beforeEach(() => { scrollTo.mockClear(); });
  afterEach(cleanup);

  it('gives the content the whole inset, and takes it back; the two together never change', async () => {
    const view = await render(tree(0));
    expect(heights(view)).toEqual({ window: ROOM, spacer: INSET });
    await view.rerender(tree(296));
    expect(heights(view)).toEqual({ window: ROOM + INSET, spacer: 0 });
    await view.rerender(tree(0));
    expect(heights(view)).toEqual({ window: ROOM, spacer: INSET });
  });

  it('gives no more than the keyboard covers', async () => {
    const view = await render(tree(40));
    expect(heights(view)).toEqual({ window: ROOM + 40, spacer: INSET - 40 });
  });

  it('keeps the last row in view while open, and returns to where the person left it, not to where a focused field moved it', async () => {
    const view = await render(tree(0));
    const layout = async (height: number) => { await fireEvent(scrollOf(view), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } }); };
    await fireEvent(scrollOf(view), 'contentSizeChange', 300, CONTENT);
    await layout(ROOM);
    await fireEvent(scrollOf(view), 'scroll', { nativeEvent: { contentOffset: { x: 0, y: 150 } } });
    await fireEvent(scrollOf(view), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 150 } } });
    await fireEvent(scrollOf(view), 'scroll', { nativeEvent: { contentOffset: { x: 0, y: 157 } } });
    expect(scrollTo).not.toHaveBeenCalled();
    await view.rerender(tree(296));
    await layout(ROOM + INSET);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: CONTENT - ROOM - INSET, animated: false });
    await fireEvent(scrollOf(view), 'scroll', { nativeEvent: { contentOffset: { x: 0, y: CONTENT - ROOM - INSET } } });
    await view.rerender(tree(0));
    await layout(ROOM);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 150, animated: false });
    // VIS-04: with no keyboard change, a new layout or a new content never moves it.
    scrollTo.mockClear();
    await fireEvent(scrollOf(view), 'contentSizeChange', 300, CONTENT + 40);
    await layout(ROOM);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  // The content is long and the person's place is far down it: the field must still be whole in the window.
  it.each([
    { name: 'a field cut by the top comes down to it', place: 150, field: 120, to: 120 },
    { name: 'a field already whole does not move the person\'s place', place: 100, field: 120, to: 100 },
    { name: 'a field below the window comes up to it', place: 0, field: 300, to: 300 + 50 - ROOM - INSET },
  ])('$name', async ({ place, field, to }) => {
    const focused = jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({
      measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) => done(0, field, 200, 50),
    } as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>);
    const view = await render(tree(0));
    await fireEvent(scrollOf(view), 'contentSizeChange', 300, 900);
    await fireEvent(scrollOf(view), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: place } } });
    await fireEvent(scrollOf(view), 'scroll', { nativeEvent: { contentOffset: { x: 0, y: 9 } } });
    await view.rerender(tree(296));
    await fireEvent(scrollOf(view), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: ROOM + INSET } } });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: to, animated: false });
    focused.mockRestore();
  });
});
