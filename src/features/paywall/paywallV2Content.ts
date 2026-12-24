import { type ImageSourcePropType } from 'react-native';

import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { type PaywallSource } from '../../services/tracking/TrackingManager';

const COACH_RESULT = require('../../../assets/onboarding/coach-result.jpg');
const COACH_TEST = require('../../../assets/onboarding/coach-test.jpg');
const LANTERN_BLUEHOUR = require('../../../assets/onboarding/lantern-odyssey_bluehour.jpg');
const LANTERN_ORIGINAL = require('../../../assets/onboarding/lantern-original.jpg');
const GUIDE_BALI = require('../../../assets/onboarding/guide-bali.webp');
const GUIDE_BALI_LINE = require('../../../assets/onboarding/guide-bali-line.webp');

export interface PaywallV2HeroSpec {
  contextKey: 'coach' | 'film' | 'pose' | 'darkroom';
  tag: string;
  headline: string;
  subline: string;
  afterImage: ImageSourcePropType;
  beforeImage?: ImageSourcePropType;
  outlineImage?: ImageSourcePropType;
  toggleActiveLabel: string;
  toggleInactiveLabel: string;
  contentPositionTop: string;
  slideTag: string;
}

export const PAYWALL_V2_FEATURES = [
  'Unlimited AI Coach',
  '500+ Pose Guides',
  `All ${PHOTO_RECIPES.length} Film Stocks`,
  '100% Ad-Free Studio'
] as const;

export function resolvePaywallV2Hero(paywallSource?: PaywallSource): PaywallV2HeroSpec {
  if (paywallSource === 'locked_recipe' || paywallSource === 'film_capture_limit') {
    return {
      contextKey: 'film',
      tag: `PRO FILM LAB · ${PHOTO_RECIPES.length} STOCKS`,
      headline: 'Shoot every film stock.',
      subline: 'Unlimited analog recipes, intensity control & live looks.',
      afterImage: LANTERN_BLUEHOUR,
      beforeImage: LANTERN_ORIGINAL,
      toggleActiveLabel: 'Blue Hour',
      toggleInactiveLabel: 'Original',
      contentPositionTop: '12%',
      slideTag: 'v2_film_bluehour'
    };
  }

  if (
    paywallSource === 'pose_match_limit' ||
    paywallSource === 'pose_capture_limit' ||
    paywallSource === 'non_ai_credit_limit'
  ) {
    return {
      contextKey: 'pose',
      tag: 'LIVE SILHOUETTES · 500+ POSES',
      headline: 'Never feel awkward on camera.',
      subline: '500+ solo, couple & travel guides overlaid live in viewfinder.',
      afterImage: GUIDE_BALI,
      outlineImage: GUIDE_BALI_LINE,
      toggleActiveLabel: 'Guide ON',
      toggleInactiveLabel: 'Guide OFF',
      contentPositionTop: '10%',
      slideTag: 'v2_pose_bali'
    };
  }

  if (paywallSource === 'locked_tool') {
    return {
      contextKey: 'darkroom',
      tag: 'AI DARKROOM · PRO TOOLS',
      headline: 'Studio edits in one tap.',
      subline: 'Unlock every AI edit tool, natural retouching & full-res saves.',
      afterImage: COACH_RESULT,
      beforeImage: COACH_TEST,
      toggleActiveLabel: 'Pro Edit',
      toggleInactiveLabel: 'Original',
      contentPositionTop: '14%',
      slideTag: 'v2_darkroom_edit'
    };
  }

  const isLimitReached =
    paywallSource === 'ai_credit_limit' ||
    paywallSource === 'capture_limit_camera' ||
    paywallSource === 'capture_limit_gallery' ||
    paywallSource === 'locked_direction';

  return {
    contextKey: 'coach',
    tag: isLimitReached ? 'UNLIMITED AI COACH' : 'SHOTCOACH PRO',
    headline: isLimitReached
      ? 'Keep shooting\nwithout limits.'
      : 'Every shot,\neffortlessly framed.',
    subline: `Unlimited AI Coach, 500+ pose guides & ${PHOTO_RECIPES.length} film stocks.`,
    afterImage: COACH_RESULT,
    beforeImage: COACH_TEST,
    toggleActiveLabel: 'After',
    toggleInactiveLabel: 'Before',
    contentPositionTop: '14%',
    slideTag: isLimitReached ? 'v2_coach_limit' : 'v2_coach_default'
  };
}
