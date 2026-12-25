import { AppState } from 'react-native';
import EncryptedStorage from 'react-native-encrypted-storage';

import { withTimeout } from '../../utils/async';
import {
  type CreditResetPeriod,
  type LockRemoteConfig,
  type NonAiPoolMode,
  RemoteConfigService
} from '../firebase/remoteConfigService';
import { isPremiumRecipe } from '../photo-recipes/photoRecipeLibrary';
import {
  PurchaseProductId,
  PurchaseService,
  PurchaseTransaction
} from '../purchase/PurchaseService';
import {
  consumePendingPurchaseProduct,
  productPlanVariant
} from '../tracking/trackingCommerce';
import { TrackingManager } from '../tracking/TrackingManager';
import { ActivePlanId, SubscriptionStatus } from '../tracking/trackingTypes';
import { isDebugUsageEnvironment } from './usageLimits';

const FREE_SUGGESTION_INDEX = 0;
// Must outlast Android PurchaseModule's connection retries (0.5s + 1.2s + 2.5s).
const VERIFY_TIMEOUT_MS = 5_000;
const PURCHASE_VERIFY_GRACE_MS = 15_000;
const FOREGROUND_VERIFY_COOLDOWN_MS = 30_000;
// How long a saved premium status is trusted without the store confirming it again.
const SAVED_PREMIUM_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const ENTITLEMENT_STATE_KEY = '@shotcoach/entitlement_state';
const AI_CREDIT_STATE_KEY = '@shotcoach/ai_credit_state';
const NON_AI_CREDIT_STATE_KEY = '@shotcoach/non_ai_credit_state';

// Legacy storage keys migrated & cleaned up on boot
const LEGACY_CAPTURE_COUNT_KEY = '@shotcoach/free_capture_count';
const LEGACY_POSE_MATCH_COUNT_KEY = '@shotcoach/free_pose_match_count';
const LEGACY_USED_AI_TOOLS_KEY = '@shotcoach/used_ai_tools';
const LEGACY_USED_RECIPES_KEY = '@shotcoach/used_recipes';

export type NonAiFeature = 'film' | 'pose';

interface StoredAiCreditState {
  used: number;
  periodKey: string | null;
}

interface StoredNonAiCreditState {
  sharedUsed: number;
  filmUsed: number;
  poseUsed: number;
  periodKey: string | null;
}

export type UserAccessState = {
  isPremium: boolean;
  activePlanId: ActivePlanId;
  subscriptionStatus: SubscriptionStatus;
  aiCreditsUsed: number;
  aiCreditsLimit: number;
  aiResetPeriod: CreditResetPeriod;
  nonAiPoolMode: NonAiPoolMode;
  nonAiResetPeriod: CreditResetPeriod;
  nonAiCreditsUsed: number;
  nonAiCreditsLimit: number;
  nonAiFilmCreditsUsed: number;
  nonAiFilmCreditsLimit: number;
  nonAiPoseCreditsUsed: number;
  nonAiPoseCreditsLimit: number;
};

type Entitlement = Pick<UserAccessState, 'isPremium' | 'activePlanId' | 'subscriptionStatus'>;

const FREE_ENTITLEMENT: Entitlement = {
  isPremium: false,
  activePlanId: 'none',
  subscriptionStatus: 'free'
};

type Listener = (state: UserAccessState) => void;

function getLocalDateKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clampNonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

function derivePlanAndStatus(
  isPremium: boolean,
  entitlements: PurchaseTransaction[]
): { activePlanId: ActivePlanId; subscriptionStatus: SubscriptionStatus } {
  if (!isPremium) {
    return { activePlanId: 'none', subscriptionStatus: 'free' };
  }

  const lifetime = entitlements.find(item => productPlanVariant(item.productId) === 'lifetime');
  if (lifetime) {
    return { activePlanId: 'lifetime', subscriptionStatus: 'pro_lifetime' };
  }

  const yearly = entitlements.find(item => productPlanVariant(item.productId) === 'yearly');
  if (yearly) {
    return { activePlanId: 'yearly', subscriptionStatus: 'pro_sub' };
  }

  const monthlyTrial = entitlements.find(
    item => productPlanVariant(item.productId) === 'monthly_trial'
  );
  if (monthlyTrial) {
    return { activePlanId: 'monthly_trial', subscriptionStatus: 'pro_sub' };
  }

  const monthly = entitlements.find(item => productPlanVariant(item.productId) === 'monthly');
  if (monthly) {
    return { activePlanId: 'monthly', subscriptionStatus: 'pro_sub' };
  }

  const weekly = entitlements.find(item => productPlanVariant(item.productId) === 'weekly');
  if (weekly) {
    return { activePlanId: 'weekly', subscriptionStatus: 'pro_sub' };
  }

  return { activePlanId: 'none', subscriptionStatus: 'pro_sub' };
}

