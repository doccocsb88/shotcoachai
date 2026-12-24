import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { Linking, Platform } from 'react-native';

import { t, type TranslationKey } from '../../i18n';
import { AdsManager } from '../ads/AdsManager';
import { RatingTrigger, TrackingManager } from '../tracking/TrackingManager';
import { UserManager } from '../user/UserManager';

export type DelightTrigger = 'result_save' | 'result_share' | 'pose_save' | 'pose_share';

export type DelightPromptInput = {
  trigger: DelightTrigger;
  photoUri?: string;
  caption?: string;
  flowType?: string;
  itemId?: string;
  isRetry?: boolean;
  hadGenerationError?: boolean;
  openedFromHistory?: boolean;
};

export type RatingPromptRequest = {
  trigger: RatingTrigger;
  photoUri?: string;
  actionBadge: string;
  actionBadgeKey?: TranslationKey;
  caption: string;
  flowType?: string;
  itemId?: string;
};

type PersistedRatingState = {
  aiDelightCount: number;
  poseDelightCount: number;
  proAiDelightCount: number;
  promptTimestamps: number[];
  lastDismissedAt: number;
  savesAtLastDismiss: number;
  lastNativeRequestAt: number;
  hasPromptedAsPro: boolean;
};

type Listener = (request: RatingPromptRequest | null) => void;

const APP_STORE_ID = '6773058480';
const ANDROID_PACKAGE = 'co.q7labs.shotcoachai';
const STORAGE_KEY = '@shotcoach/rating_state_v1';

const DAY_MS = 24 * 60 * 60 * 1000;
const ANNUAL_WINDOW_MS = 365 * DAY_MS;
const MAX_PROMPTS_PER_YEAR = 3;
const DISMISS_COOLDOWN_MS = 14 * DAY_MS;
const DISMISS_EXTRA_SAVES_REQUIRED = 2;
const NATIVE_REQUEST_COOLDOWN_MS = 120 * DAY_MS;
const MIN_SESSION_UPTIME_MS = 45 * 1000;
const POST_PAYWALL_GRACE_MS = 60 * 1000;
const POST_AD_GRACE_MS = 90 * 1000;
const SHOW_DELAY_MS = 900;

function createDefaultState(): PersistedRatingState {
  return {
    aiDelightCount: 0,
    poseDelightCount: 0,
    proAiDelightCount: 0,
    promptTimestamps: [],
    lastDismissedAt: 0,
    savesAtLastDismiss: 0,
    lastNativeRequestAt: 0,
    hasPromptedAsPro: false
  };
}

function parsePersistedState(raw: string | null): PersistedRatingState {
  if (!raw) return createDefaultState();
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedRatingState>;
    const defaults = createDefaultState();
    return {
      aiDelightCount:
        typeof parsed.aiDelightCount === 'number' && Number.isFinite(parsed.aiDelightCount)
          ? parsed.aiDelightCount
          : defaults.aiDelightCount,
      poseDelightCount:
        typeof parsed.poseDelightCount === 'number' && Number.isFinite(parsed.poseDelightCount)
          ? parsed.poseDelightCount
          : defaults.poseDelightCount,
      proAiDelightCount:
        typeof parsed.proAiDelightCount === 'number' && Number.isFinite(parsed.proAiDelightCount)
          ? parsed.proAiDelightCount
          : defaults.proAiDelightCount,
      promptTimestamps: Array.isArray(parsed.promptTimestamps)
        ? parsed.promptTimestamps.filter(ts => typeof ts === 'number' && Number.isFinite(ts))
        : defaults.promptTimestamps,
      lastDismissedAt:
        typeof parsed.lastDismissedAt === 'number' && Number.isFinite(parsed.lastDismissedAt)
          ? parsed.lastDismissedAt
          : defaults.lastDismissedAt,
      savesAtLastDismiss:
        typeof parsed.savesAtLastDismiss === 'number' && Number.isFinite(parsed.savesAtLastDismiss)
          ? parsed.savesAtLastDismiss
          : defaults.savesAtLastDismiss,
      lastNativeRequestAt:
        typeof parsed.lastNativeRequestAt === 'number' &&
        Number.isFinite(parsed.lastNativeRequestAt)
          ? parsed.lastNativeRequestAt
          : defaults.lastNativeRequestAt,
      hasPromptedAsPro:
        typeof parsed.hasPromptedAsPro === 'boolean'
          ? parsed.hasPromptedAsPro
          : defaults.hasPromptedAsPro
    };
  } catch {
    return createDefaultState();
  }
}

