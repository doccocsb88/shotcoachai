import { type ConsentSettings } from '@react-native-firebase/analytics';
import { Platform } from 'react-native';

import {
  setTrackingConsent as firebaseSetConsent,
  setTrackingUserId as firebaseSetUserId,
  setTrackingUserProperties as firebaseSetUserProperties,
  trackCommerceEvent,
  trackEvent as firebaseTrackEvent,
  trackScreenView as firebaseTrackScreenView
} from './firebaseTracking';
import {
  BillingStage,
  parseBillingError,
  PurchaseProduct,
  PurchaseProductId,
  PurchaseResult,
  PurchaseTransaction
} from '../purchase/PurchaseService';
import {
  beginCheckoutParams,
  consumePendingPurchaseProduct,
  fallbackProductFromTransaction,
  hasTrackedOrder,
  isTrialProduct,
  markOrderTracked,
  markPendingPurchaseProduct,
  paidPurchaseParams,
  productPlanVariant,
  selectItemParams,
  startTrialParams,
  storeAffiliation,
  viewItemListParams
} from './trackingCommerce';
import { EMIT_STANDARD_GA4_PURCHASE_EVENT, normalizeErrorCode } from './trackingConfig';
import {
  FlowEntrySource,
  GateType,
  PaywallDismissMethod,
  PaywallSource,
  RatingTrigger,
  TrackingFlowType,
  TrackingScreenName,
  UserPropertyMap
} from './trackingTypes';

export type {
  FlowEntrySource,
  GateType,
  PaywallDismissMethod,
  PaywallSource,
  RatingTrigger,
  TrackingFlowType,
  TrackingScreenName,
  UserPropertyMap
};

type TrackingParams = Record<string, unknown>;

type FeatureFlowContext = {
  flowType: TrackingFlowType;
  entrySource: FlowEntrySource;
  itemId?: string;
};

type PaywallSessionContext = {
  source: PaywallSource;
  paywallType: string;
  paywallDesign?: 'v1' | 'v2';
  triggerItemId?: string;
  openedAtMs: number;
  productsLoaded: boolean;
  converted: boolean;
  dismissed: boolean;
};

let featureContext: FeatureFlowContext | null = null;
let paywallSession: PaywallSessionContext | null = null;

function withFeatureContext(
  params?: TrackingParams,
  fallbackFlowType?: TrackingFlowType
): TrackingParams {
  const flowType = params?.flow_type ?? featureContext?.flowType ?? fallbackFlowType;
  const entrySource = params?.entry_source ?? featureContext?.entrySource;
  const itemId = params?.item_id ?? featureContext?.itemId;
  return {
    ...(flowType ? { flow_type: flowType } : {}),
    ...(entrySource ? { entry_source: entrySource } : {}),
    ...(itemId ? { item_id: itemId } : {}),
    ...params
  };
}

function activePaywallSource(explicitSource?: PaywallSource): PaywallSource {
  return explicitSource ?? paywallSession?.source ?? 'unknown';
}

