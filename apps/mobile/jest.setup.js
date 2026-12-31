/* global jest, globalThis */
// T-04 — Jest setup for the Map layer; extended by T-06 for the temporal motion binding.
//
// `@shopify/react-native-skia` ships an ES-module entry point that the Expo Jest preset does not
// transform, and its real entry requires the native Skia runtime. The structural renderer is
// therefore exercised against a declarative stand-in: every Skia element becomes a plain React
// Native `View`, so a component test proves the element tree the renderer produces without
// pretending to prove GPU output. What the renderer draws where is proven separately and purely
// by `placeScene`, which is the same placement hit testing uses.
//
// Gesture Handler's own Jest setup installs its native-module mocks so a `GestureDetector` can
// mount in a test renderer.
require('react-native-gesture-handler/jestSetup');

// T-06 — Reanimated 4 and Worklets require the native Worklets TurboModule at IMPORT time: without
// it `react-native-worklets` throws while installing its unpackers, and the module graph of anything
// that imports Reanimated fails to load at all. Reanimated's own shipped mock cannot help, because
// it imports the same real entry point.
//
// So the two runtimes are stood in for declaratively, with the SAME semantics the library's own mock
// documents: a shared value is a plain box, an animated style is its updater's result evaluated
// immediately, and every animation function returns its target value. That makes the motion
// binding's OUTPUT assertable in a component test — the style object a test reads is exactly the one
// the updater produced — while proving nothing about GPU timing, which a unit test cannot prove and
// should not pretend to.
//
// `useAnimatedReaction` is a no-op here, exactly as in the library's own mock. That is why every
// Product decision of the scrub lives in `createScrubHandlers` as an ordinary function: what the
// reaction would schedule is tested directly, and the reaction itself is only the glue that decides
// WHEN, on the UI runtime, where no Product rule lives.
//
// `useReducedMotion` reads a global so a single test can prove reduced-motion parity: the same
// targets, the same preview, the same commit, the same cancellation and the same Live/Pinned
// distinction, with only the transition changed.
jest.mock('react-native-worklets', () => ({
  // On the real UI runtime this defers to the RN runtime. Here the two runtimes are one, so it runs
  // the function directly, preserving argument order and call count.
  scheduleOnRN: (fn, ...args) => fn(...args),
  scheduleOnUI: (fn, ...args) => fn(...args),
  createSerializable: (value) => value,
  createSynchronizable: (initial) => {
    let value = initial;
    return { getDirty: () => value, getBlocking: () => value, setBlocking: (next) => { value = typeof next === 'function' ? next(value) : next; } };
  },
}));

jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View, Text, Image, ScrollView, FlatList } = require('react-native');

  const identity = (value) => value;
  const box = (initial) => {
    const state = { value: initial };
    return {
      get value() {
        return state.value;
      },
      set value(next) {
        state.value = next;
      },
      get: () => state.value,
      set: (next) => {
        state.value = typeof next === 'function' ? next(state.value) : next;
      },
      // COSMOS-INT-01: the canvas writes its camera values through `modify`.
      modify: (fn) => {
        state.value = fn(state.value);
      },
    };
  };

  const withAnimation = (toValue, _config, callback) => {
    callback?.(true);
    return toValue;
  };

  return {
    __esModule: true,
    default: { View, Text, Image, ScrollView, FlatList, createAnimatedComponent: identity },
    useSharedValue: (initial) => React.useRef(box(initial)).current,
    useAnimatedStyle: (updater) => updater(),
    // A derived value is a STABLE HANDLE whose current value tracks its inputs, and the stability is
    // not cosmetic. Returning a fresh object per render made every consumer's `useMemo` miss: the
    // presentation camera's binding depends on three derived values, so its identity changed on every
    // render, and `MapCanvas`'s `useLayoutEffect(() => () => motion.reset(), [motion])` therefore
    // reset the plane on EVERY render here while resetting it only on unmount in production. A test
    // could not observe a live drag at all — the drag was cancelled a render after it began, by the
    // mock rather than by anything in the code. The handle is now stable and the value still
    // re-evaluates on every read, which is exactly what the real one does.
    useDerivedValue: (processor) => {
      const latest = React.useRef(processor);
      latest.current = processor;
      const handle = React.useRef(null);
      if (handle.current === null) {
        handle.current = {
          get value() {
            return latest.current();
          },
          get: () => latest.current(),
        };
      }
      return handle.current;
    },
    useAnimatedReaction: () => undefined,
    useAnimatedRef: () => ({ current: null }),
    // Gesture Handler reaches for these three when Reanimated is installed, so a `GestureDetector`
    // can mount at all. They carry no Product meaning: the gesture's own callbacks are never
    // dispatched by a test, and every decision they would make lives in `createScrubHandlers`.
    useEvent: () => () => undefined,
    setGestureState: () => undefined,
    makeMutable: (initial) => box(initial),
    useReducedMotion: () => globalThis.__ANDEEL_TEST_REDUCED_MOTION__ === true,
    // W1A-01 — a frame callback is a stable handle. Activating it runs frames synchronously at a nominal
    // 60 Hz (the first with no previous frame, as on device) until the handle is deactivated or the
    // callback has had 600 frames, so a frame-paced animation settles inside the test's own act().
    useFrameCallback: (callback, autostart = true) => {
      const latest = React.useRef(callback);
      latest.current = callback;
      const handle = React.useRef(null);
      if (handle.current === null) {
        const state = { active: false };
        const run = () => {
          let t = 0;
          for (let frame = 0; state.active && frame < 600; frame += 1) {
            t += 1000 / 60;
            latest.current({ timestamp: t, timeSincePreviousFrame: frame === 0 ? null : 1000 / 60, timeSinceFirstFrame: t });
          }
        };
        handle.current = {
          callbackId: 0,
          get isActive() {
            return state.active;
          },
          setActive: (on) => {
            const starting = on && !state.active;
            state.active = on;
            if (starting) run();
          },
        };
        if (autostart) handle.current.setActive(true);
      }
      return handle.current;
    },
    withTiming: withAnimation,
    withSpring: withAnimation,
    withDelay: (_ms, next) => next,
    // The sequence is reported by its FINAL resting value: a settle that plays and returns to rest
    // is at rest, which is exactly what a test should be able to assert about it.
    withSequence: (...animations) => (animations.length === 0 ? 0 : animations[animations.length - 1]),
    withRepeat: identity,
    cancelAnimation: () => undefined,
    interpolate: () => 0,
    Easing: { bezier: (a, b, c, d) => ({ bezier: [a, b, c, d] }) },
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
  };
});

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');

  // Every declared prop is forwarded onto the stand-in view, so a component test can see exactly
  // what the renderer asked Skia to paint — including the two OPEN-17 paint values.
  const element = (displayName) => {
    const Component = ({ children, ...rest }) => React.createElement(View, { ...rest, skiaElement: displayName }, children ?? null);
    Component.displayName = displayName;
    return Component;
  };

  // VPORT-01 — the world's strata are recorded once into Skia pictures. The stand-in records nothing
  // (there is no GPU here); it returns an inert handle so a test proves the element tree, the strata
  // grid and their opacities, never the pixels a picture would draw.
  const picture = Object.freeze({ __standIn: 'SkPicture' });
  // COSMOS-INT-01 — the stage's parts: an atlas, image shaders and fills over decoded plates. No GPU here either: the
  // image stand-in has a size and nothing else, so the element tree and the camera the stage asks for can be asserted.
  const disposable = () => ({ dispose: () => undefined });
  const pathBuilder = () => { const b = { build: disposable, dispose: () => undefined }; for (const m of ['moveTo', 'lineTo', 'close']) b[m] = () => b; return b; };
  const image = { width: () => 1024, height: () => 1024, dispose: () => undefined };
  return {
    Canvas: element('Canvas'),
    Fill: element('Fill'),
    ImageShader: element('ImageShader'),
    Atlas: element('Atlas'),
    FilterMode: { Nearest: 0, Linear: 1 },
    MipmapMode: { None: 0, Nearest: 1, Linear: 2 },
    useImage: () => image,
    Group: element('Group'),
    Circle: element('Circle'),
    Rect: element('Rect'),
    // VPORT-02 — the committed Parting aperture's mark.
    RoundedRect: element('RoundedRect'),
    Line: element('Line'),
    Path: element('Path'),
    Picture: element('Picture'),
    Points: element('Points'),
    RadialGradient: element('RadialGradient'),
    LinearGradient: element('LinearGradient'),
    BlurMask: element('BlurMask'),
    FractalNoise: element('FractalNoise'),
    RuntimeShader: element('RuntimeShader'),
    createPicture: () => picture,
    // REPLAY-COSMOS-01 — the Replay stage's labels are Skia paragraphs. The stand-in paragraph keeps its text (and
    // draws nothing), so a component test can read which label the stage asked for.
    Paragraph: element('Paragraph'),
    TextAlign: { Left: 0, Right: 1, Center: 2, Justify: 3, Start: 4, End: 5 },
    TextDirection: { RTL: 0, LTR: 1 },
    Skia: {
      XYWHRect: (x, y, width, height) => ({ x, y, width, height }),
      // The tone curve's effect: an inert handle, so the element tree carrying it can be asserted.
      RuntimeEffect: { Make: () => Object.freeze({ __standIn: 'SkRuntimeEffect' }) },
      // S8B-06 CP3 — no raster surface here, so a raster tile records its drawing directly (and that, as above, draws nothing).
      Surface: { Make: () => null, MakeOffscreen: () => null },
      RSXform: disposable,
      PathBuilder: { Make: pathBuilder },
      Color: () => [1, 1, 1, 1],
      Paint: () => ({ setAlphaf: () => undefined, dispose: () => undefined }),
      ParagraphBuilder: {
        // S8B-07 CP2-A.2: the stand-in also keeps each run's style (K1V draws one run per script) and the layout width,
        // so a test can read the typography the frame asked for — without changing what a serialised tree sees.
        Make: (paragraphStyle, provider) => {
          let style = null;
          const p = { text: '', layout: (w) => { p.layoutWidth = w; }, dispose: () => undefined };
          // Not enumerable: a serialised tree (the existing goldens) sees exactly the paragraph it saw before.
          Object.defineProperties(p, { runs: { value: [] }, paragraphStyle: { value: paragraphStyle }, provider: { value: provider ?? null }, layoutWidth: { value: null, writable: true } });
          const b = {
            pushStyle: (s) => { style = s; return b; },
            pop: () => { style = null; return b; },
            addText: (t) => { p.text += t; p.runs.push({ text: t, style }); return b; },
            build: () => p,
          };
          return b;
        },
      },
    },
    ClipOp: { Difference: 0, Intersect: 1 },
    PointMode: { Points: 0, Lines: 1, Polygon: 2 },
    StrokeCap: { Butt: 0, Round: 1, Square: 2 },
    BlurStyle: { Normal: 0, Solid: 1, Outer: 2, Inner: 3 },
    TileMode: { Clamp: 0, Repeat: 1, Mirror: 2, Decal: 3 },
    // S8B-07 CP2-A.2 CP-β.2: the export worker reads its frame back as RGBA_8888, premultiplied.
    ColorType: { RGBA_8888: 4 },
    AlphaType: { Unknown: 0, Opaque: 1, Premul: 2, Unpremul: 3 },
    vec: (x, y) => ({ x, y }),
  };
});

