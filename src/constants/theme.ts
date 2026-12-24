import { Platform, ViewStyle } from 'react-native';

/**
 * ShotCoach AI — Version 3 Design System Tokens
 * 4 Hardware Camera Body Finishes (3A Silver Cobalt, 3B Crimson Red, 3C Gunmetal Cyan, 3D Carbon Emerald)
 */

export type V3PaletteId =
  | 'obsidian_lime'
  | 'silver_cobalt'
  | 'pewter_crimson'
  | 'gunmetal_cyan'
  | 'carbon_emerald';

export interface V3PaletteMeta {
  id: V3PaletteId;
  name: string;
  short: string;
  desc: string;
  isDark: boolean;
  swatchBg: string;
  accent: string;
}

export interface V3ThemeTokens {
  id: V3PaletteId;
  isDark: boolean;
  bg: string;
  tray: string;
  trayBorder: string;
  core: string;
  coreInset: string;
  card: string;
  cardBorder: string;
  chipBg: string;
  chipBorder: string;
  secondaryBtn: string;
  filmHead: string;
  text: string;
  muted: string;
  tertiary: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  accentBorder: string;
  onAccent: string;
  reticle: string;
  dockBg: string;
  dockBorder: string;
  fadeFrom: string;
  fadeTransparent: string;
  swatchBg: string;
  success: string;
  warning: string;
  danger: string;
  darkSensor: string;
}

export const V3_PALETTE_META: Record<V3PaletteId, V3PaletteMeta> = {
  obsidian_lime: {
    id: 'obsidian_lime',
    name: 'Obsidian & Acid Lime',
    short: 'Obsidian Lime',
    desc: 'Cinematic obsidian & viewfinder acid lime (Default)',
    isDark: true,
    swatchBg: '#090A09',
    accent: '#C6FF3D'
  },
  silver_cobalt: {
    id: 'silver_cobalt',
    name: '3A · Silver Chrome & Cobalt',
    short: 'Silver Cobalt',
    desc: 'Brushed silver & optical cobalt',
    isDark: false,
    swatchBg: '#EEF1F6',
    accent: '#2557FF'
  },
  pewter_crimson: {
    id: 'pewter_crimson',
    name: '3B · Pewter & Crimson Red',
    short: 'Crimson Red',
    desc: 'Warm titanium pewter & vermilion shutter red',
    isDark: false,
    swatchBg: '#F1F0EC',
    accent: '#DC2626'
  },
  gunmetal_cyan: {
    id: 'gunmetal_cyan',
    name: '3C · Gunmetal & Ice Cyan',
    short: 'Gunmetal Cyan',
    desc: 'Deep gunmetal steel & digital ice cyan',
    isDark: true,
    swatchBg: '#0B1018',
    accent: '#38BDF8'
  },
  carbon_emerald: {
    id: 'carbon_emerald',
    name: '3D · Matte Carbon & Emerald',
    short: 'Carbon Emerald',
    desc: 'Matte carbon & focus-lock viewfinder emerald',
    isDark: true,
    swatchBg: '#0A0F0D',
    accent: '#10B981'
  }
};

