import {
  setTrackingUserId as firebaseSetUserId,
  trackCommerceEvent,
  trackEvent as firebaseTrackEvent,
  trackScreenView as firebaseTrackScreenView
} from './firebaseTracking';
import { FunnelStepName, getFunnelStepIndex } from './trackingFunnel';
import {
  checkoutCommerceParams,
  purchaseCommerceParams,
  selectItemCommerceParams
} from './trackingCommerce';
import { PurchaseProduct } from '../purchase/PurchaseService';
import { TrackingFlowType } from './trackingTypes';

export type { TrackingFlowType };

type TrackingParams = Record<string, unknown>;

let activeFlowId: string | null = null;
let activeFlowType: TrackingFlowType | null = null;

function createFlowId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function sanitizeValue(value: unknown): string | number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return String(value).slice(0, 100);
}

function sanitizeParams(params?: TrackingParams): Record<string, string | number> | undefined {
  if (!params) return undefined;

  const sanitized: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) continue;
    const nextValue = sanitizeValue(value);
    if (nextValue !== undefined) {
      sanitized[key.slice(0, 40)] = nextValue;
    }
  }
  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

function withActiveFlow(params?: TrackingParams): TrackingParams {
  if (!activeFlowId) return params ?? {};
  return {
    flow_id: activeFlowId,
    ...(activeFlowType ? { flow_type: activeFlowType } : {}),
    ...params
  };
}

function track(eventName: string, params?: TrackingParams) {
  return firebaseTrackEvent(eventName, withActiveFlow(params));
}

function trackFunnelStep(stepName: FunnelStepName, params?: TrackingParams) {
  if (!activeFlowId || !activeFlowType) return;
  return track('funnel_step', {
    step_name: stepName,
    step_index: getFunnelStepIndex(activeFlowType, stepName),
    ...params
  });
}

function trackFlowStep(stepName: FunnelStepName, eventName: string, params?: TrackingParams) {
  void trackFunnelStep(stepName, params);
  return track(eventName, params);
}

function startFlow(flowType: TrackingFlowType, params?: TrackingParams) {
  activeFlowId = createFlowId();
  activeFlowType = flowType;
  void trackFunnelStep('entry', params);
  return track('flow_start', { flow_type: flowType, ...params });
}

function endFlow(reason: 'completed' | 'abandoned' | 'failed', params?: TrackingParams) {
  if (!activeFlowId) return;
  const payload = withActiveFlow({ end_reason: reason, ...params });
  void firebaseTrackEvent('flow_end', sanitizeParams(payload));
  activeFlowId = null;
  activeFlowType = null;
}

function clearActiveFlow() {
  activeFlowId = null;
  activeFlowType = null;
}