// A3-02 — `expo-notifications` needs its native module, which Jest does not have (jest-expo's automock answers
// `undefined` everywhere, so even a subscription has no `remove`). The stand-in below is the honest "no notification
// system" host: the OS permission reads undetermined, no device token exists, nothing is presented and no tap arrives.
// It never fakes a grant. Tests that need permission or taps use their own `PushPlatformPort`, not this module.
jest.mock('expo-notifications', () => {
  const subscription = () => ({ remove: () => undefined });
  const undetermined = { status: 'undetermined', granted: false, canAskAgain: true, expires: 'never' };
  return {
    AndroidImportance: { DEFAULT: 5 },
    IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
    DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
    getPermissionsAsync: async () => undetermined,
    requestPermissionsAsync: async () => undetermined,
    getDevicePushTokenAsync: async () => { throw new Error('no push service in Jest'); },
    addPushTokenListener: subscription,
    setNotificationChannelAsync: async () => null,
    setNotificationHandler: () => undefined,
    addNotificationReceivedListener: subscription,
    addNotificationResponseReceivedListener: subscription,
    getLastNotificationResponse: () => null,
    clearLastNotificationResponse: () => undefined,
    scheduleNotificationAsync: async () => 'jest',
  };
});

// S6-06 — `expo-image` draws a native view Jest does not have. The stand-in is a plain View carrying exactly the props the
// app hands the image engine (its `source` and `cachePolicy`), so a test can read them; its memory cache is a mock the
// tests count. `prefetch` is never used by the app, so the stand-in refuses it.
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Image = React.forwardRef((props, ref) => React.createElement(View, { ...props, ref }));
  Image.displayName = 'ExpoImageStandIn';
  Image.clearMemoryCache = jest.fn(async () => true);
  Image.clearDiskCache = jest.fn(async () => true);
  Image.prefetch = jest.fn(async () => { throw new Error('the app never prefetches an Introduction rendition'); });
  return { Image };
});

// S6-06 — `expo-image-picker` needs the system picker. The honest stand-in is a picker the person always cancels; a test
// that chooses a photo uses its own PhotoSource (or overrides `launchImageLibraryAsync`).
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchCameraAsync: jest.fn(async () => { throw new Error('the app never opens the camera'); }),
  getPendingResultAsync: jest.fn(async () => null),
  UIImagePickerPreferredAssetRepresentationMode: { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' },
}));

// S8B-03 — `expo-audio` extends its native classes at IMPORT time, so without the native module its entry point cannot
// even load in Jest. Its pure enums (the recording constants) are the real ones; every native entry is an inert
// stand-in. Nothing here records, plays or asks for a permission: the Voice Note rules are proven against their ports
// (voice-note-capture / voice-note-playback), and the platform behaviour on real devices (contract §8.2 B1–B9).
// S8B-07 CP2-B: expo-video's preview has no native player under Jest (the product mounts it in the Replay Player's sheet).
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({}), VideoView: () => null }), { virtual: true });

jest.mock('expo-audio', () => {
  const constants = jest.requireActual('expo-audio/build/RecordingConstants');
  const denied = { granted: false, canAskAgain: true, status: 'undetermined', expires: 'never' };
  return {
    ...constants,
    AudioModule: { AudioRecorder: class AudioRecorder {} },
    createAudioPlayer: jest.fn(() => {
      throw new Error('no audio player in Jest');
    }),
    setAudioModeAsync: jest.fn(async () => undefined),
    getRecordingPermissionsAsync: jest.fn(async () => denied),
    requestRecordingPermissionsAsync: jest.fn(async () => denied),
  };
});