export const V3_THEMES: Record<V3PaletteId, V3ThemeTokens> = {
  obsidian_lime: {
    id: 'obsidian_lime',
    isDark: true,
    bg: '#090A09',
    tray: 'rgba(255, 255, 255, 0.045)',
    trayBorder: 'rgba(255, 255, 255, 0.10)',
    core: '#121412',
    coreInset: 'rgba(255, 255, 255, 0.09)',
    card: '#121412',
    cardBorder: 'rgba(255, 255, 255, 0.10)',
    chipBg: '#181B18',
    chipBorder: 'rgba(255, 255, 255, 0.12)',
    secondaryBtn: '#161916',
    filmHead: '#0E100E',
    text: '#F5F7F5',
    muted: '#9AA49A',
    tertiary: '#858E85',
    accent: '#C6FF3D',
    accentText: '#C6FF3D',
    accentSoft: 'rgba(198, 255, 61, 0.13)',
    accentBorder: 'rgba(198, 255, 61, 0.36)',
    onAccent: '#090A09',
    reticle: '#C6FF3D',
    dockBg: 'rgba(16, 18, 16, 0.88)',
    dockBorder: 'rgba(255, 255, 255, 0.13)',
    fadeFrom: '#090A09',
    fadeTransparent: 'rgba(9, 10, 9, 0)',
    swatchBg: '#090A09',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#EF4444',
    darkSensor: '#06080C'
  },
  silver_cobalt: {
    id: 'silver_cobalt',
    isDark: false,
    bg: '#EEF1F6',
    tray: '#E1E6F0',
    trayBorder: '#CFD7E6',
    core: '#FFFFFF',
    coreInset: 'rgba(255, 255, 255, 0.95)',
    card: '#FFFFFF',
    cardBorder: '#DCE3EE',
    chipBg: '#F5F7FB',
    chipBorder: '#DCE3EE',
    secondaryBtn: '#F1F4F9',
    filmHead: '#F4F6FA',
    text: '#0F172A',
    muted: '#475569',
    tertiary: '#526074',
    accent: '#2557FF',
    accentText: '#1D4ED8',
    accentSoft: 'rgba(37, 87, 255, 0.11)',
    accentBorder: 'rgba(37, 87, 255, 0.28)',
    onAccent: '#FFFFFF',
    reticle: '#60A5FA',
    dockBg: 'rgba(255, 255, 255, 0.88)',
    dockBorder: 'rgba(15, 23, 42, 0.09)',
    fadeFrom: '#EEF1F6',
    fadeTransparent: 'rgba(238, 241, 246, 0)',
    swatchBg: '#EEF1F6',
    success: '#047857',
    warning: '#D97706',
    danger: '#DC2626',
    darkSensor: '#06080C'
  },
  pewter_crimson: {
    id: 'pewter_crimson',
    isDark: false,
    bg: '#F1F0EC',
    tray: '#E4E2DA',
    trayBorder: '#D3D0C5',
    core: '#FFFFFF',
    coreInset: 'rgba(255, 255, 255, 0.95)',
    card: '#FFFFFF',
    cardBorder: '#E2E0D8',
    chipBg: '#F7F6F2',
    chipBorder: '#E2E0D8',
    secondaryBtn: '#F3F2EE',
    filmHead: '#F6F5F1',
    text: '#141413',
    muted: '#57534E',
    tertiary: '#5E5852',
    accent: '#DC2626',
    accentText: '#B91C1C',
    accentSoft: 'rgba(220, 38, 38, 0.10)',
    accentBorder: 'rgba(220, 38, 38, 0.28)',
    onAccent: '#FFFFFF',
    reticle: '#F87171',
    dockBg: 'rgba(255, 255, 255, 0.88)',
    dockBorder: 'rgba(20, 20, 19, 0.09)',
    fadeFrom: '#F1F0EC',
    fadeTransparent: 'rgba(241, 240, 236, 0)',
    swatchBg: '#F1F0EC',
    success: '#047857',
    warning: '#D97706',
    danger: '#DC2626',
    darkSensor: '#06080C'
  },
  gunmetal_cyan: {
    id: 'gunmetal_cyan',
    isDark: true,
    bg: '#0B1018',
    tray: 'rgba(148, 163, 184, 0.08)',
    trayBorder: 'rgba(148, 163, 184, 0.16)',
    core: '#121A26',
    coreInset: 'rgba(255, 255, 255, 0.08)',
    card: '#141E2C',
    cardBorder: 'rgba(148, 163, 184, 0.15)',
    chipBg: '#182334',
    chipBorder: 'rgba(148, 163, 184, 0.16)',
    secondaryBtn: '#1B2738',
    filmHead: '#0D141E',
    text: '#F1F5F9',
    muted: '#94A3B8',
    tertiary: '#8A9BB2',
    accent: '#38BDF8',
    accentText: '#38BDF8',
    accentSoft: 'rgba(56, 189, 248, 0.15)',
    accentBorder: 'rgba(56, 189, 248, 0.36)',
    onAccent: '#07111E',
    reticle: '#38BDF8',
    dockBg: 'rgba(15, 22, 33, 0.88)',
    dockBorder: 'rgba(148, 163, 184, 0.18)',
    fadeFrom: '#0B1018',
    fadeTransparent: 'rgba(11, 16, 24, 0)',
    swatchBg: '#0B1018',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#EF4444',
    darkSensor: '#06080C'
  },
  carbon_emerald: {
    id: 'carbon_emerald',
    isDark: true,
    bg: '#0A0F0D',
    tray: 'rgba(255, 255, 255, 0.055)',
    trayBorder: 'rgba(255, 255, 255, 0.11)',
    core: '#121916',
    coreInset: 'rgba(255, 255, 255, 0.08)',
    card: '#141C18',
    cardBorder: 'rgba(255, 255, 255, 0.11)',
    chipBg: '#18221D',
    chipBorder: 'rgba(255, 255, 255, 0.12)',
    secondaryBtn: '#1B2621',
    filmHead: '#0C120F',
    text: '#F2F7F4',
    muted: '#93A69C',
    tertiary: '#869C90',
    accent: '#10B981',
    accentText: '#34D399',
    accentSoft: 'rgba(16, 185, 129, 0.16)',
    accentBorder: 'rgba(16, 185, 129, 0.36)',
    onAccent: '#05130D',
    reticle: '#34D399',
    dockBg: 'rgba(14, 20, 17, 0.88)',
    dockBorder: 'rgba(255, 255, 255, 0.14)',
    fadeFrom: '#0A0F0D',
    fadeTransparent: 'rgba(10, 15, 13, 0)',
    swatchBg: '#0A0F0D',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#EF4444',
    darkSensor: '#06080C'
  }
};

