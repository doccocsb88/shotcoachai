import { Platform } from 'react-native';

import { type LegalDocumentKey } from '../../constants/legal';
import { t as globalT, type TranslateFn } from '../../i18n';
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

export function getPurchaseHudSteps(t: TranslateFn): readonly OpticalApertureStepSpec[] {
  return [
    {
      id: 1,
      label: Platform.OS === 'ios' ? t('paywall.hudConnectIos') : t('paywall.hudConnectAndroid'),
      activeTag: 'SYNC'
    },
    { id: 2, label: t('paywall.hudVerifySub'), activeTag: 'AUTH' },
    { id: 3, label: t('paywall.hudUnlockPro'), activeTag: 'PRO' }
  ];
}

export function getRestoreHudSteps(t: TranslateFn): readonly OpticalApertureStepSpec[] {
  return [
    { id: 1, label: t('paywall.hudCheckReceipts'), activeTag: 'SCAN' },
    { id: 2, label: t('paywall.hudVerifyEnt'), activeTag: 'AUTH' },
    { id: 3, label: t('paywall.hudSyncPro'), activeTag: 'SYNC' }
  ];
}

export function getProBenefits(t: TranslateFn): string[] {
  return [
    t('paywall.benefit1'),
    t('paywall.benefit2'),
    t('paywall.benefit3', { count: PHOTO_RECIPES.length }),
    t('paywall.benefit4')
  ];
}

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

export function periodSuffix(
  unit: 'week' | 'month' | 'year' | null,
  t: TranslateFn = globalT
): string {
  if (unit === 'week') return t('paywall.period.week');
  if (unit === 'month') return t('paywall.period.month');
  if (unit === 'year') return t('paywall.period.year');
  return '';
}

export function formatCurrencyAmount(
  amount: number,
  currencyCode: string,
  referenceDisplayPrice?: string,
  intlLocale?: string
): string | null {
  if (referenceDisplayPrice) {
    const match = /^([^\d\s.,-]+)\s*\d[\d,]*\.\d{2}$/.exec(referenceDisplayPrice.trim());
    if (match) {
      return `${match[1]}${amount.toFixed(2)}`;
    }
  }
  try {
    return new Intl.NumberFormat(intlLocale, {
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
  weeklyRefPrice: WeeklyPriceReference | null,
  t: TranslateFn = globalT,
  intlLocale?: string
): DisplayPlan {
  if (isLifetimeProduct(product)) {
    return {
      product,
      description: t('paywall.plan.lifetimeDesc')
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
      product.displayPrice,
      intlLocale
    );
    if (formattedMonthly) {
      subPriceLabel = `${formattedMonthly}${t('paywall.period.month')}`;
    }
  }

  let badge: string | undefined;
  let savingsBadge: string | undefined;
  if (hasTrial && trialDays > 0) {
    badge = t('paywall.plan.trialBadge', { days: trialDays });
    if (periodUnit === 'year' && savePercent) {
      savingsBadge = t('paywall.plan.saveBadge', { pct: savePercent });
    }
  } else if (periodUnit === 'year') {
    badge = savePercent ? t('paywall.plan.saveBadge', { pct: savePercent }) : t('paywall.plan.bestValue');
  } else if (periodUnit === 'month' && savePercent) {
    badge = t('paywall.plan.saveBadge', { pct: savePercent });
  }

  if (hasTrial && trialDays > 0 && periodUnit) {
    return {
      product,
      badge,
      savingsBadge,
      subPriceLabel,
      description: t('paywall.plan.renewsTrial', {
        price: product.displayPrice,
        unit: t(`paywall.unit.${periodUnit}` as const)
      })
    };
  }
  if (periodUnit) {
    return {
      product,
      badge,
      savingsBadge,
      subPriceLabel,
      description: t('paywall.plan.renewsPeriod', {
        unit: t(`paywall.unit.${periodUnit}` as const)
      })
    };
  }
  return {
    product,
    badge,
    savingsBadge,
    subPriceLabel,
    description: product.description || t('paywall.plan.renewsGeneric', { price: product.displayPrice })
  };
}

export function buildBillingReassurance(
  plan: DisplayPlan | undefined,
  t: TranslateFn = globalT
): string {
  if (!plan) {
    return t('paywall.reassure.default');
  }
  if (isLifetimeProduct(plan.product)) {
    return t('paywall.reassure.lifetime');
  }
  const hasTrial = isTrialProduct(plan.product);
  const trialDays = getTrialDays(plan.product);
  const unit = resolveBillingPeriodUnit(plan.product);
  if (hasTrial && trialDays > 0 && unit) {
    return t('paywall.reassure.trial', {
      days: trialDays,
      price: plan.product.displayPrice,
      unit: t(`paywall.unit.${unit}` as const)
    });
  }
  if (unit) {
    const storeLabel = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
    return t('paywall.reassure.period', {
      price: plan.product.displayPrice,
      unit: t(`paywall.unit.${unit}` as const),
      store: storeLabel
    });
  }
  return t('paywall.reassure.default');
}
