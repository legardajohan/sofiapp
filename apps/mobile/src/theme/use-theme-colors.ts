import { TOKENS, type ThemeColors } from './tokens.generated';
import { useAppColorScheme } from './color-scheme';

/** Token colors for what takes no `className` (status bar, navigation, icons). */
export function useThemeColors(): ThemeColors {
  return TOKENS[useAppColorScheme()];
}
