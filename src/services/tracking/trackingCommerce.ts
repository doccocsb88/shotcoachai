import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import {
  PurchaseProduct,
  PurchaseProductId,
  PurchaseResult,
  PurchaseStore,
  PurchaseTransaction
} from '../purchase/PurchaseService';
import { AnalyticsItem } from './firebaseTracking';
import { PlanVariant } from './trackingTypes';

const TRACKED_ORDERS_KEY = '@shotcoach/tracked_purchase_orders_v1';
const PENDING_PRODUCTS_KEY = '@shotcoach/pending_purchase_products_v1';
const MAX_TRACKED_ORDERS = 50;

export function storeAffiliation(): PurchaseStore {
  return Platform.OS === 'ios' ? 'app_store' : 'google_play';
}

export function productPlanVariant(productId: PurchaseProductId | string): PlanVariant {
  const lower = productId.toLowerCase();
  if (lower.includes('yearly') || lower.includes('annual') || lower.includes('year')) {
    return 'yearly';
  }
  if (lower.includes('weekly') || lower.includes('week')) return 'weekly';
  if (lower.includes('monthly') || lower.includes('month')) {
    return lower.includes('trial') ? 'monthly_trial' : 'monthly';
  }
  if (lower.includes('lifetime')) return 'lifetime';
  return 'unknown';
}

export function productItemCategory(product: Pick<PurchaseProduct, 'id' | 'productType'>): 'subscription' | 'one_time' {
  if (product.productType === 'inapp' || product.id.includes('lifetime')) {
    return 'one_time';
  }
  return 'subscription';
}

export function isTrialProduct(product: Pick<PurchaseProduct, 'id' | 'hasFreeTrial'>): boolean {
  if (typeof product.hasFreeTrial === 'boolean') {
    return product.hasFreeTrial;
  }
  return product.id.includes('trial');
}

export function getTrialDays(product: Pick<PurchaseProduct, 'id' | 'hasFreeTrial' | 'trialDays'>): number {
  if (typeof product.trialDays === 'number' && product.trialDays > 0) {
    return product.trialDays;
  }
  return isTrialProduct(product) ? 3 : 0;
}

export function purchaseItemFromProduct(product: PurchaseProduct): AnalyticsItem {
  return {
    item_id: product.id,
    item_name: product.displayName,
    item_category: productItemCategory(product),
    item_variant: productPlanVariant(product.id),
    price: isTrialProduct(product) ? 0 : (product.priceAmount ?? 0),
    quantity: 1
  };
}

export function viewItemListParams(
  products: PurchaseProduct[],
  paywallSource: string
): Record<string, unknown> {
  return {
    item_list_id: 'shotcoach_paywall',
    item_list_name: 'ShotCoach Paywall',
    paywall_source: paywallSource,
    store: storeAffiliation(),
    items: products.map(purchaseItemFromProduct)
  };
}

export function selectItemParams(
  product: PurchaseProduct,
  paywallSource: string
): Record<string, unknown> {
  return {
    item_list_id: 'shotcoach_paywall',
    item_list_name: 'ShotCoach Paywall',
    paywall_source: paywallSource,
    item_id: product.id,
    plan_variant: productPlanVariant(product.id),
    has_free_trial: isTrialProduct(product) ? 1 : 0,
    items: [purchaseItemFromProduct(product)]
  };
}

export function beginCheckoutParams(
  product: PurchaseProduct,
  paywallSource: string
): Record<string, unknown> {
  const trial = isTrialProduct(product);
  return {
    currency: product.currencyCode ?? 'USD',
    value: trial ? 0 : (product.priceAmount ?? 0),
    expected_value: product.priceAmount ?? 0,
    has_free_trial: trial ? 1 : 0,
    trial_days: getTrialDays(product),
    paywall_source: paywallSource,
    plan_variant: productPlanVariant(product.id),
    item_id: product.id,
    item_category: productItemCategory(product),
    ...(product.basePlanId ? { base_plan_id: product.basePlanId } : {}),
    ...(product.offerId ? { offer_id: product.offerId } : {}),
    store: product.store ?? storeAffiliation(),
    items: [purchaseItemFromProduct(product)]
  };
}

