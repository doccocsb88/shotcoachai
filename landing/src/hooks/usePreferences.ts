import { useEffect, useState } from 'react';
import type { Lang } from '../data/content';

export type CameraFinishId = 'silver_cobalt' | 'pewter_crimson' | 'gunmetal_cyan' | 'carbon_emerald';

export interface CameraFinishMeta {
  id: CameraFinishId;
  swatchBg: string;
  accent: string;
  isDark: boolean;
}

export const CAMERA_FINISHES: CameraFinishMeta[] = [
  { id: 'silver_cobalt', swatchBg: '#EEF1F6', accent: '#2557FF', isDark: false },
  { id: 'pewter_crimson', swatchBg: '#F1F0EC', accent: '#DC2626', isDark: false },
  { id: 'gunmetal_cyan', swatchBg: '#0B1018', accent: '#38BDF8', isDark: true },
  { id: 'carbon_emerald', swatchBg: '#0A0F0D', accent: '#10B981', isDark: true }
];

const VALID_FINISHES = new Set<CameraFinishId>(CAMERA_FINISHES.map((f) => f.id));

function getInitialFinish(): CameraFinishId {
  if (typeof window === 'undefined') return 'silver_cobalt';
  try {
    const stored = localStorage.getItem('shotcoach_finish') as CameraFinishId | null;
    if (stored && VALID_FINISHES.has(stored)) return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'gunmetal_cyan' : 'silver_cobalt';
  } catch {
    return 'silver_cobalt';
  }
}

function getInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  try {
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang === 'en' || qLang === 'vi') return qLang;
    const stored = localStorage.getItem('shotcoach_lang');
    if (stored === 'en' || stored === 'vi') return stored;
    return 'en';
  } catch {
    return 'en';
  }
}

export function usePreferences() {
  const [finish, setFinish] = useState<CameraFinishId>(getInitialFinish);
  const [lang, setLang] = useState<Lang>(getInitialLang);

  useEffect(() => {
    const meta = CAMERA_FINISHES.find((f) => f.id === finish) ?? CAMERA_FINISHES[0];
    const root = document.documentElement;
    root.setAttribute('data-finish', finish);
    root.setAttribute('data-theme', meta.isDark ? 'dark' : 'light');
    if (meta.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('shotcoach_finish', finish);
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }, [finish]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('shotcoach_lang', lang);
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }, [lang]);

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'vi' : 'en'));

  return { finish, setFinish, lang, setLang, toggleLang };
}
