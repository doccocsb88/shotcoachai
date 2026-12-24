import { ImageSourcePropType } from 'react-native';

import { SupportedLocale } from '../../i18n';

export interface OnboardingCoachMedia {
  poster: ImageSourcePropType;
  testShot: ImageSourcePropType;
  reference: ImageSourcePropType;
  result: ImageSourcePropType;
  clip: number | null;
}

export interface OnboardingPoseGuideItem {
  id: string;
  label: string;
  crop: number;
  guideTop: number;
  guideHeight: number;
  image: ImageSourcePropType;
  outline: ImageSourcePropType;
}

export interface OnboardingFilmDemoLook {
  id: string;
  label: string;
  isOriginal?: boolean;
  image: ImageSourcePropType;
}

export interface OnboardingFilmDemoConfig {
  clip: number | null;
  poster: ImageSourcePropType;
  looks: OnboardingFilmDemoLook[];
}

const COACH_MEDIA_BY_LOCALE: Record<SupportedLocale, OnboardingCoachMedia> = {
  en: {
    poster: require('../../../assets/onboarding/live-analysis.jpg'),
    testShot: require('../../../assets/onboarding/coach-test.jpg'),
    reference: require('../../../assets/onboarding/coach-ref.jpg'),
    result: require('../../../assets/onboarding/coach-result.jpg'),
    clip: require('../../../assets/onboarding/live-analysis.mp4')
  },
  ja: {
    poster: require('../../../assets/onboarding/ja/coach-test.webp'),
    testShot: require('../../../assets/onboarding/ja/coach-test.webp'),
    reference: require('../../../assets/onboarding/ja/coach-ref.webp'),
    result: require('../../../assets/onboarding/ja/coach-result.webp'),
    clip: null
  },
  ko: {
    poster: require('../../../assets/onboarding/ko/coach-test.webp'),
    testShot: require('../../../assets/onboarding/ko/coach-test.webp'),
    reference: require('../../../assets/onboarding/ko/coach-ref.webp'),
    result: require('../../../assets/onboarding/ko/coach-result.webp'),
    clip: null
  }
};

// 9:16 extensions of catalog poses. Guide coordinates are measured in photo widths.
// For `ja` and `ko`, the original 1024x1024 pose photo is anchored pixel-identically
// at the top of the 9:16 frame (crop: 0, guideTop: 0, guideHeight: 1.0).
const POSES_BY_LOCALE: Record<SupportedLocale, OnboardingPoseGuideItem[]> = {
  en: [
    {
      id: 'travel_bali__bali_01',
      label: 'Bali',
      crop: 0,
      guideTop: -0.01,
      guideHeight: 1.065,
      image: require('../../../assets/onboarding/guide-bali.webp'),
      outline: require('../../../assets/onboarding/guide-bali-line.webp')
    },
    {
      id: 'travel_paris__paris_06',
      label: 'Paris',
      crop: 0.177,
      guideTop: 0.177,
      guideHeight: 1.024,
      image: require('../../../assets/onboarding/guide-paris.webp'),
      outline: require('../../../assets/onboarding/guide-paris-line.webp')
    },
    {
      id: 'travel_new_york__new_york_02',
      label: 'New York',
      crop: 0,
      guideTop: -0.004,
      guideHeight: 1.024,
      image: require('../../../assets/onboarding/guide-nyc.webp'),
      outline: require('../../../assets/onboarding/guide-nyc-line.webp')
    }
  ],
  ja: [
    {
      id: 'travel_kyoto__kyoto_01',
      label: '稲荷',
      crop: 0,
      guideTop: 0,
      guideHeight: 1.0,
      image: require('../../../assets/onboarding/ja/guide-inari.webp'),
      outline: require('../../../assets/onboarding/ja/guide-inari-line.webp')
    },
    {
      id: 'travel_kyoto__kyoto_04',
      label: '嵐山',
      crop: 0,
      guideTop: 0,
      guideHeight: 1.0,
      image: require('../../../assets/onboarding/ja/guide-arashiyama.webp'),
      outline: require('../../../assets/onboarding/ja/guide-arashiyama-line.webp')
    },
    {
      id: 'travel_kyoto__kyoto_06',
      label: '京都・桜',
      crop: 0,
      guideTop: 0,
      guideHeight: 1.0,
      image: require('../../../assets/onboarding/ja/guide-sakura.webp'),
      outline: require('../../../assets/onboarding/ja/guide-sakura-line.webp')
    }
  ],
  ko: [
    {
      id: 'travel_seoul__seoul_01',
      label: '북촌',
      crop: 0,
      guideTop: 0,
      guideHeight: 1.0,
      image: require('../../../assets/onboarding/ko/guide-bukchon.webp'),
      outline: require('../../../assets/onboarding/ko/guide-bukchon-line.webp')
    },
    {
      id: 'travel_seoul__seoul_03',
      label: '성수',
      crop: 0,
      guideTop: 0,
      guideHeight: 1.0,
      image: require('../../../assets/onboarding/ko/guide-seongsu.webp'),
      outline: require('../../../assets/onboarding/ko/guide-seongsu-line.webp')
    },
    {
      id: 'travel_seoul__seoul_06',
      label: '남산',
      crop: 0,
      guideTop: 0,
      guideHeight: 1.0,
      image: require('../../../assets/onboarding/ko/guide-namsan.webp'),
      outline: require('../../../assets/onboarding/ko/guide-namsan-line.webp')
    }
  ]
};

