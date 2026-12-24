import { type ImageSourcePropType } from 'react-native';

import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { type TranslateFn } from '../../i18n';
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

export function getPaywallV2Features(t: TranslateFn): readonly string[] {
  return [
    t('paywall.v2.feat1'),
    t('paywall.v2.feat2'),
    t('paywall.v2.feat3', { count: PHOTO_RECIPES.length }),
    t('paywall.v2.feat4')
  ];
}

export function resolvePaywallV2Hero(
  paywallSource?: PaywallSource,
  t?: TranslateFn
): PaywallV2HeroSpec {
  const tr: TranslateFn = t ?? ((key, params) => {
    const { t: globalT } = require('../../i18n') as typeof import('../../i18n');
    return globalT(key, params);
  });

  if (paywallSource === 'locked_recipe' || paywallSource === 'film_capture_limit') {
    return {
      contextKey: 'film',
      tag: tr('paywall.v2.film.tag', { count: PHOTO_RECIPES.length }),
      headline: tr('paywall.v2.film.headline'),
      subline: tr('paywall.v2.film.subline'),
      afterImage: LANTERN_BLUEHOUR,
      beforeImage: LANTERN_ORIGINAL,
      toggleActiveLabel: tr('paywall.v2.film.on'),
      toggleInactiveLabel: tr('paywall.v2.film.off'),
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
      tag: tr('paywall.v2.pose.tag'),
      headline: tr('paywall.v2.pose.headline'),
      subline: tr('paywall.v2.pose.subline'),
      afterImage: GUIDE_BALI,
      outlineImage: GUIDE_BALI_LINE,
      toggleActiveLabel: tr('paywall.v2.pose.on'),
      toggleInactiveLabel: tr('paywall.v2.pose.off'),
      contentPositionTop: '10%',
      slideTag: 'v2_pose_bali'
    };
  }

  if (paywallSource === 'locked_tool') {
    return {
      contextKey: 'darkroom',
      tag: tr('paywall.v2.darkroom.tag'),
      headline: tr('paywall.v2.darkroom.headline'),
      subline: tr('paywall.v2.darkroom.subline'),
      afterImage: COACH_RESULT,
      beforeImage: COACH_TEST,
      toggleActiveLabel: tr('paywall.v2.darkroom.on'),
      toggleInactiveLabel: tr('paywall.v2.darkroom.off'),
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
    tag: isLimitReached ? tr('paywall.v2.coach.tagLimit') : tr('paywall.v2.coach.tagDefault'),
    headline: isLimitReached
      ? tr('paywall.v2.coach.headlineLimit')
      : tr('paywall.v2.coach.headlineDefault'),
    subline: tr('paywall.v2.coach.subline', { count: PHOTO_RECIPES.length }),
    afterImage: COACH_RESULT,
    beforeImage: COACH_TEST,
    toggleActiveLabel: tr('paywall.v2.coach.on'),
    toggleInactiveLabel: tr('paywall.v2.coach.off'),
    contentPositionTop: '14%',
    slideTag: isLimitReached ? 'v2_coach_limit' : 'v2_coach_default'
  };
}
