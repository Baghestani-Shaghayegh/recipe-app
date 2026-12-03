import { Platform, useColorScheme } from 'react-native';

export const Colors = {
  light: {
    // Warm cream and soft orange, after docs/design/reference-cookly.webp.
    text: '#2A2420',
    textSecondary: '#7D726A',
    background: '#F8F4EF',
    card: '#FFFFFF',
    border: '#ECE3DA',
    accent: '#D9661C',
    accentText: '#FFFFFF',
    chip: '#F2EAE1',
    danger: '#B91C1C',
    dangerSoft: '#FDECEC',
  },
  dark: {
    text: '#F5F0EB',
    textSecondary: '#ABA29B',
    background: '#151210',
    card: '#211D1A',
    border: '#3A332E',
    accent: '#F2913F',
    accentText: '#1F1A17',
    chip: '#2C2622',
    danger: '#F87171',
    dangerSoft: '#3A1F1D',
  },
} as const;

export type ThemeColors = (typeof Colors)['light' | 'dark'];

export const Spacing = {
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 24,
  six: 32,
} as const;

export const MaxContentWidth = 720;

export function useTheme(): ThemeColors {
  return useColorScheme() === 'dark' ? Colors.dark : Colors.light;
}

/** The serif used for recipe names and section headings (system fonts, nothing to download). */
export const SerifFont = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Times New Roman", serif',
});
