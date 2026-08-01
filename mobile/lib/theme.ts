import { DarkTheme, DefaultTheme, type Theme } from '@react-navigation/native';

/**
 * React Native Reusables theme bridge. The JS twin of the design tokens in
 * global.css — keep the two in sync. Feeds React Navigation's Theme so
 * navigators match the NativeWind tokens.
 */
export const THEME = {
  light: {
    background: 'hsl(210 20% 98%)',
    foreground: 'hsl(222 47% 11%)',
    card: 'hsl(0 0% 100%)',
    cardForeground: 'hsl(222 47% 11%)',
    popover: 'hsl(0 0% 100%)',
    popoverForeground: 'hsl(222 47% 11%)',
    primary: 'hsl(222 89% 53%)',
    primaryForeground: 'hsl(0 0% 100%)',
    secondary: 'hsl(210 20% 94%)',
    secondaryForeground: 'hsl(222 47% 11%)',
    muted: 'hsl(210 20% 94%)',
    mutedForeground: 'hsl(215 16% 42%)',
    accent: 'hsl(210 20% 94%)',
    accentForeground: 'hsl(222 47% 11%)',
    destructive: 'hsl(0 75% 50%)',
    border: 'hsl(214 20% 88%)',
    input: 'hsl(214 20% 88%)',
    ring: 'hsl(222 89% 53%)',
    radius: '14px',
  },
  dark: {
    background: 'hsl(222 30% 7%)',
    foreground: 'hsl(210 20% 98%)',
    card: 'hsl(222 24% 11%)',
    cardForeground: 'hsl(210 20% 98%)',
    popover: 'hsl(222 20% 15%)',
    popoverForeground: 'hsl(210 20% 98%)',
    primary: 'hsl(217 91% 60%)',
    primaryForeground: 'hsl(222 47% 11%)',
    secondary: 'hsl(222 18% 20%)',
    secondaryForeground: 'hsl(210 20% 98%)',
    muted: 'hsl(222 18% 20%)',
    mutedForeground: 'hsl(215 16% 65%)',
    accent: 'hsl(222 18% 20%)',
    accentForeground: 'hsl(210 20% 98%)',
    destructive: 'hsl(0 72% 58%)',
    border: 'hsl(222 18% 22%)',
    input: 'hsl(222 18% 22%)',
    ring: 'hsl(217 91% 60%)',
    radius: '14px',
  },
} as const;

export const NAV_THEME: Record<'light' | 'dark', Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      background: THEME.light.background,
      border: THEME.light.border,
      card: THEME.light.card,
      notification: THEME.light.destructive,
      primary: THEME.light.primary,
      text: THEME.light.foreground,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      background: THEME.dark.background,
      border: THEME.dark.border,
      card: THEME.dark.card,
      notification: THEME.dark.destructive,
      primary: THEME.dark.primary,
      text: THEME.dark.foreground,
    },
  },
};
