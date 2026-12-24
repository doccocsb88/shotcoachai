import { ImageSourcePropType } from 'react-native';

import { SupportedLocale } from '../../i18n';
import { PhotoRecipe } from '../../models/photoRecipe';
import { Pose } from '../../models/pose';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { getFeaturedPoses, queryPoses } from '../pose-collection/poseLibrary';

export type HomePoseFilterId = 'all' | 'couple' | 'solo' | 'beach' | 'street';
export type CoachHeroScenarioSlotId = 'hoian' | 'cafe' | 'street' | 'couple';

export interface CoachHeroScenario {
  id: CoachHeroScenarioSlotId;
  contentPositionTop: string;
  before: ImageSourcePropType;
  after: ImageSourcePropType;
}

export interface HomeDarkroomMedia {
  enhance: ImageSourcePropType;
  compose: ImageSourcePropType;
  cleanup: ImageSourcePropType;
}

const HERO_SCENARIOS_BY_LOCALE: Record<SupportedLocale, CoachHeroScenario[]> = {
  en: [
    {
      id: 'hoian',
      contentPositionTop: '35%',
      before: require('../../../assets/home/coach-hoian-before.webp'),
      after: require('../../../assets/home/coach-hoian-after.webp')
    },
    {
      id: 'cafe',
      contentPositionTop: '25%',
      before: require('../../../assets/home/coach-cafe-before.webp'),
      after: require('../../../assets/home/coach-cafe-after.webp')
    },
    {
      id: 'street',
      contentPositionTop: '30%',
      before: require('../../../assets/home/coach-street-before.webp'),
      after: require('../../../assets/home/coach-street-after.webp')
    },
    {
      id: 'couple',
      contentPositionTop: '22%',
      before: require('../../../assets/home/coach-couple-before.webp'),
      after: require('../../../assets/home/coach-couple-after.webp')
    }
  ],
  ja: [
    {
      id: 'hoian',
      contentPositionTop: '35%',
      before: require('../../../assets/home/ja/hero-sakura-before.webp'),
      after: require('../../../assets/home/ja/hero-sakura-after.webp')
    },
    {
      id: 'cafe',
      contentPositionTop: '25%',
      before: require('../../../assets/home/ja/hero-cafe-before.webp'),
      after: require('../../../assets/home/ja/hero-cafe-after.webp')
    },
    {
      id: 'street',
      contentPositionTop: '30%',
      before: require('../../../assets/home/ja/hero-street-before.webp'),
      after: require('../../../assets/home/ja/hero-street-after.webp')
    },
    {
      id: 'couple',
      contentPositionTop: '22%',
      before: require('../../../assets/home/ja/hero-couple-before.webp'),
      after: require('../../../assets/home/ja/hero-couple-after.webp')
    }
  ],
  ko: [
    {
      id: 'hoian',
      contentPositionTop: '35%',
      before: require('../../../assets/home/ko/hero-seoul-before.webp'),
      after: require('../../../assets/home/ko/hero-seoul-after.webp')
    },
    {
      id: 'cafe',
      contentPositionTop: '25%',
      before: require('../../../assets/home/ko/hero-cafe-before.webp'),
      after: require('../../../assets/home/ko/hero-cafe-after.webp')
    },
    {
      id: 'street',
      contentPositionTop: '30%',
      before: require('../../../assets/home/ko/hero-street-before.webp'),
      after: require('../../../assets/home/ko/hero-street-after.webp')
    },
    {
      id: 'couple',
      contentPositionTop: '22%',
      before: require('../../../assets/home/ko/hero-couple-before.webp'),
      after: require('../../../assets/home/ko/hero-couple-after.webp')
    }
  ]
};

const DARKROOM_MEDIA_BY_LOCALE: Record<SupportedLocale, HomeDarkroomMedia> = {
  en: {
    enhance: require('../../../assets/onboarding/coach-result.jpg'),
    compose: require('../../../assets/home/coach-cafe-after.webp'),
    cleanup: require('../../../assets/home/coach-street-after.webp')
  },
  ja: {
    enhance: require('../../../assets/home/ja/darkroom-enhance.webp'),
    compose: require('../../../assets/home/ja/darkroom-compose.webp'),
    cleanup: require('../../../assets/home/ja/darkroom-cleanup.webp')
  },
  ko: {
    enhance: require('../../../assets/home/ko/darkroom-enhance.webp'),
    compose: require('../../../assets/home/ko/darkroom-compose.webp'),
    cleanup: require('../../../assets/home/ko/darkroom-cleanup.webp')
  }
};

const PRIORITY_RECIPE_IDS_BY_LOCALE: Partial<Record<SupportedLocale, string[]>> = {
  ja: [
    'sakura_street',
    'japanese_sea',
    'anime-summer',
    'instant_matte_in',
    'neon_halation_800',
    'golden_autumn'
  ],
  ko: [
    'seoul_cafe_bright',
    'porcelain_skin',
    'warm_latte_matte',
    'peach_editorial',
    'romantic_haze',
    'pastel_airy_400'
  ]
};

const PRIORITY_POSE_COLLECTIONS_BY_LOCALE: Partial<
  Record<SupportedLocale, Record<HomePoseFilterId, string[]>>
