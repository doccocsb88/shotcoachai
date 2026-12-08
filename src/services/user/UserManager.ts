import EncryptedStorage from 'react-native-encrypted-storage';

import {
  PurchaseProductId,
  PurchaseService,
  PurchaseTransaction
} from '../purchase/PurchaseService';
import { isPremiumRecipe } from '../photo-recipes/photoRecipeLibrary';
import {
  consumePendingPurchaseProduct,
  productPlanVariant
} from '../tracking/trackingCommerce';
import { TrackingManager } from '../tracking/TrackingManager';
import { ActivePlanId, SubscriptionStatus } from '../tracking/trackingTypes';
import {
  getFreeCaptureLimit,
  getFreePhotoRecipeCount,
  getFreePoseLimit,
  getFreeReposeLimit,
  isDebugUsageEnvironment
} from './usageLimits';

const FREE_SUGGESTION_INDEX = 0;
const CAPTURE_COUNT_KEY = '@shotcoach/free_capture_count';
const FREE_REPOSE_COUNT_KEY = '@shotcoach/free_repose_count';
const USED_AI_TOOLS_KEY = '@shotcoach/used_ai_tools';
const USED_RECIPES_KEY = '@shotcoach/used_recipes';
const USED_POSES_KEY = '@shotcoach/used_poses';

export type UserAccessState = {
  isPremium: boolean;
  activePlanId: ActivePlanId;
  subscriptionStatus: SubscriptionStatus;
  freeCaptureCount: number;
  freeCaptureLimit: number;
  freeReposeCount: number;
  freeReposeLimit: number;
  usedAiTools: string[];
  usedRecipes: string[];
  usedPoses: string[];
  freePoseLimit: number;
};

type Listener = (state: UserAccessState) => void;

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

  const monthlyTrial = entitlements.find(
    item => productPlanVariant(item.productId) === 'monthly_trial'
  );
  if (monthlyTrial) {
    return { activePlanId: 'monthly_trial', subscriptionStatus: 'pro_sub' };
  }

  const weekly = entitlements.find(item => productPlanVariant(item.productId) === 'weekly');
  if (weekly) {
    return { activePlanId: 'weekly', subscriptionStatus: 'pro_sub' };
  }

  return { activePlanId: 'none', subscriptionStatus: 'pro_sub' };
}

class ShotCoachUserManager {
  private state: UserAccessState = {
    isPremium: false,
    activePlanId: 'none',
    subscriptionStatus: 'free',
    freeCaptureCount: 0,
    freeCaptureLimit: getFreeCaptureLimit(),
    freeReposeCount: 0,
    freeReposeLimit: getFreeReposeLimit(),
    usedAiTools: [],
    usedRecipes: [],
    usedPoses: [],
    freePoseLimit: getFreePoseLimit()
  };

  private hydrated = false;
  private refreshPromise: Promise<UserAccessState> | null = null;
  private purchaseListenerRegistered = false;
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

