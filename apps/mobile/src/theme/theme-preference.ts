import * as SecureStore from 'expo-secure-store';
import { colorScheme } from 'nativewind';
import { create } from 'zustand';

// MOB-10: the theme the user picks in Ajustes › Apariencia. «Sistema» (the default) follows the phone,
// as the app always did; «Claro» and «Oscuro» pin it. It belongs to the install, not to the session:
// signing out keeps it, like the device id.

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

export const THEME_PREFERENCE_LABEL: Record<ThemePreference, string> = {
  system: 'Igual que el teléfono',
  light: 'Claro',
  dark: 'Oscuro',
};

const THEME_KEY = 'sofiapp.themePreference';

interface ThemePreferenceState {
  preference: ThemePreference;
}

export const useThemePreference = create<ThemePreferenceState>()(() => ({ preference: 'system' }));

function isThemePreference(value: string | null): value is ThemePreference {
  return value !== null && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/** NativeWind drives the `dark:` classes, the token variables and `useAppColorScheme`. */
function apply(preference: ThemePreference): void {
  colorScheme.set(preference);
  useThemePreference.setState({ preference });
}

/** Once per launch, before the first screen: an unknown or missing value means «Sistema». */
export async function loadThemePreference(): Promise<void> {
  try {
    const stored = await SecureStore.getItemAsync(THEME_KEY);
    if (isThemePreference(stored) && stored !== 'system') apply(stored);
  } catch {
    // Unreadable storage: keep following the phone.
  }
}

export async function setThemePreference(preference: ThemePreference): Promise<void> {
  apply(preference);
  try {
    await SecureStore.setItemAsync(THEME_KEY, preference);
  } catch {
    // Not saved: it still applies until the app closes.
  }
}