> = {
  ja: {
    all: [
      'travel_kyoto',
      'coffee_minimal',
      'group_autumn_besties',
      'girl_ivy_wall_cozy',
      'girl_garden_path',
      'couple_outdoor_playful'
    ],
    couple: [
      'travel_kyoto',
      'couple_outdoor_playful',
      'couple_candid_dates',
      'group_autumn_besties'
    ],
    solo: [
      'travel_kyoto',
      'coffee_minimal',
      'girl_ivy_wall_cozy',
      'girl_garden_path',
      'girl_park_road',
      'indoor_gallery'
    ],
    beach: [
      'girl_coastal_playful',
      'beach_breezy',
      'beach_sunset',
      'travel_busan_blueline'
    ],
    street: [
      'travel_kyoto',
      'girl_ivy_wall_cozy',
      'group_autumn_besties',
      'girl_brick_wall_chic',
      'girl_standing_essentials'
    ]
  },
  ko: {
    all: [
      'travel_seoul',
      'group_seoul_seongsu',
      'couple_seoul_namsan',
      'travel_busan_blueline',
      'girl_korean_natural',
      'girl_korean_street'
    ],
    couple: [
      'couple_seoul_namsan',
      'travel_seoul',
      'couple_candid_dates',
      'couple_outdoor_playful'
    ],
    solo: [
      'group_seoul_seongsu',
      'girl_korean_natural',
      'travel_busan_blueline',
      'girl_korean_street',
      'travel_seoul',
      'coffee_minimal'
    ],
    beach: [
      'travel_busan_blueline',
      'girl_coastal_playful',
      'beach_sunset',
      'beach_breezy'
    ],
    street: [
      'travel_seoul',
      'group_seoul_seongsu',
      'girl_korean_natural',
      'girl_korean_street',
      'travel_busan_blueline'
    ]
  }
};

export function getLocalizedCoachHeroScenarios(locale: SupportedLocale): CoachHeroScenario[] {
  return HERO_SCENARIOS_BY_LOCALE[locale] ?? HERO_SCENARIOS_BY_LOCALE.en;
}

export function getLocalizedDarkroomMedia(locale: SupportedLocale): HomeDarkroomMedia {
  return DARKROOM_MEDIA_BY_LOCALE[locale] ?? DARKROOM_MEDIA_BY_LOCALE.en;
}

export function getLocalizedFeaturedRecipes(locale: SupportedLocale, count: number): PhotoRecipe[] {
  const priorityIds = PRIORITY_RECIPE_IDS_BY_LOCALE[locale];
  if (!priorityIds || priorityIds.length === 0) {
    return PHOTO_RECIPES.slice(0, count);
  }

  const byId = new Map(PHOTO_RECIPES.map(recipe => [recipe.id, recipe]));
  const result: PhotoRecipe[] = [];
  const seen = new Set<string>();

  for (const id of priorityIds) {
    if (result.length >= count) break;
    const recipe = byId.get(id);
    if (recipe && !seen.has(recipe.id)) {
      seen.add(recipe.id);
      result.push(recipe);
    }
  }

  if (result.length < count) {
    for (const recipe of PHOTO_RECIPES) {
      if (result.length >= count) break;
      if (!seen.has(recipe.id)) {
        seen.add(recipe.id);
        result.push(recipe);
      }
    }
  }

  return result;
}

function matchesHomePoseFilter(pose: Pose, filter: HomePoseFilterId): boolean {
  if (filter === 'couple') return pose.subjectCount === 2;
  if (filter === 'solo') return pose.subjectCount === 1;
  if (filter === 'beach') return pose.primaryLocation === 'beach';
  if (filter === 'street') return pose.primaryLocation === 'street';
  return true;
}

export function getLocalizedHomePoses(
  locale: SupportedLocale,
  filter: HomePoseFilterId,
  count: number
): Pose[] {
  const allPoses = queryPoses({});
  const filtered = allPoses.filter(pose => matchesHomePoseFilter(pose, filter));
  const priorityCollectionIds = PRIORITY_POSE_COLLECTIONS_BY_LOCALE[locale]?.[filter];

  if (!priorityCollectionIds || priorityCollectionIds.length === 0) {
    const sourceList = filtered.length >= 4 ? filtered : getFeaturedPoses(8);
    return sourceList.slice(0, count);
  }

  // Bucket filter-matched poses by collection in priority order, then round-robin pick
  // so the Home grid showcases variety across localized collections.
  const buckets = new Map<string, Pose[]>();
  for (const collectionId of priorityCollectionIds) {
    buckets.set(collectionId, []);
  }
  for (const pose of filtered) {
    if (pose.collectionId && buckets.has(pose.collectionId)) {
      buckets.get(pose.collectionId)!.push(pose);
    }
  }

  const orderedBuckets = priorityCollectionIds
    .map(id => buckets.get(id) ?? [])
    .filter(list => list.length > 0);

  const selected: Pose[] = [];
  const seen = new Set<string>();
  let pass = 0;

  while (selected.length < count) {
    let addedInPass = false;
    for (const bucket of orderedBuckets) {
      if (selected.length >= count) break;
      const pose = bucket[pass];
      if (pose && !seen.has(pose.id)) {
        seen.add(pose.id);
        selected.push(pose);
        addedInPass = true;
      }
    }
    if (!addedInPass) break;
    pass += 1;
  }

  if (selected.length < count) {
    const fallbackPool = filtered.length >= count ? filtered : getFeaturedPoses(8);
    for (const pose of fallbackPool) {
      if (selected.length >= count) break;
      if (!seen.has(pose.id)) {
        seen.add(pose.id);
        selected.push(pose);
      }
    }
  }

  return selected;
}
