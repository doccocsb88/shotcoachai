import { ImageSourcePropType } from 'react-native';

import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';

export const ONBOARDING_STEP_COUNT = 3;

export type CoachModeId = 'original' | 'pose' | 'full';

export interface OnboardingCoachMode {
  id: CoachModeId;
  label: string;
  image: ImageSourcePropType;
  hudTag: string;
  hudBg: string;
  hudColor: string;
  hudBorder: string;
  cue: string;
}

export interface OnboardingPoseItem {
  id: string;
  label: string;
  image: ImageSourcePropType;
  outline: ImageSourcePropType;
  meta: string;
}

export interface OnboardingFilmStock {
  id: string;
  label: string;
  image: ImageSourcePropType;
  stock: string;
  swatches: [string, string, string];
}

export interface OnboardingStepCopy {
  stepLabel: string;
  title: string;
  subtitle: string;
}

export interface PaywallHeroSlide {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  image: ImageSourcePropType;
  outline?: ImageSourcePropType;
}

const STEP1_ORIGINAL = require('../../../assets/onboarding/step1-original.webp');
const STEP1_VIEWFINDER = require('../../../assets/onboarding/step1-viewfinder.webp');
const STEP1_FULLCOACH = require('../../../assets/onboarding/step1-fullcoach.webp');

const POSE_COUPLE_BEACH = require('../../../assets/onboarding/pose-couple-beach.webp');
const OUT_COUPLE_BEACH = require('../../../assets/onboarding/out-couple-beach.webp');
const POSE_SOLO_STREET = require('../../../assets/onboarding/pose-solo-street.webp');
const OUT_SOLO_STREET = require('../../../assets/onboarding/out-solo-street.webp');
const POSE_DUO_URBAN = require('../../../assets/onboarding/pose-duo-urban.webp');
const OUT_DUO_URBAN = require('../../../assets/onboarding/out-duo-urban.webp');

const FILM_COASTAL = require('../../../assets/onboarding/film-coastal.webp');
const FILM_AMBER_SLIDE = require('../../../assets/onboarding/film-amber-slide.webp');
const FILM_BLUEHOUR = require('../../../assets/onboarding/film-bluehour.webp');
const FILM_SAKURA = require('../../../assets/onboarding/film-sakura.webp');

const PAYWALL_HERO = require('../../../assets/onboarding/paywall-hero.webp');

export const COACH_MODES: OnboardingCoachMode[] = [
  {
    id: 'original',
    label: 'Original',
    image: STEP1_ORIGINAL,
    hudTag: 'ORIGINAL · BEFORE COACH',
    hudBg: 'rgba(15,23,42,0.82)',
    hudColor: '#E2E8F0',
    hudBorder: 'rgba(255,255,255,0.22)',
    cue: 'Everyday snapshot: stiff straight posture & centered eye-level frame.'
  },
  {
    id: 'pose',
    label: 'AI Pose',
    image: STEP1_VIEWFINDER,
    hudTag: 'AI POSE · NATURAL STANCE',
    hudBg: 'rgba(15,23,42,0.82)',
    hudColor: '#93C5FD',
    hudBorder: 'rgba(147,197,253,0.40)',
    cue: 'Direct Coach refines hand placement & turns you into golden light.'
  },
  {
    id: 'full',
    label: 'AI Coach',
    image: STEP1_FULLCOACH,
    hudTag: 'FULL AI COACH · POSE + ANGLE',
    hudBg: 'rgba(16,185,129,0.92)',
    hudColor: '#052E16',
    hudBorder: 'rgba(52,211,153,0.55)',
    cue: 'Upgrades pose, 3/4 camera angle & framing — same you, same scene.'
  }
];

export const ONBOARDING_POSES: OnboardingPoseItem[] = [
  {
    id: 'couple_beach',
    label: 'Couple Beach',
    image: POSE_COUPLE_BEACH,
    outline: OUT_COUPLE_BEACH,
    meta: 'Standing · Holding Hands · Eye Level'
  },
  {
    id: 'solo_street',
    label: 'Solo Bridge',
    image: POSE_SOLO_STREET,
    outline: OUT_SOLO_STREET,
    meta: 'Candid Rail · Slight Tilt · Eye Level'
  },
  {
    id: 'duo_urban',
    label: 'Duo Path',
    image: POSE_DUO_URBAN,
    outline: OUT_DUO_URBAN,
    meta: 'Walking Trail · Arm Raised · Eye Level'
  }
];

export const ONBOARDING_FILM_STOCKS: OnboardingFilmStock[] = [
  {
    id: 'coastal_blue',
    label: 'Coastal Blue',
    image: FILM_COASTAL,
    stock: 'Retro Negative · DR200 · H-2 S+1',
    swatches: ['#38BDF8', '#E0F2FE', '#D6C7B2']
  },
  {
    id: 'amber_slide_g4',
    label: 'Amber Slide G4',
    image: FILM_AMBER_SLIDE,
    stock: 'Muted Chrome · Warm R+1 B-2',
    swatches: ['#D97706', '#FDE68A', '#7C2D12']
  },
  {
    id: 'blue_hour',
    label: 'Blue Hour',
    image: FILM_BLUEHOUR,
    stock: 'Cinema Matte · DR400 · Cool',
    swatches: ['#1D4ED8', '#60A5FA', '#F59E0B']
  },
  {
    id: 'sakura_street',
    label: 'Sakura Street',
    image: FILM_SAKURA,
    stock: 'Retro Negative · Airy Pastel',
    swatches: ['#F472B6', '#FBCFE8', '#94A3B8']
  }
];

export const ONBOARDING_STEP_COPY: OnboardingStepCopy[] = [
  {
    stepLabel: '01 / 03',
    title: 'AI photo coach in your real scene',
    subtitle:
      'Take a quick shot — AI shows a better pose, angle, and framing while keeping you and your background.'
  },
  {
    stepLabel: '02 / 03',
    title: 'Match 120+ solo & couple silhouettes',
    subtitle:
      'Overlay pixel-aligned pose guides onto your live camera so nobody ever feels awkward.'
  },
  {
    stepLabel: '03 / 03',
    title: `${PHOTO_RECIPES.length} optical film stocks, identity locked`,
    subtitle:
      'Apply authentic Retro Negative & Amber Slide tones without altering faces or poses.'
  }
];

export const PAYWALL_HERO_SLIDES: PaywallHeroSlide[] = [
  {
    id: 'pro_optics',
    tag: 'PRO OPTICS · UNLIMITED',
    title: 'Unlock Unlimited Optical AI',
    subtitle: 'Real-time pose, angle & framing reference',
    image: PAYWALL_HERO
  },
  {
    id: 'direct_coach',
    tag: 'DIRECT AI COACH',
    title: 'Instant Pose & Angle Reference',
    subtitle: 'See your exact scene upgraded before you shoot',
    image: STEP1_FULLCOACH
  },
  {
    id: 'pose_silhouettes',
    tag: '120+ SILHOUETTES',
    title: 'Live Pose Guides on Camera',
    subtitle: 'Solo, couple & street outlines matched 1:1',
    image: POSE_COUPLE_BEACH,
    outline: OUT_COUPLE_BEACH
  },
  {
    id: 'film_stocks',
    tag: `${PHOTO_RECIPES.length} FILM STOCKS`,
    title: 'Authentic Film, Identity Locked',
    subtitle: 'Retro Negative, Amber Slide & Blue Hour looks',
    image: FILM_BLUEHOUR
  }
];
