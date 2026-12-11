import * as SecureStore from 'expo-secure-store';
import { colorScheme } from 'nativewind';
import { loadThemePreference, setThemePreference, useThemePreference } from './theme-preference';

// MOB-10: Ajustes › Apariencia. «Sistema» by default; a pick survives a relaunch.
jest.mock('nativewind', () => ({ colorScheme: { set: jest.fn() } }));

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;

describe('theme preference', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    store.clear();
    useThemePreference.setState({ preference: 'system' });
  });

  it('follows the phone when nothing was chosen', async () => {
    await loadThemePreference();
    expect(colorScheme.set).not.toHaveBeenCalled();
    expect(useThemePreference.getState().preference).toBe('system');
  });

  it('applies and saves a pick, and restores it on the next launch', async () => {
    await setThemePreference('dark');
    expect(colorScheme.set).toHaveBeenCalledWith('dark');
    expect(store.get('sofiapp.themePreference')).toBe('dark');

    useThemePreference.setState({ preference: 'system' });
    await loadThemePreference();
    expect(colorScheme.set).toHaveBeenLastCalledWith('dark');
    expect(useThemePreference.getState().preference).toBe('dark');
  });

  it('ignores an unknown stored value', async () => {
    store.set('sofiapp.themePreference', 'sepia');
    await loadThemePreference();
    expect(colorScheme.set).not.toHaveBeenCalled();
    expect(useThemePreference.getState().preference).toBe('system');
  });

  it('going back to «Sistema» follows the phone again', async () => {
    await setThemePreference('light');
    await setThemePreference('system');
    expect(colorScheme.set).toHaveBeenLastCalledWith('system');
    expect(store.get('sofiapp.themePreference')).toBe('system');
  });
});
