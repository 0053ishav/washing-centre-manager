import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Appearance, useColorScheme as useSystemColorScheme } from 'react-native';

import themeConfig from './theme.config.json';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedColorScheme = 'light' | 'dark';

const THEME_PREFERENCE_KEY = 'car-wash-manager-theme-preference';

const palette = {
  light: themeConfig.colors,
  dark: themeConfig.darkColors,
} as const;

export type AppColors = {
  background: string;
  surface: string;
  input: string;
  text: string;
  mutedText: string;
  border: string;
  primary: string;
  onPrimary: string;
  danger: string;
  success: string;
  warning: string;
  muted: string;
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: themeConfig.design.borderRadius,
  lg: 16,
  full: 9999,
} as const;

export const typography = {
  eyebrow: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 1.3 },
  caption: { fontSize: 12 },
  body: { fontSize: 15, lineHeight: 23 },
  title: { fontSize: 26, fontWeight: '800' as const },
  heading: { fontSize: 20, fontWeight: '700' as const },
} as const;

function toAppColors(scheme: ResolvedColorScheme): AppColors {
  const colors = palette[scheme];

  return {
    background: colors.background,
    surface: colors.input,
    input: colors.input,
    text: colors.foreground,
    mutedText: colors.mutedForeground,
    border: colors.border,
    primary: colors.primary,
    onPrimary: colors.primaryForeground,
    danger: colors.danger,
    success: colors.success,
    warning: colors.warning,
    muted: colors.muted,
  };
}

type ThemeContextValue = {
  preference: ThemePreference;
  colorScheme: ResolvedColorScheme;
  colors: AppColors;
  isReady: boolean;
  setPreference: (preference: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    void SecureStore.getItemAsync(THEME_PREFERENCE_KEY)
      .then((stored) => {
        if (mounted && (stored === 'system' || stored === 'light' || stored === 'dark')) {
          setPreferenceState(stored);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setIsReady(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
  }, [preference]);

  const setPreference = useCallback(async (nextPreference: ThemePreference) => {
    setPreferenceState(nextPreference);
    try {
      await SecureStore.setItemAsync(THEME_PREFERENCE_KEY, nextPreference);
    } catch {
      // Keep the in-memory preference active if device storage is temporarily unavailable.
    }
  }, []);

  const colorScheme: ResolvedColorScheme =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;
  const colors = useMemo(() => toAppColors(colorScheme), [colorScheme]);

  const value = useMemo(
    () => ({ preference, colorScheme, colors, isReady, setPreference }),
    [colorScheme, colors, isReady, preference, setPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }

  return context;
}
