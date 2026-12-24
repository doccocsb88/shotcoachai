import { InterstitialAd, AdEventType, TestIds } from 'react-native-google-mobile-ads';
import { AppState, Platform } from 'react-native';

import { RemoteConfigService } from '../firebase/remoteConfigService';
import { normalizeErrorCode } from '../tracking/trackingConfig';
import { TrackingManager } from '../tracking/TrackingManager';
import { UserManager } from '../user/UserManager';
import { ALL_ADS_PLACEMENT_IDS, type AdsPlacementId } from './adsPlacements';

type InterstitialTrackingParams = Record<string, unknown>;

const ANDROID_INTERSTITIAL_ID = 'ca-app-pub-9552312736312538/9488938788';
const IOS_INTERSTITIAL_ID = 'ca-app-pub-9552312736312538/4583878265';
const INTERSTITIAL_ID = __DEV__
  ? TestIds.INTERSTITIAL
  : Platform.OS === 'ios'
    ? IOS_INTERSTITIAL_ID
    : ANDROID_INTERSTITIAL_ID;

const SHOW_OPEN_TIMEOUT_MS = 4 * 1000;
const RETRY_BACKOFF_MS = [30_000, 90_000];

class AdsManagerImpl {
  private interstitial: InterstitialAd | null = null;
  private initialized = false;
  private loaded = false;
  private loading = false;
  private isShowing = false;
  private activePlacement: string | null = null;
  private nonPersonalizedOnly = false;
  private sessionStartTime = Date.now();
  private onboardingSessionBlocked = false;
  private lastPaywallDismissTime = 0;
  private lastRatingPromptTime = 0;
  private lastAdShowTime = 0;
  private sessionShowCount = 0;
  private placementCounts = new Map<AdsPlacementId, number>();
  private retryAttempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private appStateSub: { remove: () => void } | null = null;
  private userSub: (() => void) | null = null;

  public initialize(options?: { nonPersonalizedOnly?: boolean }) {
    this.nonPersonalizedOnly = Boolean(options?.nonPersonalizedOnly);
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    this.userSub = UserManager.subscribe(state => {
      if (state.isPremium) {
        this.clearRetryTimer();
        if (!this.isShowing) {
          this.interstitial?.removeAllListeners();
          this.interstitial = null;
          this.loaded = false;
          this.loading = false;
        }
      }
    });

    this.appStateSub = AppState.addEventListener('change', state => {
      if (
        state === 'active' &&
        !this.loaded &&
        !this.loading &&
        !this.isShowing &&
        RemoteConfigService.getAdsConfig().enabled &&
        !UserManager.getState().isPremium &&
        !this.isFirstSessionBlocked()
      ) {
        this.retryAttempt = 0;
        this.loadInterstitial();
      }
    });

    if (
      RemoteConfigService.getAdsConfig().enabled &&
      !UserManager.getState().isPremium &&
      !this.isFirstSessionBlocked()
    ) {
      this.loadInterstitial();
    }
  }

  public updateConsent(options: { nonPersonalizedOnly: boolean }) {
    const nextNonPersonalized = Boolean(options.nonPersonalizedOnly);
    if (this.nonPersonalizedOnly === nextNonPersonalized) {
      return;
    }
    this.nonPersonalizedOnly = nextNonPersonalized;
    if (!this.initialized || this.isShowing) {
      return;
    }
    this.clearRetryTimer();
    this.interstitial?.removeAllListeners();
    this.interstitial = null;
    this.loaded = false;
    this.loading = false;
    if (
      RemoteConfigService.getAdsConfig().enabled &&
      !UserManager.getState().isPremium &&
      !this.isFirstSessionBlocked()
    ) {
      this.retryAttempt = 0;
      this.loadInterstitial();
    }
  }

  public markOnboardingSession() {
    this.onboardingSessionBlocked = true;
  }

  public markPaywallDismissed() {
    this.lastPaywallDismissTime = Date.now();
  }

  public markPostPromptGrace() {
    this.lastRatingPromptTime = Date.now();
  }

  public getLastAdShowTime(): number {
    return this.lastAdShowTime;
  }

  public getLastPaywallDismissTime(): number {
    return this.lastPaywallDismissTime;
  }

