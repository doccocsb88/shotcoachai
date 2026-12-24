import { Platform } from 'react-native';

import { type LegalDocumentKey } from '../../constants/legal';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import {
  type PurchaseProduct,
  type PurchaseProductId
} from '../../services/purchase/PurchaseService';
import { getTrialDays, isTrialProduct } from '../../services/tracking/trackingCommerce';
import {
  type PaywallDismissMethod,
  type PaywallSource
} from '../../services/tracking/TrackingManager';
import { type OpticalApertureStepSpec } from '../camera/OpticalApertureLoadingHud';

export type PaywallType = 'Store' | 'DirectStore';

export interface PaywallScreenProps {
  onBack: (dismissMethod?: PaywallDismissMethod) => void;
  paywallType: PaywallType;
  paywallSource?: PaywallSource;
  triggerItemId?: string;
  source?: 'onboarding' | 'default';
  onStepBack?: () => void;
}

export type LegalDocument = {
  title: string;
  documentKey: LegalDocumentKey;
};

export type DisplayPlan = {
  product: PurchaseProduct;
  badge?: string;
  savingsBadge?: string;
  description: string;
  subPriceLabel?: string;
};

export type WeeklyPriceReference = {
  amount: number;
  currencyCode: string;
};

export const PURCHASE_HUD_STEPS: readonly OpticalApertureStepSpec[] = [
  {
    id: 1,
    label: Platform.OS === 'ios' ? 'Connect App Store' : 'Connect Google Play',
    activeTag: 'SYNC'
  },
  { id: 2, label: 'Verify Subscription', activeTag: 'AUTH' },
  { id: 3, label: 'Unlock Pro Studio', activeTag: 'PRO' }
];

export const RESTORE_HUD_STEPS: readonly OpticalApertureStepSpec[] = [
  { id: 1, label: 'Check Store Receipts', activeTag: 'SCAN' },
  { id: 2, label: 'Verify Entitlement', activeTag: 'AUTH' },
  { id: 3, label: 'Sync Pro Access', activeTag: 'SYNC' }
];

export const PRO_BENEFITS = [
  'Unlimited AI Photo Coach & angle guidance',
  '500+ live pose guides & camera silhouettes',
  `All ${PHOTO_RECIPES.length} film stocks & AI edit tools`,
  '100% ad-free studio experience'
];

export const FALLBACK_DEFAULT_PRODUCT_ID: PurchaseProductId = 'co.q7labs.shotcoachai.yearly1';

export function pickPreferredProductId(ids: PurchaseProductId[]): PurchaseProductId {
  return (
    ids.find(id => id === FALLBACK_DEFAULT_PRODUCT_ID) ??
    ids.find(id => {
      const lower = id.toLowerCase();
      return lower.includes('yearly') || lower.includes('annual') || lower.includes('year');
    }) ??
    ids.find(id => id.toLowerCase().includes('trial')) ??
    ids[0] ??
    FALLBACK_DEFAULT_PRODUCT_ID
  );
}

export function resolveBillingPeriodUnit(product: PurchaseProduct): 'week' | 'month' | 'year' | null {
  const period = product.billingPeriod?.toUpperCase() ?? '';
  if (period.endsWith('W')) return 'week';
  if (period.endsWith('M')) return 'month';
  if (period.endsWith('Y')) return 'year';

  const idLower = product.id.toLowerCase();
  if (idLower.includes('weekly') || idLower.includes('week')) return 'week';
  if (idLower.includes('monthly') || idLower.includes('month')) return 'month';
  if (idLower.includes('yearly') || idLower.includes('annual') || idLower.includes('year')) {
    return 'year';
  }
  return null;
}

export function periodSuffix(unit: 'week' | 'month' | 'year' | null): string {
  if (unit === 'week') return '/wk';
  if (unit === 'month') return '/mo';
  if (unit === 'year') return '/yr';
  return '';
}

export function formatCurrencyAmount(
  amount: number,
  currencyCode: string,
  referenceDisplayPrice?: string
): string | null {
  if (referenceDisplayPrice) {
    const match = /^([^\d\s.,-]+)\s*\d[\d,]*\.\d{2}$/.exec(referenceDisplayPrice.trim());
    if (match) {
      return `${match[1]}${amount.toFixed(2)}`;
    }
  }
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: amount < 10 ? 2 : undefined,
      maximumFractionDigits: amount < 10 ? 2 : undefined
    }).format(amount);
  } catch {
    return null;
  }
}

