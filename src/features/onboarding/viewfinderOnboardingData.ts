import { ImageSourcePropType } from 'react-native';

import { type CoachModeId } from './onboardingData';

export const VIEWFINDER_STEP_COUNT = 3;

export interface ViewfinderCoachMode {
  id: CoachModeId;
  label: string;
  image: ImageSourcePropType;
  title: string;
  body: string;
  /** v3 plays the modes by itself, so its copy never asks for a tap. */
  motionBody?: string;
  reticle: {
    leftPct: number;
    topPct: number;
  };
}

export interface ViewfinderPoseItem {
  id: string;
  label: string;
  image: ImageSourcePropType;
  outline: ImageSourcePropType;
}

export interface ViewfinderFilmLook {
  id: string;
  label: string;
  /** v3 only; v2 shows the label and one shared body. */
  title?: string;
  body?: string;
  image: ImageSourcePropType;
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

export const VIEWFINDER_COACH_MODES: ViewfinderCoachMode[] = [
  {
    id: 'original',
    label: 'Original',
    image: STEP1_ORIGINAL,
    title: 'The first shot',
    body: 'Her feet are close to the edge. Tap Frame to give her more room.',
    motionBody: 'Her feet are close to the edge, and she is standing stiff.',
    reticle: { leftPct: 0.50, topPct: 0.25 }
  },
  {
    id: 'pose',
    label: 'Frame',
    image: STEP1_VIEWFINDER,
    title: 'Step back a little',
    body: 'Keep both feet in the frame. Tap Pose to soften her stance.',
    motionBody: 'A little more room keeps both feet in the frame.',
    reticle: { leftPct: 0.38, topPct: 0.29 }
  },
  {
    id: 'full',
    label: 'Pose',
    image: STEP1_FULLCOACH,
    title: 'Shift your weight',
    body: 'Rest one hand on the railing and slide one foot forward.',
    reticle: { leftPct: 0.48, topPct: 0.29 }
  }
];

export const VIEWFINDER_POSES: ViewfinderPoseItem[] = [
  {
    id: 'couple_beach',
    label: 'Beach',
    image: POSE_COUPLE_BEACH,
    outline: OUT_COUPLE_BEACH
  },
  {
    id: 'solo_street',
    label: 'Street',
    image: POSE_SOLO_STREET,
    outline: OUT_SOLO_STREET
  },
  {
    id: 'duo_urban',
    label: 'City',
    image: POSE_DUO_URBAN,
    outline: OUT_DUO_URBAN
  }
];

export const VIEWFINDER_POSE_COPY = {
  title: 'Match the pose',
  body: 'Choose a pose, then line up your shoulders with the outline.'
} as const;

export const VIEWFINDER_FILM_LOOKS: ViewfinderFilmLook[] = [
  {
    id: 'coastal_blue',
    label: 'Coastal',
    image: FILM_COASTAL
  },
  {
    id: 'amber_slide_g4',
    label: 'Amber Slide',
    image: FILM_AMBER_SLIDE
  },
  {
    id: 'blue_hour',
    label: 'Blue Hour',
    image: FILM_BLUEHOUR
  },
  {
    id: 'sakura_street',
    label: 'Sakura',
    image: FILM_SAKURA
  }
];

/**
 * v3: the photo coached on page 1, then the same photo through four real recipes (ids match
 * `photoRecipeLibrary`). The `look-*` files are `step1-fullcoach` rendered by the app's film kernels.
 */
export const VIEWFINDER_MOTION_FILMS: ViewfinderFilmLook[] = [
  {
    id: 'original',
    label: 'Original',
    image: STEP1_FULLCOACH,
    title: 'Now add film',
    body: 'Same photo, no film look yet.'
  },
  {
    id: 'odyssey_vintage',
    label: 'Vintage',
    image: require('../../../assets/onboarding/look-vintage.webp'),
    title: 'Odyssey Vintage',
    body: 'Balanced, golden travel film.'
  },
  {
    id: 'sunny_day_film',
    label: 'Sunny',
    image: require('../../../assets/onboarding/look-sunny.webp'),
    title: 'Sunny Day Film',
    body: 'Vibrant, sunlit summer color.'
  },
  {
    id: 'odyssey_bluehour',
    label: 'Blue Hour',
    image: require('../../../assets/onboarding/look-bluehour.webp'),
    title: 'Odyssey Blue Hour',
    body: 'Cool, cinematic twilight tones.'
  },
  {
    id: 'honey_gold_200',
    label: 'Honey',
    image: require('../../../assets/onboarding/look-honey.webp'),
    title: 'Honey Gold 200',
    body: 'Nostalgic, sunny, honeyed warmth.'
  }
];

/** v3 autoplay per step: select item `index` at `atMs` after the page appears. */
export const VIEWFINDER_STORIES: ReadonlyArray<{
  beats: ReadonlyArray<{ atMs: number; index: number }>;
  endMs: number;
}> = [
  {
    beats: [
      { atMs: 1500, index: 1 },
      { atMs: 3500, index: 2 }
    ],
    endMs: 4600
  },
  { beats: [], endMs: 2400 },
  {
    beats: [
      { atMs: 1200, index: 1 },
      { atMs: 2400, index: 2 },
      { atMs: 3600, index: 3 },
      { atMs: 4800, index: 4 }
    ],
    endMs: 5800
  }
];

export const VIEWFINDER_FILM_BODY = 'Tap a film look to see a sample photo in that style.';
