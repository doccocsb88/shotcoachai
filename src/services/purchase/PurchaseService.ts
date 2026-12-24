import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export const PRODUCT_ID_PREFIX = 'co.q7labs.shotcoachai.';

export type DefaultPurchaseProductId =
  | 'co.q7labs.shotcoachai.weekly1'
  | 'co.q7labs.shotcoachai.monthlytrial1'
  | 'co.q7labs.shotcoachai.lifetime1'
  | 'co.q7labs.shotcoachai.weekly2'
  | 'co.q7labs.shotcoachai.monthly2'
  | 'co.q7labs.shotcoachai.yearly1';

export type PurchaseProductId = DefaultPurchaseProductId | (string & {});

export function normalizePurchaseProductId(rawId: string): PurchaseProductId | null {
  const trimmed = rawId.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.includes('.') ? trimmed : `${PRODUCT_ID_PREFIX}${trimmed}`;
}

export type PurchaseStore = 'google_play' | 'app_store';
export type PurchaseProductType = 'subs' | 'inapp';
export type BillingStage =
  | 'connect'
  | 'query_subs'
  | 'query_inapp'
  | 'launch'
  | 'purchase'
  | 'verify'
  | 'restore'
  | 'ack'
  | 'manage'
  | 'unknown';

export type PurchaseProduct = {
  id: PurchaseProductId;
  displayName: string;
  description: string;
  displayPrice: string;
  priceAmount?: number;
  currencyCode?: string;
  type: string;
  store?: PurchaseStore;
  productType?: PurchaseProductType;
  hasFreeTrial?: boolean;
  trialDays?: number;
  billingPeriod?: string;
  basePlanId?: string;
  offerId?: string;
  offerToken?: string;
};

export type PurchaseTransaction = {
  id: string;
  originalId: string;
  productId: PurchaseProductId;
  purchaseDate: string;
  expirationDate?: string;
  revocationDate?: string;
  environment: string;
  ownershipType: string;
  store?: PurchaseStore;
  acknowledged?: boolean;
  autoRenewing?: boolean;
  purchaseState?: 'purchased' | 'pending' | 'unspecified';
  purchaseToken?: string;
};

export type PurchaseResult = {
  status:
    | 'purchased'
    | 'cancelled'
    | 'pending'
    | 'already_owned'
    | 'renewed'
    | 'revoked'
    | 'unknown';
  billingCode?: string;
  acknowledged?: boolean;
  ackBillingCode?: string;
  transaction?: PurchaseTransaction;
  activeEntitlements?: PurchaseTransaction[];
};

export type RestoreResult = {
  status: 'restored';
  billingCode?: string;
  activeEntitlements: PurchaseTransaction[];
};

export type VerifyResult = {
  isPremium: boolean;
  billingCode?: string;
  activeEntitlements: PurchaseTransaction[];
};

type NativePurchaseModule = {
  getProducts: (productIds?: PurchaseProductId[]) => Promise<PurchaseProduct[]>;
  purchase: (productId: PurchaseProductId) => Promise<PurchaseResult>;
  restore: () => Promise<RestoreResult>;
  verify: () => Promise<VerifyResult>;
  manageSubscriptions: () => Promise<{ status: 'opened' }>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
};

const PURCHASE_UPDATED_EVENT = 'ShotCoachPurchaseUpdated';

const nativeModule = NativeModules.PurchaseModule as NativePurchaseModule | undefined;
const isAvailable = !!nativeModule;
const purchaseEmitter =
  (Platform.OS === 'ios' || Platform.OS === 'android') && nativeModule
    ? new NativeEventEmitter(nativeModule as never)
    : null;

function requireNativePurchaseModule(): NativePurchaseModule {
  if (!isAvailable) {
    throw new Error('PurchaseService is not available on this platform.');
  }

  return nativeModule!;
}

const VALID_STAGES = new Set<BillingStage>([
  'connect',
  'query_subs',
  'query_inapp',
  'launch',
  'purchase',
  'verify',
  'restore',
  'ack',
  'manage',
  'unknown'
]);

