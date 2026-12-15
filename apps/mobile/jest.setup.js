/* global jest */
// MOB-05: native Expo modules replaced by in-memory fakes for Jest.
process.env.EXPO_PUBLIC_API_URL = 'https://api.test/api';


jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
    getItemAsync: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
    setItemAsync: jest.fn(async (key, value) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key) => {
      store.delete(key);
    }),
    __store: store,
  };
});

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  applicationId: 'co.sofiapp.app.dev',
}));

jest.mock('expo-crypto', () => ({ randomUUID: () => '11111111-1111-4111-8111-111111111111' }));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => true),
}));

// MOB-06: native modules of the inbox and the thread. `jest.mock` factories are hoisted above the
// imports, so they load what they need with `require`.
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-community/netinfo', () => {
  const listeners = new Set();
  return {
    __esModule: true,
    default: {
      addEventListener: jest.fn((listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
      fetch: jest.fn(async () => ({ isConnected: true })),
    },
    /** Test helper: pretend the network changed. */
    __emit: (state) => listeners.forEach((listener) => listener(state)),
  };
});

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  // Keeps `onError` reachable from tests (`fireEvent(image, 'error')`).
  const Image = (props) => <View testID="expo-image" {...props} />;
  return { Image };
});

jest.mock('expo-audio', () => {
  const player = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => undefined), remove: jest.fn() };
  const recorder = {
    prepareToRecordAsync: jest.fn(async () => undefined),
    record: jest.fn(),
    stop: jest.fn(async () => undefined),
    uri: 'file:///cache/voice.m4a',
  };
  return {
    useAudioPlayer: jest.fn(() => player),
    useAudioPlayerStatus: jest.fn(() => ({
      playing: false,
      currentTime: 0,
      duration: 0,
      isLoaded: true,
      didJustFinish: false,
    })),
    setAudioModeAsync: jest.fn(async () => undefined),
    // MOB-07: voice notes.
    RecordingPresets: { HIGH_QUALITY: {} },
    requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
    useAudioRecorder: jest.fn(() => recorder),
    useAudioRecorderState: jest.fn(() => ({ isRecording: true, durationMillis: 4200, canRecord: true })),
    __player: player,
    __recorder: recorder,
  };
});

// MOB-07: attachments. Each test sets what the picker returns.
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

jest.mock('expo-video', () => {
  const { View } = require('react-native');
  return {
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn() })),
    VideoView: (props) => <View testID="video-view" {...props} />,
  };
});

// FlashList measures native layout; under Jest a FlatList with the same props is enough.
jest.mock('@shopify/flash-list', () => {
  const { FlatList } = require('react-native');
  const FlashList = (props) => {
    const rest = { ...props };
    delete rest.maintainVisibleContentPosition;
    delete rest.getItemType;
    return <FlatList {...rest} initialNumToRender={1000} />;
  };
  return { FlashList };
});

jest.mock('socket.io-client', () => ({ io: jest.fn(() => require('./src/realtime/__fakes__/fake-socket').createFakeSocket().socket) }));

// Brand lockup and startup screen animate with Reanimated, whose own mock still loads the native
// module under jest-expo. Static stand-ins: shared values keep their value, animations jump to it.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const toValue = (animation) => animation;
  const passthrough = (_delay, animation) => animation;
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (Component) => Component },
    Easing: { linear: (t) => t, bezier: () => (t) => t },
    useSharedValue: (value) => ({ value }),
    useAnimatedStyle: (factory) => factory(),
    useAnimatedProps: (factory) => factory(),
    useReducedMotion: () => false,
    cancelAnimation: () => undefined,
    withTiming: toValue,
    withRepeat: toValue,
    withSequence: (...animations) => animations[animations.length - 1],
    withDelay: passthrough,
    // MOB-20: layout transitions are a chainable builder; the static View ignores `layout`.
    LinearTransition: { duration: () => ({ easing: () => ({}) }) },
  };
});

// MOB-08: push and crash reports. The permission starts undetermined; tests change it per case.
jest.mock('expo-notifications', () => {
  const subscription = () => ({ remove: jest.fn() });
  return {
    AndroidImportance: { HIGH: 4 },
    AndroidNotificationVisibility: { PRIVATE: 0 },
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true, status: 'undetermined' })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true, status: 'granted' })),
    setNotificationChannelAsync: jest.fn(async () => null),
    getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: 'ExponentPushToken[test-token]' })),
    addPushTokenListener: jest.fn(subscription),
    addNotificationReceivedListener: jest.fn(subscription),
    addNotificationResponseReceivedListener: jest.fn(subscription),
    getLastNotificationResponseAsync: jest.fn(async () => null),
    setBadgeCountAsync: jest.fn(async () => true),
    dismissAllNotificationsAsync: jest.fn(async () => undefined),
  };
});
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  wrap: (Component) => Component,
}));
// MOB-12: the native date and time picker of `@expo/ui`. A plain view that keeps `onValueChange`
// reachable from tests: `fireEvent(picker, 'valueChange', {}, date)`.
jest.mock('@expo/ui/community/datetime-picker', () => {
  const { View } = require('react-native');
  const DateTimePicker = (props) => <View testID={props.testID ?? 'datetime-picker'} {...props} />;
  return { __esModule: true, default: DateTimePicker };
});

// MOB-17: report charts. Plain views: the tests read the values listed as text next to each chart.
jest.mock('react-native-gifted-charts', () => {
  const { View } = require('react-native');
  const BarChart = (props) => <View testID={props.testID ?? 'bar-chart'} />;
  const PieChart = (props) => <View testID={props.testID ?? 'pie-chart'} />;
  return { __esModule: true, BarChart, PieChart };
});