function actionBadgeKeyForTrigger(trigger: DelightTrigger): TranslationKey {
  switch (trigger) {
    case 'result_save':
      return 'rating.badgeSaved';
    case 'result_share':
      return 'rating.badgeShared';
    case 'pose_save':
      return 'rating.badgePoseSaved';
    case 'pose_share':
      return 'rating.badgePoseShared';
  }
}

function actionBadgeForTrigger(trigger: DelightTrigger): string {
  return t(actionBadgeKeyForTrigger(trigger));
}

function buildTrackingParams(input: { flowType?: string; itemId?: string }): Record<string, unknown> {
  return {
    ...(input.flowType ? { flow_type: input.flowType } : {}),
    ...(input.itemId ? { item_id: input.itemId } : {})
  };
}

class RatingManagerImpl {
  private state: PersistedRatingState = createDefaultState();
  private hydrated = false;
  private hydratePromise: Promise<void> | null = null;
  private onboardingActive = false;
  private promptedThisSession = false;
  private activeRequest: RatingPromptRequest | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<Listener>();

  public async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    if (this.hydratePromise) {
      return this.hydratePromise;
    }

    this.hydratePromise = (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        this.state = parsePersistedState(raw);
      } catch {
        this.state = createDefaultState();
      } finally {
        this.hydrated = true;
        this.hydratePromise = null;
      }
    })();

    return this.hydratePromise;
  }

  private async persistState(): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Non-fatal persistence error; keep in-memory state consistent.
    }
  }

  public setOnboardingActive(active: boolean): void {
    this.onboardingActive = active;
  }

  public getActiveRequest(): RatingPromptRequest | null {
    return this.activeRequest;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.activeRequest);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setActiveRequest(request: RatingPromptRequest | null): void {
    this.activeRequest = request;
    for (const listener of this.listeners) {
      listener(request);
    }
  }

  private clearPendingTimer(): void {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  private async openStoreReviewUrl(): Promise<void> {
    const primaryUrl =
      Platform.OS === 'ios'
        ? `itms-apps://itunes.apple.com/app/id${APP_STORE_ID}?action=write-review`
        : `market://details?id=${ANDROID_PACKAGE}&showAllReviews=true`;
    const fallbackUrl =
      Platform.OS === 'ios'
        ? `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`
        : `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

    try {
      await Linking.openURL(primaryUrl);
    } catch {
      try {
        await Linking.openURL(fallbackUrl);
      } catch {
        // Ignore if neither store URL can be opened on simulator/emulator.
      }
    }
  }

  public async tryPromptAfterDelight(input: DelightPromptInput): Promise<boolean> {
    await this.ensureHydrated();

    const isAiDelight = input.trigger === 'result_save' || input.trigger === 'result_share';
    const isPremium = UserManager.getState().isPremium;

    if (!input.openedFromHistory && !input.hadGenerationError && !input.isRetry) {
      if (isAiDelight) {
        this.state.aiDelightCount += 1;
        if (isPremium) {
          this.state.proAiDelightCount += 1;
        }
      } else {
        this.state.poseDelightCount += 1;
      }
      await this.persistState();
    }

    const effectiveTrigger: RatingTrigger =
      isAiDelight &&
      isPremium &&
      this.state.proAiDelightCount === 1 &&
      !this.state.hasPromptedAsPro
        ? 'pro_first_save'
        : input.trigger;

    const trackingParams = buildTrackingParams(input);
    const skip = (reason: string): false => {
      void TrackingManager.rating.promptSkipped(effectiveTrigger, reason, trackingParams);
      return false;
    };

    if (input.openedFromHistory) {
      return skip('opened_from_history');
    }

    if (input.hadGenerationError || input.isRetry) {
      return skip('recent_error_or_retry');
    }

    if (this.onboardingActive) {
      return skip('onboarding_active');
    }

    if (this.activeRequest !== null || this.pendingTimer !== null) {
      return skip('already_showing');
    }

    if (this.promptedThisSession) {
      return skip('session_cap');
    }

    const now = Date.now();
    if (now - AdsManager.getSessionStartTime() < MIN_SESSION_UPTIME_MS) {
      return skip('session_uptime');
    }

    const lastPaywallDismiss = AdsManager.getLastPaywallDismissTime();
    if (lastPaywallDismiss > 0 && now - lastPaywallDismiss < POST_PAYWALL_GRACE_MS) {
      return skip('post_paywall_grace');
    }

    const lastAdShow = AdsManager.getLastAdShowTime();
    if (lastAdShow > 0 && now - lastAdShow < POST_AD_GRACE_MS) {
      return skip('post_ad_grace');
    }

    if (
      this.state.lastNativeRequestAt > 0 &&
      now - this.state.lastNativeRequestAt < NATIVE_REQUEST_COOLDOWN_MS
    ) {
      return skip('native_request_cooldown');
    }

    const prunedTimestamps = this.state.promptTimestamps.filter(
      ts => now - ts < ANNUAL_WINDOW_MS
    );
    if (prunedTimestamps.length >= MAX_PROMPTS_PER_YEAR) {
      return skip('annual_quota');
    }

    if (this.state.lastDismissedAt > 0) {
      if (now - this.state.lastDismissedAt < DISMISS_COOLDOWN_MS) {
        return skip('dismiss_cooldown');
      }
      const totalSaves = this.state.aiDelightCount + this.state.poseDelightCount;
      if (totalSaves - this.state.savesAtLastDismiss < DISMISS_EXTRA_SAVES_REQUIRED) {
        return skip('dismiss_saves_threshold');
      }
    }

    if (!isAiDelight && this.state.poseDelightCount < 2) {
      return skip('pose_threshold');
    }

    this.promptedThisSession = true;
    AdsManager.markPostPromptGrace();

    this.state.promptTimestamps = [...prunedTimestamps, now];
    if (effectiveTrigger === 'pro_first_save') {
      this.state.hasPromptedAsPro = true;
    }
    await this.persistState();

    const request: RatingPromptRequest = {
      trigger: effectiveTrigger,
      photoUri: input.photoUri,
      actionBadge: actionBadgeForTrigger(input.trigger),
      actionBadgeKey: actionBadgeKeyForTrigger(input.trigger),
      caption: input.caption?.trim() || t('rating.defaultCaption'),
      flowType: input.flowType,
      itemId: input.itemId
    };

    this.pendingTimer = setTimeout(() => {
      this.pendingTimer = null;
      this.setActiveRequest(request);
      void TrackingManager.rating.promptShown(
        request.trigger,
        'optical_delight_sheet',
        buildTrackingParams(request)
      );
    }, SHOW_DELAY_MS);

    return true;
  }

  public async confirmRate(): Promise<void> {
    const req = this.activeRequest;
    if (!req) return;

    this.setActiveRequest(null);
    AdsManager.markPostPromptGrace();

    const trackingParams = buildTrackingParams(req);
    void TrackingManager.rating.promptAction(req.trigger, 'rate', trackingParams);

    if (req.trigger !== 'debug_preview') {
      this.state.lastNativeRequestAt = Date.now();
      await this.persistState();
    }

    try {
      const available = await StoreReview.isAvailableAsync();
      if (available) {
        await StoreReview.requestReview();
        void TrackingManager.rating.nativeRequested(req.trigger, false, trackingParams);
        return;
      }
    } catch {
      // Fall back to direct store review URL if native prompt throws.
    }

    await this.openStoreReviewUrl();
    void TrackingManager.rating.nativeRequested(req.trigger, true, trackingParams);
  }

  public async dismissPrompt(): Promise<void> {
    const req = this.activeRequest;
    if (!req) return;

    this.setActiveRequest(null);
    AdsManager.markPostPromptGrace();

    const trackingParams = buildTrackingParams(req);
    void TrackingManager.rating.promptAction(req.trigger, 'dismiss', trackingParams);

    if (req.trigger !== 'debug_preview') {
      this.state.lastDismissedAt = Date.now();
      this.state.savesAtLastDismiss = this.state.aiDelightCount + this.state.poseDelightCount;
      await this.persistState();
    }
  }

  public async openManualReview(): Promise<void> {
    await this.ensureHydrated();
    await this.openStoreReviewUrl();
    this.state.lastNativeRequestAt = Date.now();
    await this.persistState();
    void TrackingManager.rating.nativeRequested('settings_manual', true);
  }

  public previewPromptForDebug(): void {
    this.clearPendingTimer();
    const req: RatingPromptRequest = {
      trigger: 'debug_preview',
      actionBadge: t('rating.badgeDefault'),
      actionBadgeKey: 'rating.badgeDefault',
      caption: t('rating.defaultCaption')
    };
    this.setActiveRequest(req);
    void TrackingManager.rating.promptShown(req.trigger, 'optical_delight_sheet');
  }

  public async resetStateForDebug(): Promise<void> {
    this.clearPendingTimer();
    this.setActiveRequest(null);
    this.promptedThisSession = false;
    this.state = createDefaultState();
    this.hydrated = true;
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage removal errors in debug reset.
    }
  }
}

export const RatingManager = new RatingManagerImpl();