class ShotCoachUserManager {
  private aiStored: StoredAiCreditState = { used: 0, periodKey: null };
  private nonAiStored: StoredNonAiCreditState = {
    sharedUsed: 0,
    filmUsed: 0,
    poseUsed: 0,
    periodKey: null
  };

  private state: UserAccessState = this.buildAccessState(
    FREE_ENTITLEMENT,
    RemoteConfigService.getLockConfig()
  );

  private hydrated = false;
  private refreshPromise: Promise<UserAccessState> | null = null;
  private purchaseListenerRegistered = false;
  private appStateListenerRegistered = false;
  private lastVerifiedPurchaseAt = 0;
  private lastForegroundVerifyAt = 0;
  private lastRefreshAt = 0;
  private creditMutationEpoch = 0;
  private listeners = new Set<Listener>();

  getState(): UserAccessState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Waits for the store (up to VERIFY_TIMEOUT_MS). Throttled unless { force: true }. */
  async refresh(options?: { force?: boolean }): Promise<UserAccessState> {
    this.ensureListenersRegistered();
    if (this.refreshPromise) {
      return this.refreshPromise;
    }
    const force = options?.force === true;
    if (
      !force &&
      this.hydrated &&
      Date.now() - this.lastRefreshAt < FOREGROUND_VERIFY_COOLDOWN_MS
    ) {
      this.syncPeriodsWithConfig();
      return this.state;
    }

    this.lastRefreshAt = Date.now();
    this.refreshPromise = this.loadState();
    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  async ensureReady(): Promise<UserAccessState> {
    this.ensureListenersRegistered();
    if (this.hydrated) {
      this.syncPeriodsWithConfig();
      return this.state;
    }
    if (await this.restoreLastKnownState()) {
      void this.refresh();
      return this.state;
    }
    return this.refresh();
  }

  private async restoreLastKnownState(): Promise<boolean> {
    const cfg = RemoteConfigService.getLockConfig();
    const [saved, aiStored, nonAiStored] = await Promise.all([
      this.loadSavedEntitlement(),
      this.loadAiCreditState(cfg),
      this.loadNonAiCreditState(cfg)
    ]);
    if (this.hydrated) {
      return true;
    }
    if (!saved) {
      return false;
    }

    this.aiStored = aiStored;
    this.nonAiStored = nonAiStored;
    // A purchase event may already have unlocked premium while storage was loading.
    this.setState(this.buildAccessState(this.state.isPremium ? this.state : saved, cfg));
    this.syncPeriodsWithConfig();
    this.hydrated = true;
    return true;
  }

  private ensureListenersRegistered(): void {
    if (!this.purchaseListenerRegistered) {
      this.purchaseListenerRegistered = true;
      PurchaseService.subscribeToPurchaseUpdates(event => {
        if (event.status === 'revoked') {
          this.lastVerifiedPurchaseAt = 0;
          void this.refresh();
          return;
        }
        if (
          (event.status !== 'purchased' && event.status !== 'renewed') ||
          (!event.transaction && (!event.activeEntitlements || event.activeEntitlements.length === 0))
        ) {
          return;
        }
        const entitlements =
          event.activeEntitlements && event.activeEntitlements.length > 0
            ? event.activeEntitlements
            : event.transaction
              ? [event.transaction]
              : [];
        this.applyEntitlements(entitlements);
        if (event.status === 'purchased' && event.transaction) {
          void TrackingManager.paywall.deferredPurchaseCompleted(
            event.transaction,
            undefined,
            event
          );
        }
      });
    }

    if (!this.appStateListenerRegistered) {
      this.appStateListenerRegistered = true;
      AppState.addEventListener('change', nextState => {
        if (nextState === 'active' && this.hydrated) {
          this.syncPeriodsWithConfig();
          if (Date.now() - this.lastForegroundVerifyAt >= FOREGROUND_VERIFY_COOLDOWN_MS) {
            this.lastForegroundVerifyAt = Date.now();
            void this.refresh();
          }
        }
      });
    }
  }

  private buildAccessState(
    entitlement: Entitlement,
    cfg: LockRemoteConfig
  ): UserAccessState {
    const aiLimit = cfg.ai.limit;
    const nonAiLimit = cfg.nonAi.limit;
    const filmLimit = cfg.nonAi.film.limit;
    const poseLimit = cfg.nonAi.pose.limit;

    return {
      isPremium: entitlement.isPremium,
      activePlanId: entitlement.activePlanId,
      subscriptionStatus: entitlement.subscriptionStatus,
      aiCreditsUsed: Math.min(this.aiStored.used, aiLimit),
      aiCreditsLimit: aiLimit,
      aiResetPeriod: cfg.ai.resetPeriod,
      nonAiPoolMode: cfg.nonAi.poolMode,
      nonAiResetPeriod: cfg.nonAi.resetPeriod,
      nonAiCreditsUsed: Math.min(this.nonAiStored.sharedUsed, nonAiLimit),
      nonAiCreditsLimit: nonAiLimit,
      nonAiFilmCreditsUsed: Math.min(this.nonAiStored.filmUsed, filmLimit),
      nonAiFilmCreditsLimit: filmLimit,
      nonAiPoseCreditsUsed: Math.min(this.nonAiStored.poseUsed, poseLimit),
      nonAiPoseCreditsLimit: poseLimit
    };
  }

  private syncPeriodsWithConfig(): boolean {
    const cfg = RemoteConfigService.getLockConfig();
    const todayKey = getLocalDateKey();
    let aiChanged = false;
    let nonAiChanged = false;

    if (cfg.ai.resetPeriod === 'daily') {
      if (this.aiStored.periodKey !== todayKey) {
        this.aiStored = { used: 0, periodKey: todayKey };
        aiChanged = true;
      }
    } else if (this.aiStored.periodKey !== null) {
      this.aiStored = { ...this.aiStored, periodKey: null };
      aiChanged = true;
    }

    if (cfg.nonAi.resetPeriod === 'daily') {
      if (this.nonAiStored.periodKey !== todayKey) {
        this.nonAiStored = { sharedUsed: 0, filmUsed: 0, poseUsed: 0, periodKey: todayKey };
        nonAiChanged = true;
      }
    } else if (this.nonAiStored.periodKey !== null) {
      this.nonAiStored = { ...this.nonAiStored, periodKey: null };
      nonAiChanged = true;
    }

    if (aiChanged) {
      void EncryptedStorage.setItem(AI_CREDIT_STATE_KEY, JSON.stringify(this.aiStored)).catch(
        err => console.warn('[UserManager] ai credit persist failed', err)
      );
    }
    if (nonAiChanged) {
      void EncryptedStorage.setItem(NON_AI_CREDIT_STATE_KEY, JSON.stringify(this.nonAiStored)).catch(
        err => console.warn('[UserManager] non-ai credit persist failed', err)
      );
    }

    const nextState = this.buildAccessState(
      {
        isPremium: this.state.isPremium,
        activePlanId: this.state.activePlanId,
        subscriptionStatus: this.state.subscriptionStatus
      },
      cfg
    );

    const changed =
      aiChanged ||
      nonAiChanged ||
      nextState.aiCreditsLimit !== this.state.aiCreditsLimit ||
      nextState.aiResetPeriod !== this.state.aiResetPeriod ||
      nextState.nonAiPoolMode !== this.state.nonAiPoolMode ||
      nextState.nonAiResetPeriod !== this.state.nonAiResetPeriod ||
      nextState.nonAiCreditsLimit !== this.state.nonAiCreditsLimit ||
      nextState.nonAiFilmCreditsLimit !== this.state.nonAiFilmCreditsLimit ||
      nextState.nonAiPoseCreditsLimit !== this.state.nonAiPoseCreditsLimit;

    if (changed) {
      this.setState(nextState);
      if (aiChanged) {
        this.syncUserProperties();
      }
    }

    return changed;
  }

  private async loadState(): Promise<UserAccessState> {
    const cfg = RemoteConfigService.getLockConfig();
    const epochAtStart = this.creditMutationEpoch;
    const verifying = this.verifyEntitlements();
    const [aiStored, nonAiStored] = await Promise.all([
      this.loadAiCreditState(cfg),
      this.loadNonAiCreditState(cfg)
    ]);

    // Do not overwrite credits that were consumed or reset while storage was being read.
    if (this.creditMutationEpoch === epochAtStart) {
      this.aiStored = aiStored;
      this.nonAiStored = nonAiStored;
    }

    const verification = await verifying;

    const keepExistingEntitlement =
      !verification.ok ||
      (!verification.isPremium &&
        this.state.isPremium &&
        Date.now() - this.lastVerifiedPurchaseAt < PURCHASE_VERIFY_GRACE_MS);

    const entitlement = keepExistingEntitlement
      ? {
          isPremium: this.state.isPremium,
          activePlanId: this.state.activePlanId,
          subscriptionStatus: this.state.subscriptionStatus
        }
      : {
          isPremium: verification.isPremium,
          ...derivePlanAndStatus(verification.isPremium, verification.activeEntitlements)
        };

    this.setState(this.buildAccessState(entitlement, cfg));
    if (!keepExistingEntitlement) {
      this.saveEntitlement(entitlement);
    }
    this.syncPeriodsWithConfig();
    this.syncUserProperties();

    // Only emit deferred purchase if this product was explicitly marked pending locally
    for (const entitlement of verification.activeEntitlements) {
      const wasPending = await consumePendingPurchaseProduct(entitlement.productId);
      if (wasPending) {
        void TrackingManager.paywall.deferredPurchaseCompleted(entitlement);
      }
    }

    if (isDebugUsageEnvironment()) {
      console.log('[ShotCoach][Usage] credits active', {
        ai: {
          used: this.state.aiCreditsUsed,
          limit: this.state.aiCreditsLimit,
          resetPeriod: this.state.aiResetPeriod
        },
        nonAi: {
          poolMode: this.state.nonAiPoolMode,
          used: this.state.nonAiCreditsUsed,
          limit: this.state.nonAiCreditsLimit,
          filmUsed: this.state.nonAiFilmCreditsUsed,
          poseUsed: this.state.nonAiPoseCreditsUsed,
          resetPeriod: this.state.nonAiResetPeriod
        }
      });
    }
    this.hydrated = true;
    return this.state;
  }

  // ---------------------------------------------------------------------------
  // AI Credits
  // ---------------------------------------------------------------------------

  private getEffectiveAiUsed(cfg: LockRemoteConfig): number {
    if (cfg.ai.resetPeriod === 'daily' && this.aiStored.periodKey !== getLocalDateKey()) {
      return 0;
    }
    return Math.min(this.aiStored.used, cfg.ai.limit);
  }

  private getEffectiveNonAiUsed(cfg: LockRemoteConfig): {
    sharedUsed: number;
    filmUsed: number;
    poseUsed: number;
  } {
    if (cfg.nonAi.resetPeriod === 'daily' && this.nonAiStored.periodKey !== getLocalDateKey()) {
      return { sharedUsed: 0, filmUsed: 0, poseUsed: 0 };
    }
    return {
      sharedUsed: Math.min(this.nonAiStored.sharedUsed, cfg.nonAi.limit),
      filmUsed: Math.min(this.nonAiStored.filmUsed, cfg.nonAi.film.limit),
      poseUsed: Math.min(this.nonAiStored.poseUsed, cfg.nonAi.pose.limit)
    };
  }

  canUseAi(): boolean {
    if (this.state.isPremium) {
      return true;
    }
    const cfg = RemoteConfigService.getLockConfig();
    return this.getEffectiveAiUsed(cfg) < cfg.ai.limit;
  }

  remainingAiCredits(): number {
    if (this.state.isPremium) {
      return Number.POSITIVE_INFINITY;
    }
    const cfg = RemoteConfigService.getLockConfig();
    return Math.max(0, cfg.ai.limit - this.getEffectiveAiUsed(cfg));
  }

  async consumeAiCredit(): Promise<UserAccessState> {
    if (this.state.isPremium) {
      return this.state;
    }

    this.syncPeriodsWithConfig();
    const cfg = RemoteConfigService.getLockConfig();
    const nextUsed = Math.min(this.aiStored.used + 1, cfg.ai.limit);
    const periodKey = cfg.ai.resetPeriod === 'daily' ? getLocalDateKey() : null;
    this.creditMutationEpoch += 1;
    this.aiStored = { used: nextUsed, periodKey };

    await EncryptedStorage.setItem(AI_CREDIT_STATE_KEY, JSON.stringify(this.aiStored));
    this.setState(
      this.buildAccessState(
        {
          isPremium: this.state.isPremium,
          activePlanId: this.state.activePlanId,
          subscriptionStatus: this.state.subscriptionStatus
        },
        cfg
      )
    );
    this.syncUserProperties();
    return this.state;
  }

  canUseCoachDirection(suggestionIndex: number): boolean {
    if (this.state.isPremium || suggestionIndex === FREE_SUGGESTION_INDEX) {
      return true;
    }
    const cfg = RemoteConfigService.getLockConfig();
    if (cfg.ai.lockExtraCoachDirections) {
      return false;
    }
    return this.canUseAi();
  }

  canUseAiRecipe(recipeId: string): boolean {
    if (this.state.isPremium) {
      return true;
    }
    if (isPremiumRecipe(recipeId)) {
      return false;
    }
    return this.canUseAi();
  }

  // ---------------------------------------------------------------------------
  // Non-AI Credits (Local Film Recipes & Live Pose Guides)
  // ---------------------------------------------------------------------------

  isNonAiFeatureCharged(
    feature: NonAiFeature,
    options?: { recipeId?: string; poseIndexInCollection?: number }
  ): boolean {
    const cfg = RemoteConfigService.getLockConfig();
    if (feature === 'film') {
      if (!cfg.nonAi.film.enabled || cfg.nonAi.film.mode === 'premium_locked') {
        return false;
      }
      if (
        cfg.nonAi.film.mode === 'premium_with_credit' &&
        options?.recipeId &&
        !isPremiumRecipe(options.recipeId)
      ) {
        return false;
      }
      return true;
    }

    if (!cfg.nonAi.pose.enabled || cfg.nonAi.pose.mode === 'free' || cfg.nonAi.pose.mode === 'premium_locked') {
      return false;
    }
    if (
      cfg.nonAi.pose.mode === 'premium_with_credit' &&
      typeof options?.poseIndexInCollection === 'number' &&
      options.poseIndexInCollection >= 0 &&
      options.poseIndexInCollection < cfg.nonAi.pose.freePosesPerCollection
    ) {
      return false;
    }
    return true;
  }

  canUseNonAi(
    feature: NonAiFeature,
    options?: { recipeId?: string; poseIndexInCollection?: number }
  ): boolean {
    if (this.state.isPremium) {
      return true;
    }

    const cfg = RemoteConfigService.getLockConfig();
    if (
      feature === 'film' &&
      cfg.nonAi.film.mode === 'premium_locked' &&
      options?.recipeId &&
      isPremiumRecipe(options.recipeId)
    ) {
      return false;
    }
    if (
      feature === 'pose' &&
      cfg.nonAi.pose.enabled &&
      cfg.nonAi.pose.mode === 'premium_locked' &&
      typeof options?.poseIndexInCollection === 'number' &&
      options.poseIndexInCollection >= cfg.nonAi.pose.freePosesPerCollection
    ) {
      return false;
    }

    if (!this.isNonAiFeatureCharged(feature, options)) {
      return true;
    }

    const effective = this.getEffectiveNonAiUsed(cfg);
    if (cfg.nonAi.poolMode === 'separate') {
      return feature === 'film'
        ? effective.filmUsed < cfg.nonAi.film.limit
        : effective.poseUsed < cfg.nonAi.pose.limit;
    }

    return effective.sharedUsed < cfg.nonAi.limit;
  }

  remainingNonAiCredits(feature?: NonAiFeature): number {
    if (this.state.isPremium) {
      return Number.POSITIVE_INFINITY;
    }
    const cfg = RemoteConfigService.getLockConfig();
    const effective = this.getEffectiveNonAiUsed(cfg);
    if (cfg.nonAi.poolMode === 'separate') {
      if (feature === 'film') {
        return Math.max(0, cfg.nonAi.film.limit - effective.filmUsed);
      }
      if (feature === 'pose') {
        return Math.max(0, cfg.nonAi.pose.limit - effective.poseUsed);
      }
      return (
        Math.max(0, cfg.nonAi.film.limit - effective.filmUsed) +
        Math.max(0, cfg.nonAi.pose.limit - effective.poseUsed)
      );
    }
    return Math.max(0, cfg.nonAi.limit - effective.sharedUsed);
  }

  async consumeNonAiCredit(
    feature: NonAiFeature,
    options?: { recipeId?: string; poseIndexInCollection?: number }
  ): Promise<UserAccessState> {
    if (this.state.isPremium || !this.isNonAiFeatureCharged(feature, options)) {
      return this.state;
    }

    this.syncPeriodsWithConfig();
    const cfg = RemoteConfigService.getLockConfig();
    const periodKey = cfg.nonAi.resetPeriod === 'daily' ? getLocalDateKey() : null;
    this.creditMutationEpoch += 1;

    this.nonAiStored = {
      sharedUsed: Math.min(this.nonAiStored.sharedUsed + 1, cfg.nonAi.limit),
      filmUsed:
        feature === 'film'
          ? Math.min(this.nonAiStored.filmUsed + 1, cfg.nonAi.film.limit)
          : this.nonAiStored.filmUsed,
      poseUsed:
        feature === 'pose'
          ? Math.min(this.nonAiStored.poseUsed + 1, cfg.nonAi.pose.limit)
          : this.nonAiStored.poseUsed,
      periodKey
    };

    await EncryptedStorage.setItem(NON_AI_CREDIT_STATE_KEY, JSON.stringify(this.nonAiStored));
    this.setState(
      this.buildAccessState(
        {
          isPremium: this.state.isPremium,
          activePlanId: this.state.activePlanId,
          subscriptionStatus: this.state.subscriptionStatus
        },
        cfg
      )
    );
    return this.state;
  }

  isLocalFilmLockedForExport(recipeId: string): boolean {
    if (this.state.isPremium) {
      return false;
    }
    const cfg = RemoteConfigService.getLockConfig();
    return cfg.nonAi.film.mode === 'premium_locked' && isPremiumRecipe(recipeId);
  }

  shouldShowRecipeProBadge(recipeId: string, isLocalEngine: boolean): boolean {
    if (this.state.isPremium) {
      return false;
    }
    if (isLocalEngine) {
      const cfg = RemoteConfigService.getLockConfig();
      return cfg.nonAi.film.mode !== 'all_with_credit' && isPremiumRecipe(recipeId);
    }
    return isPremiumRecipe(recipeId);
  }

  isPoseLockedForCapture(poseIndexInCollection?: number): boolean {
    if (this.state.isPremium) {
      return false;
    }
    const cfg = RemoteConfigService.getLockConfig();
    return (
      cfg.nonAi.pose.enabled &&
      cfg.nonAi.pose.mode === 'premium_locked' &&
      typeof poseIndexInCollection === 'number' &&
      poseIndexInCollection >= cfg.nonAi.pose.freePosesPerCollection
    );
  }

  shouldShowPoseProBadge(poseIndexInCollection?: number): boolean {
    if (this.state.isPremium) {
      return false;
    }
    const cfg = RemoteConfigService.getLockConfig();
    return (
      cfg.nonAi.pose.enabled &&
      (cfg.nonAi.pose.mode === 'premium_locked' ||
        cfg.nonAi.pose.mode === 'premium_with_credit') &&
      typeof poseIndexInCollection === 'number' &&
      poseIndexInCollection >= cfg.nonAi.pose.freePosesPerCollection
    );
  }

  // ---------------------------------------------------------------------------
  // Entitlement & Reset
  // ---------------------------------------------------------------------------

  applyEntitlements(
    entitlements: PurchaseTransaction[],
    options?: { isFreeTrial?: boolean }
  ): UserAccessState {
    if (entitlements.length === 0) {
      return this.state;
    }
    const derived = derivePlanAndStatus(true, entitlements);
    const subscriptionStatus: SubscriptionStatus =
      options?.isFreeTrial === true && derived.activePlanId !== 'lifetime'
        ? 'trial'
        : derived.subscriptionStatus;

    this.lastVerifiedPurchaseAt = Date.now();
    const entitlement = {
      isPremium: true,
      activePlanId: derived.activePlanId,
      subscriptionStatus
    };
    this.setState(entitlement);
    this.saveEntitlement(entitlement);
    this.syncUserProperties();
    return this.state;
  }

  async markPremiumActive(
    productId?: PurchaseProductId,
    transaction?: PurchaseTransaction,
    options?: { isFreeTrial?: boolean }
  ): Promise<UserAccessState> {
    const targetId = productId ?? transaction?.productId;
    const planVariant = targetId ? productPlanVariant(targetId) : 'unknown';
    const activePlanId: ActivePlanId =
      planVariant === 'weekly' ||
      planVariant === 'monthly' ||
      planVariant === 'monthly_trial' ||
      planVariant === 'yearly' ||
      planVariant === 'lifetime'
        ? planVariant
        : this.state.activePlanId;
    const subscriptionStatus: SubscriptionStatus =
      activePlanId === 'lifetime'
        ? 'pro_lifetime'
        : options?.isFreeTrial === true
          ? 'trial'
          : 'pro_sub';

    this.lastVerifiedPurchaseAt = Date.now();
    const entitlement = { isPremium: true, activePlanId, subscriptionStatus };
    this.setState(entitlement);
    this.saveEntitlement(entitlement);
    this.syncUserProperties();
    return this.state;
  }

  async resetCredits(): Promise<UserAccessState> {
    const cfg = RemoteConfigService.getLockConfig();
    this.creditMutationEpoch += 1;
    this.aiStored = {
      used: 0,
      periodKey: cfg.ai.resetPeriod === 'daily' ? getLocalDateKey() : null
    };
    this.nonAiStored = {
      sharedUsed: 0,
      filmUsed: 0,
      poseUsed: 0,
      periodKey: cfg.nonAi.resetPeriod === 'daily' ? getLocalDateKey() : null
    };

    await Promise.allSettled([
      EncryptedStorage.setItem(AI_CREDIT_STATE_KEY, JSON.stringify(this.aiStored)),
      EncryptedStorage.setItem(NON_AI_CREDIT_STATE_KEY, JSON.stringify(this.nonAiStored)),
      EncryptedStorage.removeItem(LEGACY_CAPTURE_COUNT_KEY),
      EncryptedStorage.removeItem(LEGACY_POSE_MATCH_COUNT_KEY),
      EncryptedStorage.removeItem(LEGACY_USED_AI_TOOLS_KEY),
      EncryptedStorage.removeItem(LEGACY_USED_RECIPES_KEY)
    ]);

    this.setState(
      this.buildAccessState(
        {
          isPremium: this.state.isPremium,
          activePlanId: this.state.activePlanId,
          subscriptionStatus: this.state.subscriptionStatus
        },
        cfg
      )
    );
    this.syncUserProperties();
    return this.state;
  }

  private syncUserProperties(): void {
    void TrackingManager.identity.setUserProperties({
      subscription_status: this.state.subscriptionStatus,
      active_plan_id: this.state.activePlanId,
      free_captures_used: String(this.state.aiCreditsUsed)
    });
  }

  private saveEntitlement(entitlement: Entitlement): void {
    void EncryptedStorage.setItem(
      ENTITLEMENT_STATE_KEY,
      JSON.stringify({ ...entitlement, confirmedAt: Date.now() })
    ).catch(() => undefined);
  }

  /** Last status the store confirmed, or null when there is none or a premium one is too old to trust. */
  private async loadSavedEntitlement(): Promise<Entitlement | null> {
    try {
      const raw = await EncryptedStorage.getItem(ENTITLEMENT_STATE_KEY);
      const parsed = raw
        ? (JSON.parse(raw) as Partial<Entitlement & { confirmedAt: number }> | null)
        : null;
      if (parsed?.isPremium === false) {
        return FREE_ENTITLEMENT;
      }
      const age = Date.now() - Number(parsed?.confirmedAt);
      if (
        parsed?.isPremium !== true ||
        !parsed.activePlanId ||
        !parsed.subscriptionStatus ||
        !(age >= 0 && age < SAVED_PREMIUM_MAX_AGE_MS)
      ) {
        return null;
      }
      return {
        isPremium: true,
        activePlanId: parsed.activePlanId,
        subscriptionStatus: parsed.subscriptionStatus
      };
    } catch {
      return null;
    }
  }

  private async loadAiCreditState(cfg: LockRemoteConfig): Promise<StoredAiCreditState> {
    try {
      const raw = await EncryptedStorage.getItem(AI_CREDIT_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredAiCreditState> | null;
        return {
          used: Math.min(clampNonNegativeInt(parsed?.used), cfg.ai.limit),
          periodKey: typeof parsed?.periodKey === 'string' ? parsed.periodKey : null
        };
      }

      // One-time migration from legacy free_capture_count
      const legacyRaw = await EncryptedStorage.getItem(LEGACY_CAPTURE_COUNT_KEY);
      const legacyCount = Number(legacyRaw);
      const migratedUsed =
        Number.isFinite(legacyCount) && legacyCount > 0
          ? Math.min(Math.floor(legacyCount), cfg.ai.limit)
          : 0;
      const seeded: StoredAiCreditState = {
        used: migratedUsed,
        periodKey: cfg.ai.resetPeriod === 'daily' ? getLocalDateKey() : null
      };

      await Promise.allSettled([
        EncryptedStorage.setItem(AI_CREDIT_STATE_KEY, JSON.stringify(seeded)),
        EncryptedStorage.removeItem(LEGACY_CAPTURE_COUNT_KEY),
        EncryptedStorage.removeItem(LEGACY_POSE_MATCH_COUNT_KEY),
        EncryptedStorage.removeItem(LEGACY_USED_AI_TOOLS_KEY),
        EncryptedStorage.removeItem(LEGACY_USED_RECIPES_KEY)
      ]);

      return seeded;
    } catch {
      return {
        used: 0,
        periodKey: cfg.ai.resetPeriod === 'daily' ? getLocalDateKey() : null
      };
    }
  }

  private async loadNonAiCreditState(cfg: LockRemoteConfig): Promise<StoredNonAiCreditState> {
    const defaultPeriodKey = cfg.nonAi.resetPeriod === 'daily' ? getLocalDateKey() : null;
    try {
      const raw = await EncryptedStorage.getItem(NON_AI_CREDIT_STATE_KEY);
      if (!raw) {
        return { sharedUsed: 0, filmUsed: 0, poseUsed: 0, periodKey: defaultPeriodKey };
      }
      const parsed = JSON.parse(raw) as Partial<StoredNonAiCreditState> | null;
      return {
        sharedUsed: Math.min(clampNonNegativeInt(parsed?.sharedUsed), cfg.nonAi.limit),
        filmUsed: Math.min(clampNonNegativeInt(parsed?.filmUsed), cfg.nonAi.film.limit),
        poseUsed: Math.min(clampNonNegativeInt(parsed?.poseUsed), cfg.nonAi.pose.limit),
        periodKey: typeof parsed?.periodKey === 'string' ? parsed.periodKey : defaultPeriodKey
      };
    } catch {
      return { sharedUsed: 0, filmUsed: 0, poseUsed: 0, periodKey: defaultPeriodKey };
    }
  }

  private async verifyEntitlements(): Promise<{
    ok: boolean;
    isPremium: boolean;
    activeEntitlements: PurchaseTransaction[];
  }> {
    try {
      const startedAt = Date.now();
      const pending = PurchaseService.verify();
      const result = await withTimeout(pending, VERIFY_TIMEOUT_MS).catch(error => {
        // StoreKit can leave verify() pending for minutes; still honour a late answer.
        void pending.then(
          late => {
            if (late.isPremium) {
              this.applyEntitlements(late.activeEntitlements ?? []);
            } else if (this.lastVerifiedPurchaseAt < startedAt) {
              // Skipped after a newer purchase, which this answer may predate.
              this.setState(FREE_ENTITLEMENT);
              this.saveEntitlement(FREE_ENTITLEMENT);
              this.syncUserProperties();
            }
          },
          () => undefined
        );
        throw error;
      });
      return {
        ok: true,
        isPremium: result.isPremium,
        activeEntitlements: result.activeEntitlements ?? []
      };
    } catch (error) {
      console.warn('[UserManager] entitlement check failed', error);
      return { ok: false, isPremium: this.state.isPremium, activeEntitlements: [] };
    }
  }

  private setState(next: Partial<UserAccessState>): void {
    this.state = { ...this.state, ...next };
    this.listeners.forEach(listener => listener(this.state));
  }
}

export const UserManager = new ShotCoachUserManager();