export const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace'
});

/** Static fallback tokens (3A Silver Cobalt) for legacy callers. */
export const colors = {
  background: V3_THEMES.silver_cobalt.bg,
  surface: V3_THEMES.silver_cobalt.card,
  surfaceMuted: V3_THEMES.silver_cobalt.chipBg,
  primary: V3_THEMES.silver_cobalt.accent,
  primaryLight: 'rgba(37, 87, 255, 0.11)',
  secondary: '#60A5FA',
  accent: '#D97706',
  accentSoft: '#FEF3C7',
  accentDark: '#B45309',
  text: V3_THEMES.silver_cobalt.text,
  textMuted: V3_THEMES.silver_cobalt.muted,
  textTertiary: V3_THEMES.silver_cobalt.tertiary,
  border: V3_THEMES.silver_cobalt.cardBorder,
  card: V3_THEMES.silver_cobalt.card,
  white: '#FFFFFF',
  darkCanvas: '#06080C',
  scrimDark: 'rgba(6, 8, 12, 0.86)',
  success: '#10B981',
  warning: '#D97706',
  danger: '#DC2626',
  cyan: '#60A5FA'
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
  xl: 26,
  pill: 999
};

export const typography = {
  largeTitle: 32,
  title: 26,
  headline: 20,
  body: 15,
  caption: 12,
  button: 15
};

function withHexAlpha(hexColor: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const match = /^#([0-9a-fA-F]{6})$/.exec(hexColor.trim());
  if (!match) {
    return hexColor;
  }
  const intVal = parseInt(match[1], 16);
  const r = (intVal >> 16) & 255;
  const g = (intVal >> 8) & 255;
  const b = intVal & 255;
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function getMachinedShadow(isDark: boolean): ViewStyle {
  return Platform.select<ViewStyle>({
    ios: isDark
      ? {
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.42,
          shadowRadius: 16
        }
      : {
          shadowColor: '#0F172A',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.07,
          shadowRadius: 14
        },
    default: isDark
      ? {
          elevation: 4,
          shadowColor: 'rgba(0, 0, 0, 0.55)'
        }
      : {
          elevation: 2,
          shadowColor: 'rgba(15, 23, 42, 0.22)'
        }
  });
}

export function getControlShadow(isDark: boolean): ViewStyle {
  return Platform.select<ViewStyle>({
    ios: getMachinedShadow(isDark),
    default: isDark
      ? {
          elevation: 2,
          shadowColor: 'rgba(0, 0, 0, 0.45)'
        }
      : {
          elevation: 0
        }
  });
}

export function getAccentButtonShadow(
  accentColor: string,
  options?: {
    height?: number;
    opacity?: number;
    radius?: number;
    androidElevation?: number;
    androidAlpha?: number;
  }
): ViewStyle {
  const height = options?.height ?? 8;
  const opacity = options?.opacity ?? 0.22;
  const shadowRadius = options?.radius ?? 14;
  const androidElevation = options?.androidElevation ?? 2;
  const androidAlpha = options?.androidAlpha ?? 0.42;

  return Platform.select<ViewStyle>({
    ios: {
      shadowColor: accentColor,
      shadowOffset: { width: 0, height },
      shadowOpacity: opacity,
      shadowRadius
    },
    default: {
      elevation: androidElevation,
      shadowColor: withHexAlpha(accentColor, androidAlpha)
    }
  });
}

export const shadows = {
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.07,
      shadowRadius: 18
    },
    default: {
      elevation: 2,
      shadowColor: 'rgba(15, 23, 42, 0.22)'
    }
  }),
  button: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 14
    },
    default: {
      elevation: 2.5,
      shadowColor: 'rgba(15, 23, 42, 0.28)'
    }
  }),
  soft: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 10
    },
    default: {
      elevation: 1,
      shadowColor: 'rgba(15, 23, 42, 0.16)'
    }
  })
};