export const TrackingManager = {
  setUserId(userId: string | null) {
    return firebaseSetUserId(userId);
  },

  app: {
    open() {
      return track('app_open');
    }
  },

  screen: {
    view(screenName: string) {
      return firebaseTrackScreenView(screenName);
    }
  },

  onboarding: {
    started() {
      return track('onboarding_started');
    },
    pageViewed(pageIndex: number, pageCount: number) {
      return track('onboarding_page_view', { page_index: pageIndex, page_count: pageCount });
    },
    coachModeSwitched(coachMode: 'original' | 'pose' | 'full') {
      return track('onboarding_coach_mode_switched', { coach_mode: coachMode });
    },
    poseSwitched(poseId: string) {
      return track('onboarding_pose_switched', { pose_id: poseId });
    },
    outlinesToggled(enabled: boolean) {
      return track('onboarding_outlines_toggled', { enabled });
    },
    filmPreviewed(filmId: string) {
      return track('onboarding_film_previewed', { film_id: filmId });
    },
    skipped(stepIndex: number) {
      return track('onboarding_skipped', { step_index: stepIndex });
    },
    completed() {
      return track('onboarding_completed');
    }
  },

  home: {
    action(action: 'coach_hero' | 'quick_edit' | 'recipe_card' | 'recipe_see_all' | 'pose_card' | 'pose_see_all' | 'menu' | 'history', params?: TrackingParams) {
      return track('home_action', { action, ...params });
    }
  },

  pose: {
    collectionOpened(source: string) {
      return track('pose_collection_opened', { source });
    },
    detailOpened(poseId: string, source: string) {
      return trackFlowStep('pose_detail', 'pose_detail_opened', { pose_id: poseId, source });
    },
    cameraOpened(poseId: string, source?: string) {
      startFlow('pose', { pose_id: poseId, ...(source ? { source } : {}) });
      void trackFunnelStep('pose_detail', { pose_id: poseId, ...(source ? { source } : {}) });
      return trackFlowStep('camera', 'pose_camera_opened', { pose_id: poseId });
    },
    captured(poseId: string) {
      return trackFlowStep('photo', 'pose_captured', { pose_id: poseId });
    },
    previewUsed(poseId: string) {
      return trackFlowStep('outcome', 'pose_preview_used', { pose_id: poseId });
    }
  },

  recipe: {
    detailOpened(recipeId: string, source: string) {
      return trackFlowStep('recipe_detail', 'recipe_detail_opened', { recipe_id: recipeId, source });
    }
  },

  settings: {
    opened() {
      return track('settings_opened');
    },
    action(
      action:
        | 'store'
        | 'manage_subscription'
        | 'review'
        | 'contact'
        | 'share'
        | 'privacy_policy'
        | 'terms_of_use'
        | 'app_icon'
    ) {
      return track('settings_action', { action });
    },
    appIconChanged(iconId: string) {
      return track('settings_app_icon_changed', { icon_id: iconId });
    }
  },

  history: {
    opened() {
      return track('history_opened');
    },
    itemOpened(flowType: TrackingFlowType) {
      return track('history_item_opened', { item_flow_type: flowType });
    }
  },

  paywall: {
    opened(source: string, paywallType: string) {
      void trackFunnelStep('paywall', { source, paywall_type: paywallType });
      return track('paywall_opened', { source, paywall_type: paywallType });
    },
    impression() {
      return track('paywall_impression');
    },
    heroSlideViewed(slideIndex: number, slideTag: string) {
      return track('paywall_hero_slide_viewed', {
        slide_index: slideIndex,
        slide_tag: slideTag
      });
    },
    productsLoaded(productCount: number, productIds: string) {
      return track('paywall_products_loaded', { product_count: productCount, product_ids: productIds });
    },
    productsLoadFailed(errorMessage: string) {
      return track('paywall_products_load_failed', { error_message: errorMessage });
    },
    itemSelected(product: PurchaseProduct, source: string) {
      void trackCommerceEvent('select_item', withActiveFlow(selectItemCommerceParams(product, source)));
      return track('paywall_plan_selected', {
        item_id: product.id,
        source,
        price_label: product.displayPrice
      });
    },
    purchaseStarted(product: PurchaseProduct, source: string) {
      void trackCommerceEvent('begin_checkout', withActiveFlow(checkoutCommerceParams(product, source)));
      return track('paywall_checkout_started', {
        item_id: product.id,
        source,
        price_label: product.displayPrice
      });
    },
    purchaseCompleted(product: PurchaseProduct, params: TrackingParams) {
      const commerceParams = withActiveFlow(
        purchaseCommerceParams(product, sanitizeParams(params) ?? {})
      );
      void trackCommerceEvent('purchase', commerceParams);
      void trackFunnelStep('paywall', { conversion: 'purchase', item_id: product.id });
      return track('paywall_purchase_completed', sanitizeParams(commerceParams));
    },
    purchaseResolved(productId: string, status: string) {
      return track('paywall_purchase_result', { product_id: productId, status });
    },
    purchaseFailed(productId: string, errorMessage: string) {
      return track('paywall_purchase_failed', { product_id: productId, error_message: errorMessage });
    },
    restoreStarted() {
      return track('paywall_restore_started');
    },
    restoreCompleted(entitlementCount: number, activeProductIds: string) {
      return track('paywall_restore_completed', {
        entitlement_count: entitlementCount,
        active_product_ids: activeProductIds
      });
    },
    restoreFailed(errorMessage: string) {
      return track('paywall_restore_failed', { error_message: errorMessage });
    },
    dismissed(source?: string) {
      return track('paywall_dismissed', source ? { source } : undefined);
    }
  },

  ads: {
    idfaStatus(status: string) {
      return track('idfa_permission_status', { status });
    },
    idfaRequested(status: string) {
      return track('idfa_permission_requested', { status });
    },
    interstitialShown(placement: string, params?: TrackingParams) {
      return track('ads_interstitial_shown', { placement, ...params });
    },
    interstitialSkipped(placement: string, reason: string, params?: TrackingParams) {
      return track('ads_interstitial_skipped', { placement, skip_reason: reason, ...params });
    }
  },

  consent: {
    aiProcessingShown(flowType: TrackingFlowType) {
      return track('ai_consent_shown', { flow_type: flowType });
    },
    aiProcessingAccepted(flowType: TrackingFlowType) {
      return track('ai_consent_accepted', { flow_type: flowType });
    },
    aiProcessingDeclined(flowType: TrackingFlowType) {
      return track('ai_consent_declined', { flow_type: flowType });
    }
  },

  flow: {
    start: startFlow,
    end: endFlow,
    clear: clearActiveFlow,
    abandon() {
      return endFlow('abandoned');
    },
    fail(reason: string, params?: TrackingParams) {
      return endFlow('failed', { failure_reason: reason, ...params });
    },
    cameraOpened(params: TrackingParams) {
      return trackFlowStep('camera', 'camera_opened', params);
    },
    photoSelected(source: 'camera' | 'gallery', params?: TrackingParams) {
      return trackFlowStep('photo', 'photo_selected', { photo_source: source, ...params });
    },
    photoRejected(reason: 'too_small' | 'permission_denied' | 'capture_failed') {
      return track('photo_rejected', { reason });
    },
    previewOpened(toolId: string) {
      return trackFlowStep('preview', 'preview_opened', { tool_id: toolId });
    },
    recipeListOpened(source: string) {
      return track('recipe_list_opened', { source });
    },
    recipeSelected(recipeId: string, source: string) {
      return track('recipe_selected', { recipe_id: recipeId, source });
    },
    analysisStarted(params?: TrackingParams) {
      return trackFlowStep('analysis', 'analysis_started', params);
    },
    analysisCompleted(suggestionCount: number) {
      return trackFlowStep('analysis', 'analysis_completed', { suggestion_count: suggestionCount });
    },
    analysisFailed(errorMessage: string) {
      void trackFlowStep('analysis', 'analysis_failed', { error_message: errorMessage });
      return endFlow('failed', { failure_reason: errorMessage, step: 'analysis' });
    },
    analysisResultViewed(suggestionCount: number) {
      return trackFlowStep('result', 'analysis_result_viewed', { suggestion_count: suggestionCount });
    },
    suggestionSelected(index: number, total: number) {
      return trackFlowStep('result', 'suggestion_selected', { suggestion_index: index, suggestion_total: total });
    },
    generationStarted(params?: TrackingParams) {
      return trackFlowStep('generation', 'generation_started', params);
    },
    generationCompleted(params?: TrackingParams) {
      void trackFlowStep('generation', 'generation_completed', params);
      return endFlow('completed', { step: 'generation', ...params });
    },
    generationFailed(errorMessage: string, params?: TrackingParams) {
      void trackFlowStep('generation', 'generation_failed', { error_message: errorMessage, ...params });
      return endFlow('failed', { failure_reason: errorMessage, step: 'generation', ...params });
    },
    resultSaved(flowType: TrackingFlowType) {
      return trackFlowStep('outcome', 'result_saved', { result_flow_type: flowType });
    },
    resultShared(flowType: TrackingFlowType) {
      return trackFlowStep('outcome', 'result_shared', { result_flow_type: flowType });
    },
    resultRetake(flowType: TrackingFlowType) {
      return track('result_retake', { result_flow_type: flowType });
    }
  }
};