  async refresh(): Promise<UserAccessState> {
    this.ensurePurchaseUpdateListener();
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.loadState();
    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  async ensureReady(): Promise<UserAccessState> {
    this.ensurePurchaseUpdateListener();
    if (this.hydrated) {
      return this.state;
    }
    return this.refresh();
  }

  private ensurePurchaseUpdateListener(): void {
    if (this.purchaseListenerRegistered) return;
    this.purchaseListenerRegistered = true;

    PurchaseService.subscribeToPurchaseUpdates(event => {
      if (event.status !== 'purchased' || !event.transaction) {
        return;
      }
      const transaction = event.transaction;
      const entitlements = event.activeEntitlements ?? [transaction];
      const { activePlanId, subscriptionStatus } = derivePlanAndStatus(true, entitlements);
      this.setState({ isPremium: true, activePlanId, subscriptionStatus });
      this.syncUserProperties();
      void TrackingManager.paywall.deferredPurchaseCompleted(transaction, undefined, event);
    });
  }

  private async loadState(): Promise<UserAccessState> {
    const [freeCaptureCount, freeReposeCount, verification, usedAiTools, usedRecipes, usedPoses] = await Promise.all([
      this.loadBoundedCount(CAPTURE_COUNT_KEY, getFreeCaptureLimit()),
      this.loadBoundedCount(FREE_REPOSE_COUNT_KEY, getFreeReposeLimit()),
      this.verifyEntitlements(),
      this.loadUsedItems(USED_AI_TOOLS_KEY),
      this.loadUsedItems(USED_RECIPES_KEY),
      this.loadUsedItems(USED_POSES_KEY)
    ]);

    const { activePlanId, subscriptionStatus } = derivePlanAndStatus(
      verification.isPremium,
      verification.activeEntitlements
    );

    this.setState({
      freeCaptureCount,
      freeReposeCount,
      isPremium: verification.isPremium,
      activePlanId,
      subscriptionStatus,
      usedAiTools,
      usedRecipes,
      usedPoses,
      freeCaptureLimit: getFreeCaptureLimit(),
      freeReposeLimit: getFreeReposeLimit(),
      freePoseLimit: getFreePoseLimit()
    });
    this.syncUserProperties();

    // Only emit deferred purchase if this product was explicitly marked pending locally
    for (const entitlement of verification.activeEntitlements) {
      const wasPending = await consumePendingPurchaseProduct(entitlement.productId);
      if (wasPending) {
        void TrackingManager.paywall.deferredPurchaseCompleted(entitlement);
      }
    }

    if (isDebugUsageEnvironment()) {
      console.log('[ShotCoach][Usage] debug limits active', {
        freeCaptureLimit: getFreeCaptureLimit(),
        freePhotoRecipeCount: getFreePhotoRecipeCount(),
        freeCaptureCount
      });
    }
    this.hydrated = true;
    return this.state;
  }

  canStartCapture(): boolean {
    const freeCaptureLimit = getFreeCaptureLimit();
    return this.state.isPremium || this.state.freeCaptureCount < freeCaptureLimit;
  }

  async trackCaptureStarted(): Promise<UserAccessState> {
    if (this.state.isPremium) {
      return this.state;
    }

    const freeCaptureLimit = getFreeCaptureLimit();
    const nextCount = Math.min(this.state.freeCaptureCount + 1, freeCaptureLimit);
    await EncryptedStorage.setItem(CAPTURE_COUNT_KEY, String(nextCount));
    this.setState({ freeCaptureCount: nextCount, freeCaptureLimit });
    this.syncUserProperties();
    return this.state;
  }

  async trackCaptureCompleted(): Promise<UserAccessState> {
    return this.trackCaptureStarted();
  }

  canUseSuggestion(suggestionIndex: number): boolean {
    return this.state.isPremium || suggestionIndex === FREE_SUGGESTION_INDEX;
  }

  remainingFreeCaptures(): number {
    if (this.state.isPremium) {
      return Number.POSITIVE_INFINITY;
    }
    const freeCaptureLimit = getFreeCaptureLimit();
    return Math.max(0, freeCaptureLimit - this.state.freeCaptureCount);
  }

  async markPremiumActive(
    productId?: PurchaseProductId,
    transaction?: PurchaseTransaction
  ): Promise<UserAccessState> {
    const targetId = productId ?? transaction?.productId;
    const planVariant = targetId ? productPlanVariant(targetId) : 'unknown';
    const activePlanId: ActivePlanId =
      planVariant === 'weekly' || planVariant === 'monthly_trial' || planVariant === 'lifetime'
        ? planVariant
        : this.state.activePlanId;
    const subscriptionStatus: SubscriptionStatus =
      activePlanId === 'lifetime'
        ? 'pro_lifetime'
        : activePlanId === 'monthly_trial'
          ? 'trial'
          : 'pro_sub';

    this.setState({ isPremium: true, activePlanId, subscriptionStatus });
    this.syncUserProperties();
    return this.state;
  }

  canUseAiTool(toolId: string): boolean {
    return this.state.isPremium || !this.state.usedAiTools.includes(toolId);
  }

  async trackAiToolUsed(toolId: string): Promise<UserAccessState> {
    if (this.state.isPremium || this.state.usedAiTools.includes(toolId)) return this.state;
    const nextTools = [...this.state.usedAiTools, toolId];
    await EncryptedStorage.setItem(USED_AI_TOOLS_KEY, JSON.stringify(nextTools));
    this.setState({ usedAiTools: nextTools });
    return this.state;
  }

  canUseRecipe(recipeId: string): boolean {
    if (this.state.isPremium) {
      return true;
    }

    if (isPremiumRecipe(recipeId)) {
      return false;
    }

    return !this.state.usedRecipes.includes(recipeId);
  }

  async trackRecipeUsed(recipeId: string): Promise<UserAccessState> {
    if (isPremiumRecipe(recipeId) || this.state.isPremium || this.state.usedRecipes.includes(recipeId))
      return this.state;
    const nextRecipes = [...this.state.usedRecipes, recipeId];
    await EncryptedStorage.setItem(USED_RECIPES_KEY, JSON.stringify(nextRecipes));
    this.setState({ usedRecipes: nextRecipes });
    return this.state;
  }

  canUsePose(poseId: string): boolean {
    if (this.state.isPremium) {
      return true;
    }
    if (this.state.usedPoses.includes(poseId)) {
      return true;
    }
    return this.state.usedPoses.length < getFreePoseLimit();
  }

  remainingFreePoses(): number {
    if (this.state.isPremium) {
      return Number.POSITIVE_INFINITY;
    }
    return Math.max(0, getFreePoseLimit() - this.state.usedPoses.length);
  }

  async trackPoseUsed(poseId: string): Promise<UserAccessState> {
    if (this.state.isPremium || this.state.usedPoses.includes(poseId)) {
      return this.state;
    }
    const nextPoses = [...this.state.usedPoses, poseId];
    await EncryptedStorage.setItem(USED_POSES_KEY, JSON.stringify(nextPoses));
    this.setState({ usedPoses: nextPoses, freePoseLimit: getFreePoseLimit() });
    return this.state;
  }

  canUseAiRepose(): boolean {
    if (this.state.isPremium) {
      return true;
    }
    return this.state.freeReposeCount < getFreeReposeLimit() && this.canStartCapture();
  }

  remainingFreeReposes(): number {
    if (this.state.isPremium) {
      return Number.POSITIVE_INFINITY;
    }
    return Math.max(0, getFreeReposeLimit() - this.state.freeReposeCount);
  }

  async trackAiReposeUsed(): Promise<UserAccessState> {
    if (this.state.isPremium) {
      return this.state;
    }
    const freeReposeLimit = getFreeReposeLimit();
    const nextCount = Math.min(this.state.freeReposeCount + 1, freeReposeLimit);
    await EncryptedStorage.setItem(FREE_REPOSE_COUNT_KEY, String(nextCount));
    this.setState({ freeReposeCount: nextCount, freeReposeLimit });
    return this.state;
  }

  async resetCredits(): Promise<UserAccessState> {
    await Promise.allSettled([
      EncryptedStorage.removeItem(CAPTURE_COUNT_KEY),
      EncryptedStorage.removeItem(FREE_REPOSE_COUNT_KEY),
      EncryptedStorage.removeItem(USED_AI_TOOLS_KEY),
      EncryptedStorage.removeItem(USED_RECIPES_KEY),
      EncryptedStorage.removeItem(USED_POSES_KEY)
    ]);
    this.setState({
      freeCaptureCount: 0,
      freeCaptureLimit: getFreeCaptureLimit(),
      freeReposeCount: 0,
      freeReposeLimit: getFreeReposeLimit(),
      usedAiTools: [],
      usedRecipes: [],
      usedPoses: [],
      freePoseLimit: getFreePoseLimit()
    });
    this.syncUserProperties();
    return this.state;
  }

  private syncUserProperties(): void {
    void TrackingManager.identity.setUserProperties({
      subscription_status: this.state.subscriptionStatus,
      active_plan_id: this.state.activePlanId,
      free_captures_used: String(this.state.freeCaptureCount)
    });
  }

  private async loadBoundedCount(key: string, limit: number): Promise<number> {
    const raw = await EncryptedStorage.getItem(key);
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, Math.min(value, limit)) : 0;
  }

  private async verifyEntitlements(): Promise<{
    isPremium: boolean;
    activeEntitlements: PurchaseTransaction[];
  }> {
    try {
      const result = await PurchaseService.verify();
      return {
        isPremium: result.isPremium,
        activeEntitlements: result.activeEntitlements ?? []
      };
    } catch {
      return { isPremium: false, activeEntitlements: [] };
    }
  }

  private async loadUsedItems(key: string): Promise<string[]> {
    try {
      const raw = await EncryptedStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private setState(next: Partial<UserAccessState>): void {
    this.state = { ...this.state, ...next };
    this.listeners.forEach(listener => listener(this.state));
  }
}

export const UserManager = new ShotCoachUserManager();