const IOS_ERROR_STAGE_MAP: Record<string, { stage: BillingStage; code: string }> = {
  purchase_products_failed: { stage: 'query_subs', code: 'STOREKIT_PRODUCTS_FAILED' },
  purchase_failed: { stage: 'purchase', code: 'STOREKIT_PURCHASE_FAILED' },
  purchase_restore_failed: { stage: 'restore', code: 'STOREKIT_RESTORE_FAILED' },
  purchase_verify_failed: { stage: 'verify', code: 'STOREKIT_VERIFY_FAILED' },
  purchase_manage_unavailable: { stage: 'manage', code: 'STOREKIT_MANAGE_UNAVAILABLE' }
};

export function parseBillingError(error: unknown): {
  billingStage: BillingStage;
  billingCode: string;
  message: string;
} {
  const message = error instanceof Error ? error.message : 'unknown_error';
  const rawCode =
    error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';

  if (rawCode.startsWith('billing_')) {
    const colonIdx = rawCode.indexOf(':');
    const stageCandidate = (colonIdx >= 0 ? rawCode.slice(8, colonIdx) : rawCode.slice(8)) as BillingStage;
    const billingStage: BillingStage = VALID_STAGES.has(stageCandidate) ? stageCandidate : 'unknown';
    const billingCode = colonIdx >= 0 ? rawCode.slice(colonIdx + 1) || 'ERROR' : 'ERROR';
    return { billingStage, billingCode, message };
  }

  if (rawCode && rawCode in IOS_ERROR_STAGE_MAP) {
    const mapped = IOS_ERROR_STAGE_MAP[rawCode];
    return { billingStage: mapped.stage, billingCode: mapped.code, message };
  }

  return {
    billingStage: 'unknown',
    billingCode: rawCode ? rawCode.toUpperCase().slice(0, 40) : 'UNKNOWN_ERROR',
    message
  };
}

export const purchaseProductIds: PurchaseProductId[] = [
  'co.q7labs.shotcoachai.yearly1',
  'co.q7labs.shotcoachai.monthly2',
  'co.q7labs.shotcoachai.weekly2'
];

let prewarmInFlight: Promise<void> | null = null;

let purchaseInFlight: Promise<PurchaseResult> | null = null;
let restoreInFlight: Promise<RestoreResult> | null = null;

export const PurchaseService = {
  /** Whether in-app purchases are available on the current platform. */
  isAvailable,

  prewarmProducts(productIds?: PurchaseProductId[]): void {
    if (Platform.OS !== 'android' || !isAvailable || prewarmInFlight) {
      return;
    }
    prewarmInFlight = this.getProducts(productIds)
      .then(
        () => undefined,
        () => undefined
      )
      .finally(() => {
        prewarmInFlight = null;
      });
  },

  getProducts(productIds?: PurchaseProductId[]): Promise<PurchaseProduct[]> {
    if (!isAvailable) return Promise.resolve([]);
    const targetIds = productIds && productIds.length > 0 ? productIds : purchaseProductIds;
    return requireNativePurchaseModule().getProducts(targetIds);
  },

  purchase(productId: PurchaseProductId): Promise<PurchaseResult> {
    if (purchaseInFlight) {
      return purchaseInFlight;
    }
    const promise = requireNativePurchaseModule().purchase(productId);
    purchaseInFlight = promise;
    return promise.finally(() => {
      if (purchaseInFlight === promise) {
        purchaseInFlight = null;
      }
    });
  },

  restore(): Promise<RestoreResult> {
    if (!isAvailable) return Promise.resolve({ status: 'restored' as const, activeEntitlements: [] });
    if (restoreInFlight) {
      return restoreInFlight;
    }
    const promise = requireNativePurchaseModule().restore();
    restoreInFlight = promise;
    return promise.finally(() => {
      if (restoreInFlight === promise) {
        restoreInFlight = null;
      }
    });
  },

  verify(): Promise<VerifyResult> {
    if (!isAvailable) return Promise.resolve({ isPremium: false, activeEntitlements: [] });
    return requireNativePurchaseModule().verify();
  },

  manageSubscriptions(): Promise<{ status: 'opened' }> {
    return requireNativePurchaseModule().manageSubscriptions();
  },

  subscribeToPurchaseUpdates(listener: (event: PurchaseResult) => void): () => void {
    if (!purchaseEmitter) {
      return () => {};
    }
    const sub = purchaseEmitter.addListener(PURCHASE_UPDATED_EVENT, listener);
    return () => {
      sub.remove();
    };
  }
};