export const TrackingManager = {
  identity: {
    setUserId(userId: string | null) {
      return firebaseSetUserId(userId);
    },
    setUserProperties(properties: UserPropertyMap) {
      return firebaseSetUserProperties(properties);
    },
    setConsent(settings: ConsentSettings) {
      return firebaseSetConsent(settings);
    }
  },

  session: {
    ready(params: {
      onboardingDone: boolean;
      isPremium: boolean;
      billingReady: boolean;
      freeCapturesUsed: number;
    }) {
      return firebaseTrackEvent('app_session_ready', {
        onboarding_done: params.onboardingDone,
        is_premium: params.isPremium,
        billing_ready: params.billingReady,
        free_captures_used: params.freeCapturesUsed,
        store: storeAffiliation()
      });
    }
  },

  screen: {
    view(screenName: TrackingScreenName) {
      return firebaseTrackScreenView(screenName);
    }
  },

  onboarding: {
    start(stepCount: number) {
      return firebaseTrackEvent('onboarding_start', { step_count: stepCount });
    },
    stepView(stepIndex: number, stepName: 'ai_coach' | 'pose_guide' | 'film_stocks') {
      return firebaseTrackEvent('onboarding_step_view', {
        step_index: stepIndex,
        step_name: stepName
      });
    },
    interact(
      stepIndex: number,
      action: 'coach_mode' | 'pose_switch' | 'outline_toggle' | 'film_preview',
      value: string
    ) {
      return firebaseTrackEvent('onboarding_interact', {
        step_index: stepIndex,
        action,
        value
      });
    },
    complete(stepsViewedCount: number, durationSec: number) {
      void firebaseSetUserProperties({ onboarding_status: 'completed' });
      return firebaseTrackEvent('onboarding_complete', {
        steps_viewed_count: stepsViewedCount,
        duration_sec: Math.max(0, Math.round(durationSec))
      });
    },
    skip(stepIndex: number, durationSec: number) {
      void firebaseSetUserProperties({ onboarding_status: 'skipped' });
      return firebaseTrackEvent('onboarding_skip', {
        step_index: stepIndex,
        duration_sec: Math.max(0, Math.round(durationSec))
      });
    }
  },

  home: {
    click(
      target:
        | 'coach_hero'
        | 'coach_import'
        | 'darkroom_tool'
        | 'recipe_card'
        | 'recipe_see_all'
        | 'pose_card'
        | 'pose_see_all'
        | 'pose_filter'
        | 'pro_pill'
        | 'menu'
        | 'dock_shutter'
        | 'dock_tab',
      params?: TrackingParams
    ) {
      return firebaseTrackEvent('home_click', { target, ...params });
    }
  },

  studio: {
    startFlow(flowType: TrackingFlowType, entrySource: FlowEntrySource, itemId?: string) {
      featureContext = { flowType, entrySource, itemId };
      return firebaseTrackEvent('studio_flow_start', {
        flow_type: flowType,
        entry_source: entrySource,
        ...(itemId ? { item_id: itemId } : {})
      });
    },

    clearFlow() {
      featureContext = null;
    },

    photoAcquired(
      photoSource: 'camera' | 'gallery',
      extras?: {
        flowType?: TrackingFlowType;
        itemId?: string;
        facing?: string;
        hasReference?: boolean;
      }
    ) {
      return firebaseTrackEvent(
        'studio_photo_acquired',
        withFeatureContext(
          {
            photo_source: photoSource,
            ...(extras?.facing ? { facing: extras.facing } : {}),
            ...(typeof extras?.hasReference === 'boolean'
              ? { has_reference: extras.hasReference }
              : {}),
            ...(extras?.itemId ? { item_id: extras.itemId } : {})
          },
          extras?.flowType
        )
      );
    },

    photoRejected(
      reason: 'too_small' | 'permission_denied' | 'capture_failed' | 'picker_cancelled',
      flowType?: TrackingFlowType
    ) {
      return firebaseTrackEvent(
        'studio_photo_rejected',
        withFeatureContext({ reason }, flowType)
      );
    },

    previewView(flowType: TrackingFlowType, toolId: string) {
      return firebaseTrackEvent(
        'studio_preview_view',
        withFeatureContext({ tool_id: toolId }, flowType)
      );
    },

    toolSelect(
      toolId: string,
      mode: 'switch_mode' | 'tool_pill' | 'preset_chip',
      extras?: { preset?: string }
    ) {
      if (featureContext && toolId !== 'ai_coach') {
        featureContext = {
          ...featureContext,
          flowType: 'darkroom_tool',
          itemId: toolId
        };
      } else if (featureContext && toolId === 'ai_coach') {
        featureContext = {
          ...featureContext,
          flowType: 'ai_coach_critique',
          itemId: undefined
        };
      }
      return firebaseTrackEvent(
        'studio_tool_select',
        withFeatureContext({
          tool_id: toolId,
          mode,
          ...(extras?.preset ? { preset: extras.preset } : {})
        })
      );
    },

    consentPrompt(flowType: TrackingFlowType) {
      return firebaseTrackEvent(
        'ai_consent_prompt',
        withFeatureContext(undefined, flowType)
      );
    },

    consentDecision(flowType: TrackingFlowType, decision: 'accepted' | 'declined') {
      return firebaseTrackEvent(
        'ai_consent_decision',
        withFeatureContext({ decision }, flowType)
      );
    },

    analysisStart(isRetry = false) {
      return firebaseTrackEvent(
        'ai_analysis_start',
        withFeatureContext({ is_retry: isRetry }, 'ai_coach_critique')
      );
    },

    analysisSuccess(suggestionCount: number, durationMs: number) {
      return firebaseTrackEvent(
        'ai_analysis_success',
        withFeatureContext(
          {
            suggestion_count: suggestionCount,
            duration_ms: Math.max(0, Math.round(durationMs))
          },
          'ai_coach_critique'
        )
      );
    },

    analysisFail(error: unknown, durationMs: number) {
      return firebaseTrackEvent(
        'ai_analysis_fail',
        withFeatureContext(
          {
            error_code: normalizeErrorCode(error),
            duration_ms: Math.max(0, Math.round(durationMs))
          },
          'ai_coach_critique'
        )
      );
    },

    reportView(suggestionCount: number, overallScore: number, fromHistory: boolean) {
      return firebaseTrackEvent(
        'coach_report_view',
        withFeatureContext(
          {
            suggestion_count: suggestionCount,
            overall_score: overallScore,
            from_history: fromHistory
          },
          'ai_coach_critique'
        )
      );
    },

    directionSelect(suggestionIndex: number, suggestionTotal: number, isLocked: boolean) {
      return firebaseTrackEvent(
        'coach_direction_select',
        withFeatureContext(
          {
            suggestion_index: suggestionIndex,
            suggestion_total: suggestionTotal,
            is_locked: isLocked
          },
          'ai_coach_critique'
        )
      );
    },

    genStart(flowType: TrackingFlowType, itemId: string, isRetry = false) {
      return firebaseTrackEvent(
        'ai_gen_start',
        withFeatureContext({ item_id: itemId, is_retry: isRetry }, flowType)
      );
    },

    genSuccess(flowType: TrackingFlowType, itemId: string, durationMs: number, isRetry = false) {
      return firebaseTrackEvent(
        'ai_gen_success',
        withFeatureContext(
          {
            item_id: itemId,
            duration_ms: Math.max(0, Math.round(durationMs)),
            is_retry: isRetry
          },
          flowType
        )
      );
    },

    genFail(
      flowType: TrackingFlowType,
      itemId: string,
      error: unknown,
      durationMs: number,
      isRetry = false
    ) {
      return firebaseTrackEvent(
        'ai_gen_fail',
        withFeatureContext(
          {
            item_id: itemId,
            error_code: normalizeErrorCode(error),
            duration_ms: Math.max(0, Math.round(durationMs)),
            is_retry: isRetry
          },
          flowType
        )
      );
    },

    coachReshootCapture() {
      return firebaseTrackEvent(
        'coach_reshoot_capture',
        withFeatureContext({ used_reference: 1 }, 'ai_coach_live')
      );
    },

    resultView(flowType: TrackingFlowType, itemId?: string, fromHistory = false) {
      return firebaseTrackEvent(
        'studio_result_view',
        withFeatureContext(
          {
            ...(itemId ? { item_id: itemId } : {}),
            from_history: fromHistory
          },
          flowType
        )
      );
    },

    resultAction(
      action: 'save' | 'share' | 'retake' | 'view_specs',
      flowType: TrackingFlowType,
      itemId?: string,
      fromHistory = false
    ) {
      return firebaseTrackEvent(
        'studio_result_action',
        withFeatureContext(
          {
            action,
            ...(itemId ? { item_id: itemId } : {}),
            from_history: fromHistory
          },
          flowType
        )
      );
    },

    cameraAction(
      action:
        | 'flash_toggle'
        | 'camera_flip'
        | 'zoom_select'
        | 'mode_switch'
        | 'mirror_toggle'
        | 'outline_toggle'
        | 'angle_coach_toggle'
        | 'pose_switch'
        | 'cancel_coach'
        | 'coach_ref_delete'
        | 'coach_ref_ghost_toggle'
        | 'smart_composition_toggle'
        | 'smart_guide_accepted',
      value?: string
    ) {
      return firebaseTrackEvent(
        'camera_action',
        withFeatureContext({
          action,
          ...(value !== undefined ? { value } : {})
        })
      );
    },

    recipeListView(source: string) {
      return firebaseTrackEvent('recipe_list_view', { source });
    },

    recipeFilter(category: string) {
      return firebaseTrackEvent('recipe_filter_apply', { category });
    },

    recipeDetailView(recipeId: string, source: string) {
      return firebaseTrackEvent('recipe_detail_view', {
        item_id: recipeId,
        recipe_id: recipeId,
        source
      });
    },

    poseCollectionView(source: string, collectionId?: string) {
      return firebaseTrackEvent('pose_collection_view', {
        source,
        ...(collectionId ? { item_id: collectionId } : {})
      });
    },

    poseFilter(filterType: 'kind' | 'location' | 'quick_filter' | 'outlines', value: string) {
      return firebaseTrackEvent('pose_filter_apply', {
        filter_type: filterType,
        value
      });
    },

    poseSearch(resultCount: number) {
      return firebaseTrackEvent('pose_search', { result_count: resultCount });
    },

    poseReferenceOpen(source: string) {
      return firebaseTrackEvent('pose_reference_open', { source });
    },

    poseReferenceMatchSuccess(matchCount: number, durationMs: number, subjectCount: number) {
      return firebaseTrackEvent(
        'pose_reference_match_success',
        withFeatureContext(
          {
            match_count: matchCount,
            duration_ms: Math.max(0, Math.round(durationMs)),
            subject_count: subjectCount
          },
          'pose_reference'
        )
      );
    },

    poseReferenceMatchFail(error: unknown, durationMs: number) {
      return firebaseTrackEvent(
        'pose_reference_match_fail',
        withFeatureContext(
          {
            error_code: normalizeErrorCode(error),
            duration_ms: Math.max(0, Math.round(durationMs))
          },
          'pose_reference'
        )
      );
    },

    poseReferenceConfirm(selectedPoseId: string, poseCount: number) {
      return firebaseTrackEvent(
        'pose_reference_confirm',
        withFeatureContext(
          {
            item_id: selectedPoseId,
            pose_count: poseCount
          },
          'pose_reference'
        )
      );
    }
  },

  gate: {
    hit(
      gateType: GateType,
      screenName: TrackingScreenName,
      itemId?: string,
      freeCapturesUsed?: number
    ) {
      return firebaseTrackEvent('paywall_gate_hit', {
        gate_type: gateType,
        screen_name: screenName,
        ...(itemId ? { item_id: itemId } : {}),
        ...(typeof freeCapturesUsed === 'number' ? { free_captures_used: freeCapturesUsed } : {})
      });
    },

    action(gateType: GateType, action: 'upgrade' | 'dismiss') {
      return firebaseTrackEvent('paywall_gate_action', {
        gate_type: gateType,
        action
      });
    }
  },

  paywall: {
    view(
      source: PaywallSource,
      paywallType: string,
      triggerItemId?: string,
      paywallName?: string,
      paywallDesign?: 'v1' | 'v2'
    ) {
      paywallSession = {
        source,
        paywallType,
        paywallDesign,
        triggerItemId,
        openedAtMs: Date.now(),
        productsLoaded: false,
        converted: false,
        dismissed: false
      };

      return firebaseTrackEvent('paywall_view', {
        paywall_source: source,
        paywall_type: paywallType,
        ...(paywallDesign ? { paywall_design: paywallDesign } : {}),
        ...(triggerItemId ? { trigger_item_id: triggerItemId } : {}),
        ...(paywallName ? { paywall_name: paywallName } : {}),
        store: storeAffiliation()
      });
    },

    productsLoaded(products: PurchaseProduct[], loadMs: number) {
      if (paywallSession) {
        paywallSession.productsLoaded = products.length > 0;
      }
      const source = activePaywallSource();
      const hasTrialOffer = products.some(product => isTrialProduct(product));

      if (products.length > 0) {
        void trackCommerceEvent('view_item_list', viewItemListParams(products, source));
      }

      return firebaseTrackEvent('billing_products_loaded', {
        paywall_source: source,
        store: storeAffiliation(),
        product_count: products.length,
        has_trial_offer: hasTrialOffer,
        load_ms: Math.max(0, Math.round(loadMs))
      });
    },

    productsFailed(error: unknown, loadMs: number) {
      const parsed = parseBillingError(error);
      return firebaseTrackEvent('billing_products_failed', {
        paywall_source: activePaywallSource(),
        store: storeAffiliation(),
        billing_stage: parsed.billingStage,
        billing_code: parsed.billingCode,
        load_ms: Math.max(0, Math.round(loadMs))
      });
    },

    planSelected(product: PurchaseProduct) {
      return trackCommerceEvent(
        'select_item',
        selectItemParams(product, activePaywallSource())
      );
    },

    heroSlideInteract(slideIndex: number, slideTag: string) {
      return firebaseTrackEvent('paywall_hero_slide_interact', {
        paywall_source: activePaywallSource(),
        slide_index: slideIndex,
        slide_tag: slideTag
      });
    },

    checkoutStart(product: PurchaseProduct) {
      return trackCommerceEvent(
        'begin_checkout',
        beginCheckoutParams(product, activePaywallSource())
      );
    },

    purchaseCancelled(product: PurchaseProduct, billingCode = 'USER_CANCELED') {
      return firebaseTrackEvent('billing_purchase_cancelled', {
        product_id: product.id,
        plan_variant: productPlanVariant(product.id),
        paywall_source: activePaywallSource(),
        billing_code: billingCode,
        store: product.store ?? storeAffiliation()
      });
    },

    async purchasePending(product: PurchaseProduct, transactionId?: string) {
      await markPendingPurchaseProduct(product.id);
      return firebaseTrackEvent('billing_purchase_pending', {
        product_id: product.id,
        plan_variant: productPlanVariant(product.id),
        paywall_source: activePaywallSource(),
        store: product.store ?? storeAffiliation(),
        ...(transactionId ? { transaction_id: transactionId } : {})
      });
    },

    purchaseFailed(
      productId: PurchaseProductId,
      errorOrCode: unknown,
      explicitStage?: BillingStage
    ) {
      const parsed =
        typeof errorOrCode === 'string'
          ? { billingStage: explicitStage ?? ('purchase' as const), billingCode: errorOrCode }
          : parseBillingError(errorOrCode);

      return firebaseTrackEvent('billing_purchase_failed', {
        product_id: productId,
        plan_variant: productPlanVariant(productId),
        paywall_source: activePaywallSource(),
        store: storeAffiliation(),
        billing_stage: explicitStage ?? parsed.billingStage,
        billing_code: parsed.billingCode
      });
    },

    ackFailed(productId: PurchaseProductId, orderId: string | undefined, billingCode: string) {
      return firebaseTrackEvent('billing_ack_failed', {
        product_id: productId,
        plan_variant: productPlanVariant(productId),
        store: storeAffiliation(),
        billing_code: billingCode,
        ...(orderId ? { transaction_id: orderId } : {})
      });
    },

    async purchaseCompleted(
      product: PurchaseProduct,
      result: PurchaseResult,
      options?: { isDeferred?: boolean }
    ) {
      const transaction = result.transaction;
      const orderId = transaction?.id;
      const isDeferred = Boolean(options?.isDeferred);

      if (orderId && (await hasTrackedOrder(orderId))) {
        return;
      }
      await markOrderTracked(orderId);
      await consumePendingPurchaseProduct(product.id);

      if (!isDeferred && paywallSession) {
        paywallSession.converted = true;
      }

      if (result.acknowledged === false && result.ackBillingCode) {
        void this.ackFailed(product.id, orderId, result.ackBillingCode);
      }

      const source = isDeferred ? 'deferred' : activePaywallSource();

      if (isTrialProduct(product)) {
        await trackCommerceEvent(
          'start_trial',
          startTrialParams(product, transaction, source, isDeferred)
        );
        return;
      }

      const payload = paidPurchaseParams(product, transaction, source, isDeferred);
      await trackCommerceEvent('billing_purchase_success', payload);
      if (EMIT_STANDARD_GA4_PURCHASE_EVENT) {
        await trackCommerceEvent('purchase', payload);
      }
    },

    async deferredPurchaseCompleted(
      transaction: PurchaseTransaction,
      product?: PurchaseProduct,
      result?: PurchaseResult
    ) {
      const resolvedProduct = product ?? fallbackProductFromTransaction(transaction, result);
      await this.purchaseCompleted(
        resolvedProduct,
        result ?? {
          status: 'purchased',
          billingCode: 'OK',
          acknowledged: transaction.acknowledged,
          transaction
        },
        { isDeferred: true }
      );
    },

    restoreStart() {
      return firebaseTrackEvent('billing_restore_start', {
        paywall_source: activePaywallSource(),
        store: storeAffiliation()
      });
    },

    restoreResult(
      status: 'restored' | 'empty' | 'failed',
      extras?: {
        entitlementCount?: number;
        activePlanId?: string;
        error?: unknown;
      }
    ) {
      if (status === 'restored' && paywallSession) {
        paywallSession.converted = true;
      }
      const parsedError = extras?.error ? parseBillingError(extras.error) : null;
      return firebaseTrackEvent('billing_restore_result', {
        paywall_source: activePaywallSource(),
        store: storeAffiliation(),
        status,
        ...(typeof extras?.entitlementCount === 'number'
          ? { entitlement_count: extras.entitlementCount }
          : {}),
        ...(extras?.activePlanId ? { active_plan_id: extras.activePlanId } : {}),
        ...(parsedError ? { billing_code: parsedError.billingCode } : {})
      });
    },

    dismiss(method: PaywallDismissMethod) {
      const session = paywallSession;
      if (!session || session.converted || session.dismissed) {
        paywallSession = null;
        return;
      }
      session.dismissed = true;
      const timeOnPaywallSec = Math.max(0, Math.round((Date.now() - session.openedAtMs) / 1000));
      paywallSession = null;

      return firebaseTrackEvent('paywall_dismiss', {
        paywall_source: session.source,
        paywall_type: session.paywallType,
        ...(session.paywallDesign ? { paywall_design: session.paywallDesign } : {}),
        dismiss_method: method,
        time_on_paywall_sec: timeOnPaywallSec,
        products_loaded: session.productsLoaded
      });
    }
  },

  ads: {
    attStatus(status: string) {
      return firebaseTrackEvent('att_permission_status', { status });
    },
    attRequested(status: string) {
      return firebaseTrackEvent('att_permission_requested', { status });
    },
    interstitialShown(placement: string, params?: TrackingParams) {
      return firebaseTrackEvent('ads_interstitial_shown', { placement, ...params });
    },
    interstitialSkipped(placement: string, reason: string, params?: TrackingParams) {
      return firebaseTrackEvent('ads_interstitial_skipped', {
        placement,
        skip_reason: reason,
        ...params
      });
    },
    interstitialClosed(placement: string, params?: TrackingParams) {
      return firebaseTrackEvent('ads_interstitial_closed', { placement, ...params });
    },
    interstitialLoadFailed(errorCode: string) {
      return firebaseTrackEvent('ads_interstitial_load_failed', { error_code: errorCode });
    },
    adImpression(params: {
      value: number;
      currency: string;
      adUnitId: string;
      placement?: string;
    }) {
      return firebaseTrackEvent('ad_impression', {
        ad_platform: 'AdMob',
        ad_source: 'Google AdMob',
        ad_format: 'interstitial',
        ad_unit_name: params.adUnitId,
        currency: params.currency,
        value: params.value,
        ...(params.placement ? { placement: params.placement } : {})
      });
    }
  },

  history: {
    open() {
      return firebaseTrackEvent('history_open');
    },
    tabSwitch(tab: string) {
      return firebaseTrackEvent('history_tab_switch', { tab });
    },
    itemOpen(flowType: TrackingFlowType, itemId?: string) {
      return firebaseTrackEvent('history_item_open', {
        flow_type: flowType,
        ...(itemId ? { item_id: itemId } : {})
      });
    },
    itemsDeleted(count: number) {
      return firebaseTrackEvent('history_items_deleted', { count });
    }
  },

  settings: {
    open() {
      return firebaseTrackEvent('settings_open');
    },
    action(
      action:
        | 'store'
        | 'manage_subscription'
        | 'review'
        | 'contact'
        | 'share'
        | 'privacy_options'
        | 'privacy_policy'
        | 'terms_of_use'
        | 'app_icon'
    ) {
      return firebaseTrackEvent('settings_action', { action });
    },
    themeChanged(paletteId: string) {
      return firebaseTrackEvent('settings_theme_changed', { palette_id: paletteId });
    },
    prefToggled(prefKey: string, enabled: boolean) {
      return firebaseTrackEvent('settings_pref_toggled', {
        pref_key: prefKey,
        enabled
      });
    },
    appIconChanged(iconId: string) {
      return firebaseTrackEvent('settings_app_icon_changed', { icon_id: iconId });
    }
  },

  rating: {
    promptSkipped(trigger: RatingTrigger, skipReason: string, params?: TrackingParams) {
      return firebaseTrackEvent('rating_prompt_skipped', {
        trigger,
        skip_reason: skipReason,
        ...params
      });
    },
    promptShown(
      trigger: RatingTrigger,
      variant: 'optical_delight_sheet',
      params?: TrackingParams
    ) {
      return firebaseTrackEvent('rating_prompt_shown', {
        trigger,
        variant,
        platform: Platform.OS,
        ...params
      });
    },
    promptAction(
      trigger: RatingTrigger,
      action: 'rate' | 'dismiss',
      params?: TrackingParams
    ) {
      return firebaseTrackEvent('rating_prompt_action', {
        trigger,
        action,
        platform: Platform.OS,
        ...params
      });
    },
    nativeRequested(
      trigger: RatingTrigger,
      usedFallbackUrl: boolean,
      params?: TrackingParams
    ) {
      return firebaseTrackEvent('rating_native_requested', {
        trigger,
        used_fallback_url: usedFallbackUrl,
        platform: Platform.OS,
        ...params
      });
    }
  }
};