const FILM_DEMO_BY_LOCALE: Record<SupportedLocale, OnboardingFilmDemoConfig> = {
  en: {
    clip: require('../../../assets/onboarding/lantern.mp4'),
    poster: require('../../../assets/onboarding/lantern-poster.jpg'),
    looks: [
      {
        id: 'original',
        label: 'Original',
        isOriginal: true,
        image: require('../../../assets/onboarding/lantern-original.jpg')
      },
      {
        id: 'silver_400_bw',
        label: 'Silver',
        image: require('../../../assets/onboarding/lantern-silver_mono.jpg')
      },
      {
        id: 'odyssey_bluehour',
        label: 'Blue Hour',
        image: require('../../../assets/onboarding/lantern-odyssey_bluehour.jpg')
      },
      {
        id: 'honey_gold_200',
        label: 'Honey',
        image: require('../../../assets/onboarding/lantern-golden_200.jpg')
      }
    ]
  },
  ja: {
    clip: null,
    poster: require('../../../assets/onboarding/ja/film-original.webp'),
    looks: [
      {
        id: 'original',
        label: 'Original',
        isOriginal: true,
        image: require('../../../assets/onboarding/ja/film-original.webp')
      },
      {
        id: 'silver_400_bw',
        label: 'Silver',
        image: require('../../../assets/onboarding/ja/film-silver.webp')
      },
      {
        id: 'odyssey_bluehour',
        label: 'Blue Hour',
        image: require('../../../assets/onboarding/ja/film-bluehour.webp')
      },
      {
        id: 'neon_halation_800',
        label: 'Halation',
        image: require('../../../assets/onboarding/ja/film-halation.webp')
      }
    ]
  },
  ko: {
    clip: null,
    poster: require('../../../assets/onboarding/ko/film-original.webp'),
    looks: [
      {
        id: 'original',
        label: 'Original',
        isOriginal: true,
        image: require('../../../assets/onboarding/ko/film-original.webp')
      },
      {
        id: 'silver_400_bw',
        label: 'Silver',
        image: require('../../../assets/onboarding/ko/film-silver.webp')
      },
      {
        id: 'odyssey_bluehour',
        label: 'Blue Hour',
        image: require('../../../assets/onboarding/ko/film-bluehour.webp')
      },
      {
        id: 'honey_gold_200',
        label: 'Honey',
        image: require('../../../assets/onboarding/ko/film-honey.webp')
      }
    ]
  }
};

export function getLocalizedOnboardingCoachMedia(
  locale: SupportedLocale
): OnboardingCoachMedia {
  return COACH_MEDIA_BY_LOCALE[locale] ?? COACH_MEDIA_BY_LOCALE.en;
}

export function getLocalizedOnboardingPoses(
  locale: SupportedLocale
): OnboardingPoseGuideItem[] {
  return POSES_BY_LOCALE[locale] ?? POSES_BY_LOCALE.en;
}

export function getLocalizedOnboardingFilmDemo(
  locale: SupportedLocale
): OnboardingFilmDemoConfig {
  return FILM_DEMO_BY_LOCALE[locale] ?? FILM_DEMO_BY_LOCALE.en;
}
