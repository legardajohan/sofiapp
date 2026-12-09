import { useColorScheme } from 'nativewind';

export type AppColorScheme = 'light' | 'dark';

/**
 * The system theme (D5). NativeWind follows the OS by default, so `dark:` classes, the `.dark:root`
 * variables of global.css and this hook always agree. Before the OS answers, light.
 */
export function useAppColorScheme(): AppColorScheme {
  return useColorScheme().colorScheme === 'dark' ? 'dark' : 'light';
}
