/**
 * ShotCoach AI — Direction A: Editorial Studio Light design tokens.
 * Warm alabaster canvas, crisp white surfaces, obsidian ink, optical cobalt & warm amber accents.
 */

export const colors = {
  background: '#F6F5F1',
  surface: '#FFFFFF',
  surfaceMuted: '#EDEBE4',
  primary: '#2557FF',
  primaryLight: '#E8EEFF',
  secondary: '#5B84FF',
  accent: '#D97706',
  accentSoft: '#FEF3C7',
  accentDark: '#B45309',
  text: '#111318',
  textMuted: '#636773',
  textTertiary: '#9598A3',
  border: '#E5E3DC',
  card: '#FFFFFF',
  white: '#FFFFFF',
  darkCanvas: '#0B0C10',
  scrimDark: 'rgba(10, 12, 16, 0.84)',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  /** Legacy name — line overlays / arrows; maps to secondary blue. */
  cyan: '#5B84FF'
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48
};

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999
};

export const typography = {
  largeTitle: 34,
  title: 28,
  headline: 22,
  body: 16,
  caption: 13,
  button: 17
};

/** RN shadow presets — warm obsidian-tinted subtle elevations. */
export const shadows = {
  card: {
    shadowColor: '#111318',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 4
  },
  button: {
    shadowColor: '#2557FF',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 5
  },
  soft: {
    shadowColor: '#111318',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2
  }
};