export function formatPlanTitle(displayName: string): string {
  return displayName.replace(/^ShotCoach Pro\s+/i, '');
}

export function isLifetimeProduct(product: PurchaseProduct): boolean {
  return (
    product.id === 'co.q7labs.shotcoachai.lifetime1' ||
    product.productType === 'inapp' ||
    product.id.toLowerCase().includes('lifetime')
  );
}

export function buildDisplayPlan(
  product: PurchaseProduct,
  weeklyRefPrice: WeeklyPriceReference | null
): DisplayPlan {
  if (isLifetimeProduct(product)) {
    return {
      product,
      description: 'One-time payment · Full access forever'
    };
  }

  const hasTrial = isTrialProduct(product);
  const trialDays = getTrialDays(product);
  const periodUnit = resolveBillingPeriodUnit(product);

  let savePercent: number | null = null;
  if (
    weeklyRefPrice &&
    typeof product.priceAmount === 'number' &&
    Number.isFinite(product.priceAmount) &&
    product.priceAmount > 0 &&
    product.currencyCode &&
    product.currencyCode === weeklyRefPrice.currencyCode &&
    (periodUnit === 'year' || periodUnit === 'month')
  ) {
    const weeklyEquivalent =
      periodUnit === 'year' ? product.priceAmount / 52 : product.priceAmount / (52 / 12);
    const pct = Math.round((1 - weeklyEquivalent / weeklyRefPrice.amount) * 100);
    if (pct >= 15 && pct < 100) {
      savePercent = pct;
    }
  }

  let subPriceLabel: string | undefined;
  if (
    periodUnit === 'year' &&
    typeof product.priceAmount === 'number' &&
    Number.isFinite(product.priceAmount) &&
    product.priceAmount > 0 &&
    product.currencyCode
  ) {
    const formattedMonthly = formatCurrencyAmount(
      product.priceAmount / 12,
      product.currencyCode,
      product.displayPrice
    );
    if (formattedMonthly) {
      subPriceLabel = `${formattedMonthly}/mo`;
    }
  }

  let badge: string | undefined;
  let savingsBadge: string | undefined;
  if (hasTrial && trialDays > 0) {
    badge = `${trialDays}-DAY FREE TRIAL`;
    if (periodUnit === 'year' && savePercent) {
      savingsBadge = `SAVE ${savePercent}%`;
    }
  } else if (periodUnit === 'year') {
    badge = savePercent ? `SAVE ${savePercent}%` : 'BEST VALUE';
  } else if (periodUnit === 'month' && savePercent) {
    badge = `SAVE ${savePercent}%`;
  }

  if (hasTrial && trialDays > 0 && periodUnit) {
    return {
      product,
      badge,
      savingsBadge,
      subPriceLabel,
      description: `Renews at ${product.displayPrice}/${periodUnit} after trial`
    };
  }
  if (periodUnit) {
    return {
      product,
      badge,
      savingsBadge,
      subPriceLabel,
      description: `Renews every ${periodUnit} · Cancel anytime`
    };
  }
  return {
    product,
    badge,
    savingsBadge,
    subPriceLabel,
    description: product.description || `Renews at ${product.displayPrice}`
  };
}

export function buildBillingReassurance(plan: DisplayPlan | undefined): string {
  if (!plan) {
    return 'Cancel anytime. No hidden fees.';
  }
  if (isLifetimeProduct(plan.product)) {
    return 'One-time purchase. Full ShotCoach Pro access forever.';
  }
  const hasTrial = isTrialProduct(plan.product);
  const trialDays = getTrialDays(plan.product);
  const unit = resolveBillingPeriodUnit(plan.product);
  if (hasTrial && trialDays > 0 && unit) {
    return `Free for ${trialDays} days, then ${plan.product.displayPrice}/${unit}. Cancel anytime.`;
  }
  if (unit) {
    const storeLabel = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
    return `Billed ${plan.product.displayPrice}/${unit}. Cancel anytime in ${storeLabel}.`;
  }
  return 'Cancel anytime. No hidden fees.';
}
