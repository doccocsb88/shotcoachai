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
  getFreePoseMatchLimit,
  isDebugUsageEnvironment
} from './usageLimits';

const FREE_SUGGESTION_INDEX = 0;
const CAPTURE_COUNT_KEY = '@shotcoach/free_capture_count';
const POSE_MATCH_COUNT_KEY = '@shotcoach/free_pose_match_count';
const USED_AI_TOOLS_KEY = '@shotcoach/used_ai_tools';
const USED_RECIPES_KEY = '@shotcoach/used_recipes';

export type UserAccessState = {
  isPremium: boolean;
  activePlanId: ActivePlanId;
  subscriptionStatus: SubscriptionStatus;
  freeCaptureCount: number;
  freeCaptureLimit: number;
  freePoseMatchCount: number;
  freePoseMatchLimit: number;
  usedAiTools: string[];
  usedRecipes: string[];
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
    freePoseMatchCount: 0,
    freePoseMatchLimit: getFreePoseMatchLimit(),
    usedAiTools: [],
    usedRecipes: []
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
    const [freeCaptureCount, freePoseMatchCount, verification, usedAiTools, usedRecipes] =
      await Promise.all([
        this.loadFreeCaptureCount(),
        this.loadFreePoseMatchCount(),
        this.verifyEntitlements(),
        this.loadUsedItems(USED_AI_TOOLS_KEY),
        this.loadUsedItems(USED_RECIPES_KEY)
      ]);

    const { activePlanId, subscriptionStatus } = derivePlanAndStatus(
      verification.isPremium,
      verification.activeEntitlements
    );

    this.setState({
      freeCaptureCount,
      freePoseMatchCount,
      isPremium: verification.isPremium,
      activePlanId,
      subscriptionStatus,
      usedAiTools,
      usedRecipes,
      freeCaptureLimit: getFreeCaptureLimit(),
      freePoseMatchLimit: getFreePoseMatchLimit()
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

  canStartPoseMatch(): boolean {
    const freePoseMatchLimit = getFreePoseMatchLimit();
    return this.state.isPremium || this.state.freePoseMatchCount < freePoseMatchLimit;
  }

  remainingFreePoseMatches(): number {
    if (this.state.isPremium) {
      return Number.POSITIVE_INFINITY;
    }
    const freePoseMatchLimit = getFreePoseMatchLimit();
    return Math.max(0, freePoseMatchLimit - this.state.freePoseMatchCount);
  }

  async trackPoseMatchUsed(): Promise<UserAccessState> {
    if (this.state.isPremium) {
      return this.state;
    }

    const freePoseMatchLimit = getFreePoseMatchLimit();
    const nextCount = Math.min(this.state.freePoseMatchCount + 1, freePoseMatchLimit);
    await EncryptedStorage.setItem(POSE_MATCH_COUNT_KEY, String(nextCount));
    this.setState({ freePoseMatchCount: nextCount, freePoseMatchLimit });
    return this.state;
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

  async resetCredits(): Promise<UserAccessState> {
    await Promise.allSettled([
      EncryptedStorage.removeItem(CAPTURE_COUNT_KEY),
      EncryptedStorage.removeItem(POSE_MATCH_COUNT_KEY),
      EncryptedStorage.removeItem(USED_AI_TOOLS_KEY),
      EncryptedStorage.removeItem(USED_RECIPES_KEY)
    ]);
    this.setState({
      freeCaptureCount: 0,
      freeCaptureLimit: getFreeCaptureLimit(),
      freePoseMatchCount: 0,
      freePoseMatchLimit: getFreePoseMatchLimit(),
      usedAiTools: [],
      usedRecipes: []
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

  private async loadFreeCaptureCount(): Promise<number> {
    const raw = await EncryptedStorage.getItem(CAPTURE_COUNT_KEY);
    const value = Number(raw);
    const freeCaptureLimit = getFreeCaptureLimit();
    return Number.isFinite(value) ? Math.max(0, Math.min(value, freeCaptureLimit)) : 0;
  }

  private async loadFreePoseMatchCount(): Promise<number> {
    const raw = await EncryptedStorage.getItem(POSE_MATCH_COUNT_KEY);
    const value = Number(raw);
    const freePoseMatchLimit = getFreePoseMatchLimit();
    return Number.isFinite(value) ? Math.max(0, Math.min(value, freePoseMatchLimit)) : 0;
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
