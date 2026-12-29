/**
 * Bhojora Customer Mobile Design Tokens — mirrors root DESIGN.md exactly.
 * Light coastal Bengal daylight theme: warm cream canvas, terracotta primary,
 * forest-green success, saffron accent (no pure #000000 / #FFFFFF).
 */

export const colors = {
  canvas: '#F7F1E6',
  surface: '#FFFCF8',
  surfaceAlt: '#EFE8DC',
  border: '#DDD5CD',
  ink950: '#171412',
  ink800: '#3A3430',
  ink600: '#635B55',
  ink400: '#9E938B',
  primary: '#8D352A',
  primaryDark: '#6D271E',
  primarySoft: '#FBEFEF',
  success: '#344B3E',
  successSoft: '#EDF3EF',
  successInk: '#1E3025',
  accent: '#E4A746',
  accentSoft: '#FCF5E8',
  danger: '#C8322B',
  dangerSoft: '#FCECEB',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  section: 40,
} as const;

export const radii = {
  tag: 4,
  input: 8,
  card: 12,
  panel: 16,
  pill: 9999,
} as const;

export const typography = {
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const, color: colors.ink950 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const, color: colors.ink950 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const, color: colors.ink800 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const, color: colors.ink800 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const, color: colors.ink600 },
} as const;

export const touchTarget = {
  min: 44,
  primaryButton: 48,
} as const;
