import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { TOKENS } from './tokens.generated';
import type { AppColorScheme } from './color-scheme';

function fromTokens(base: Theme, colors: (typeof TOKENS)[AppColorScheme]): Theme {
  return {
    ...base,
    colors: {
      ...base.colors,
      background: colors.background,
      border: colors.border,
      card: colors.card,
      notification: colors.destructive,
      primary: colors.primary,
      text: colors.foreground,
    },
  };
}

/** Navigation chrome (headers, tab bars) painted with the same tokens as the screens. */
export const NAV_THEME: Record<AppColorScheme, Theme> = {
  light: fromTokens(DefaultTheme, TOKENS.light),
  dark: fromTokens(DarkTheme, TOKENS.dark),
};