export function startTrialParams(
  product: PurchaseProduct,
  transaction: PurchaseTransaction | undefined,
  paywallSource: string,
  isDeferred: boolean
): Record<string, unknown> {
  return {
    ...(transaction?.id ? { transaction_id: transaction.id } : {}),
    affiliation: transaction?.store ?? product.store ?? storeAffiliation(),
    currency: product.currencyCode ?? 'USD',
    value: 0,
    expected_value: product.priceAmount ?? 0,
    trial_days: getTrialDays(product),
    product_id: product.id,
    plan_variant: productPlanVariant(product.id),
    item_category: productItemCategory(product),
    ...(product.basePlanId ? { base_plan_id: product.basePlanId } : {}),
    ...(product.offerId ? { offer_id: product.offerId } : {}),
    paywall_source: paywallSource,
    is_deferred: isDeferred ? 1 : 0,
    acknowledged: transaction?.acknowledged === false ? 0 : 1,
    items: [purchaseItemFromProduct(product)]
  };
}

export function paidPurchaseParams(
  product: PurchaseProduct,
  transaction: PurchaseTransaction | undefined,
  paywallSource: string,
  isDeferred: boolean
): Record<string, unknown> {
  return {
    ...(transaction?.id ? { transaction_id: transaction.id } : {}),
    affiliation: transaction?.store ?? product.store ?? storeAffiliation(),
    currency: product.currencyCode ?? 'USD',
    value: product.priceAmount ?? 0,
    product_id: product.id,
    plan_variant: productPlanVariant(product.id),
    item_category: productItemCategory(product),
    ...(product.basePlanId ? { base_plan_id: product.basePlanId } : {}),
    ...(product.offerId ? { offer_id: product.offerId } : {}),
    paywall_source: paywallSource,
    is_deferred: isDeferred ? 1 : 0,
    acknowledged: transaction?.acknowledged === false ? 0 : 1,
    items: [purchaseItemFromProduct(product)]
  };
}

export function fallbackProductFromTransaction(
  transaction: PurchaseTransaction,
  result?: PurchaseResult
): PurchaseProduct {
  const id = transaction.productId;
  const variant = productPlanVariant(id);
  const isLifetime = variant === 'lifetime';
  const isTrial = id.toLowerCase().includes('trial') || variant === 'yearly';
  const displayName = isLifetime
    ? 'Lifetime Pro'
    : variant === 'yearly'
      ? 'Yearly Pro'
      : variant === 'monthly' || variant === 'monthly_trial'
        ? 'Monthly Pro'
        : 'Weekly Pro';
  return {
    id,
    displayName,
    description: '',
    displayPrice: '',
    type: isLifetime ? 'nonConsumable' : 'autoRenewable',
    store: transaction.store ?? storeAffiliation(),
    productType: isLifetime ? 'inapp' : 'subs',
    hasFreeTrial: isTrial,
    trialDays: isTrial ? 3 : 0,
    ...(result?.transaction?.store ? { store: result.transaction.store } : {})
  };
}

async function readStringList(key: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

async function writeStringList(key: string, values: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Non-blocking storage fallback
  }
}

export async function hasTrackedOrder(orderId: string | undefined): Promise<boolean> {
  if (!orderId) return false;
  const orders = await readStringList(TRACKED_ORDERS_KEY);
  return orders.includes(orderId);
}

export async function markOrderTracked(orderId: string | undefined): Promise<void> {
  if (!orderId) return;
  const orders = await readStringList(TRACKED_ORDERS_KEY);
  if (orders.includes(orderId)) return;
  const next = [...orders, orderId].slice(-MAX_TRACKED_ORDERS);
  await writeStringList(TRACKED_ORDERS_KEY, next);
}

export async function markPendingPurchaseProduct(productId: PurchaseProductId): Promise<void> {
  const current = await readStringList(PENDING_PRODUCTS_KEY);
  if (current.includes(productId)) return;
  await writeStringList(PENDING_PRODUCTS_KEY, [...current, productId]);
}

export async function consumePendingPurchaseProduct(
  productId: PurchaseProductId
): Promise<boolean> {
  const current = await readStringList(PENDING_PRODUCTS_KEY);
  if (!current.includes(productId)) return false;
  await writeStringList(
    PENDING_PRODUCTS_KEY,
    current.filter(item => item !== productId)
  );
  return true;
}
