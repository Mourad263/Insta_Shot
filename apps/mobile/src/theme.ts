import { StyleSheet } from 'react-native';

export const colors = {
  background: '#F4F6F5',
  surface: '#FFFFFF',
  border: '#E1E6E3',
  text: '#14201B',
  muted: '#5B6B63',
  primary: '#0B6E4F',
  onPrimary: '#FFFFFF',
  ok: '#1E9E5A',
  action: '#C77700',
  warning: '#B23B3B',
  reviewBg: '#FFF7E6',
} as const;

/** Shared action button styles (48dp minimum touch target). */
export const buttons = StyleSheet.create({
  primary: { backgroundColor: colors.primary, borderRadius: 12, minHeight: 48, paddingHorizontal: 20, justifyContent: 'center', alignItems: 'center' },
  primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  secondary: { borderWidth: 1, borderColor: colors.primary, borderRadius: 12, minHeight: 48, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center' },
  secondaryText: { color: colors.primary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  text: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  textLabel: { color: colors.muted, fontSize: 16, textAlign: 'center' },
});

/** Account display colors (spec 004). Each keeps white text/icons at WCAG AA contrast. Display only. */
export const accountColors = {
  green: '#0B6E4F',
  blue: '#1F5FAD',
  purple: '#6B3FA0',
  orange: '#A4530A',
  red: '#B23B3B',
  gray: '#4F5B57',
} as const;
export type AccountColor = keyof typeof accountColors;
export const ACCOUNT_COLOR_NAMES = Object.keys(accountColors) as AccountColor[];

export function isAccountColor(value: string | null): value is AccountColor {
  return value !== null && value in accountColors;
}