  public getSessionStartTime(): number {
    return this.sessionStartTime;
  }

  public getDebugSnapshot() {
    const adsConfig = RemoteConfigService.getAdsConfig();
    const enabledPlacementCount = ALL_ADS_PLACEMENT_IDS.filter(
      id => adsConfig.placements[id]?.enabled
    ).length;
    return {
      enabled: adsConfig.enabled,
      loaded: this.loaded,
      sessionShowCount: this.sessionShowCount,
      maxPerSession: adsConfig.maxPerSession,
      cooldownSec: adsConfig.cooldownSec,
      enabledPlacementCount,
      totalPlacementCount: ALL_ADS_PLACEMENT_IDS.length
    };
  }

  private isFirstSessionBlocked(): boolean {
    return RemoteConfigService.getAdsConfig().blockFirstSession && this.onboardingSessionBlocked;
  }

  private clearRetryTimer() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private scheduleRetryLoad() {
    this.clearRetryTimer();
    if (this.retryAttempt >= RETRY_BACKOFF_MS.length) {
      return;
    }
    const delayMs = RETRY_BACKOFF_MS[this.retryAttempt];
    this.retryAttempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.loadInterstitial();
    }, delayMs);
  }

  private loadInterstitial() {
    if (
      this.loading ||
      this.loaded ||
      !RemoteConfigService.getAdsConfig().enabled ||
      UserManager.getState().isPremium ||
      this.isFirstSessionBlocked()
    ) {
      return;
    }
    this.clearRetryTimer();
    this.loading = true;
    this.interstitial?.removeAllListeners();

    this.interstitial = InterstitialAd.createForAdRequest(INTERSTITIAL_ID, {
      requestNonPersonalizedAdsOnly: this.nonPersonalizedOnly
    });

    this.interstitial.addAdEventListener(AdEventType.LOADED, () => {
      this.loaded = true;
      this.loading = false;
      this.retryAttempt = 0;
    });

    this.interstitial.addAdEventListener(AdEventType.CLOSED, () => {
      this.loaded = false;
      this.loading = false;
      this.isShowing = false;
      this.lastAdShowTime = Date.now();
      if (!UserManager.getState().isPremium) {
        this.loadInterstitial();
      }
    });

    this.interstitial.addAdEventListener(AdEventType.PAID, ((payload: unknown) => {
      const paid = payload as { value?: unknown; currency?: unknown } | undefined;
      if (
        paid &&
        typeof paid.value === 'number' &&
        Number.isFinite(paid.value) &&
        typeof paid.currency === 'string' &&
        paid.currency.trim().length > 0
      ) {
        void TrackingManager.ads.adImpression({
          value: paid.value,
          currency: paid.currency,
          adUnitId: INTERSTITIAL_ID,
          placement: this.activePlacement ?? undefined
        });
      }
    }) as never);

    this.interstitial.addAdEventListener(AdEventType.ERROR, error => {
      if (this.isShowing) {
        return;
      }
      if (__DEV__) {
        console.warn('Ad error:', error);
      }
      this.loaded = false;
      this.loading = false;
      void TrackingManager.ads.interstitialLoadFailed(normalizeErrorCode(error));
      this.scheduleRetryLoad();
    });

    this.interstitial.load();
  }

  public async showInterstitialIfAppropriate(
    placement: AdsPlacementId,
    trackingParams?: InterstitialTrackingParams
  ): Promise<void> {
    const trackSkip = (reason: string) => {
      void TrackingManager.ads.interstitialSkipped(placement, reason, trackingParams);
    };

    if (UserManager.getState().isPremium) {
      trackSkip('premium');
      return;
    }

    if (this.isShowing) {
      trackSkip('already_showing');
      return;
    }

    const adsConfig = RemoteConfigService.getAdsConfig();

    if (!adsConfig.enabled) {
      trackSkip('ads_disabled');
      return;
    }

    const placementConfig = adsConfig.placements[placement];
    if (!placementConfig?.enabled) {
      trackSkip('placement_disabled');
      return;
    }

    if (this.isFirstSessionBlocked()) {
      trackSkip('first_session_grace');
      return;
    }

    if (adsConfig.maxPerSession > 0 && this.sessionShowCount >= adsConfig.maxPerSession) {
      trackSkip('session_cap');
      return;
    }

    const now = Date.now();
    if (now - this.sessionStartTime < adsConfig.sessionGraceSec * 1000) {
      trackSkip('session_grace');
      return;
    }

    if (
      this.lastPaywallDismissTime > 0 &&
      now - this.lastPaywallDismissTime < adsConfig.postPaywallGraceSec * 1000
    ) {
      trackSkip('post_paywall_grace');
      return;
    }

    if (
      this.lastRatingPromptTime > 0 &&
      now - this.lastRatingPromptTime < adsConfig.postRatingGraceSec * 1000
    ) {
      trackSkip('post_rating_grace');
      return;
    }

    const triggerCount = (this.placementCounts.get(placement) ?? 0) + 1;
    this.placementCounts.set(placement, triggerCount);
    if (
      triggerCount < placementConfig.minCount ||
      (triggerCount - placementConfig.minCount) % placementConfig.everyN !== 0
    ) {
      trackSkip('placement_frequency');
      return;
    }

    const effectiveCooldownSec = placementConfig.cooldownSec ?? adsConfig.cooldownSec;
    if (this.lastAdShowTime > 0 && now - this.lastAdShowTime < effectiveCooldownSec * 1000) {
      trackSkip('cooldown');
      return;
    }

    if (!this.loaded || !this.interstitial) {
      trackSkip('not_loaded');
      if (this.initialized && !this.loading && !this.retryTimer) {
        this.loadInterstitial();
      }
      return;
    }

    this.isShowing = true;
    this.activePlacement = placement;

    return new Promise(resolve => {
      const ad = this.interstitial!;
      let settled = false;
      let openTimer: ReturnType<typeof setTimeout> | null = null;
      let closeSafetyTimer: ReturnType<typeof setTimeout> | null = null;
      const SHOW_CLOSE_SAFETY_TIMEOUT_MS = 90_000;

      const clearOpenTimer = () => {
        if (openTimer) {
          clearTimeout(openTimer);
          openTimer = null;
        }
      };

      const clearCloseSafetyTimer = () => {
        if (closeSafetyTimer) {
          clearTimeout(closeSafetyTimer);
          closeSafetyTimer = null;
        }
      };

      const cleanup = () => {
        clearOpenTimer();
        clearCloseSafetyTimer();
        unsubscribeOpened();
        unsubscribeClosed();
        unsubscribeError();
      };

      const resetFailedAd = () => {
        this.loaded = false;
        this.loading = false;
        ad.removeAllListeners();
        if (this.interstitial === ad) {
          this.interstitial = null;
        }
        this.scheduleRetryLoad();
      };

      const finish = () => {
        if (settled) return;
        settled = true;
        this.isShowing = false;
        this.activePlacement = null;
        cleanup();
        resolve();
      };

      openTimer = setTimeout(() => {
        trackSkip('show_timeout');
        resetFailedAd();
        finish();
      }, SHOW_OPEN_TIMEOUT_MS);

      const unsubscribeOpened = ad.addAdEventListener(AdEventType.OPENED, () => {
        clearOpenTimer();
        clearCloseSafetyTimer();
        closeSafetyTimer = setTimeout(() => {
          trackSkip('close_timeout');
          resetFailedAd();
          finish();
        }, SHOW_CLOSE_SAFETY_TIMEOUT_MS);
        this.sessionShowCount += 1;
        void TrackingManager.ads.interstitialShown(placement, trackingParams);
      });

      const unsubscribeClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
        clearOpenTimer();
        void TrackingManager.ads.interstitialClosed(placement, trackingParams);
        finish();
      });

      const unsubscribeError = ad.addAdEventListener(AdEventType.ERROR, () => {
        clearOpenTimer();
        trackSkip('show_failed');
        resetFailedAd();
        finish();
      });

      try {
        ad.show();
      } catch (error) {
        if (__DEV__) {
          console.warn('Failed to show interstitial:', error);
        }
        trackSkip('show_failed');
        resetFailedAd();
        finish();
      }
    });
  }
}

export const AdsManager = new AdsManagerImpl();
