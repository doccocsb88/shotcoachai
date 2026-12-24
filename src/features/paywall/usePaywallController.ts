import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import { toSafeActionMessage } from '../../services/errors/appError';
import {
  type PaywallDesignVariant,
  RemoteConfigService
} from '../../services/firebase/remoteConfigService';
import {
  parseBillingError,
  type PurchaseProduct,
  type PurchaseProductId,
  PurchaseService,
  purchaseProductIds
} from '../../services/purchase/PurchaseService';
import { getTrialDays, isTrialProduct } from '../../services/tracking/trackingCommerce';
import {
  type PaywallSource,
  TrackingManager
} from '../../services/tracking/TrackingManager';
import { type UserAccessState, UserManager } from '../../services/user/UserManager';
import { triggerControlHaptic } from '../camera/cameraHaptics';
import {
  buildBillingReassurance,
  buildDisplayPlan,
  type DisplayPlan,
  FALLBACK_DEFAULT_PRODUCT_ID,
  type LegalDocument,
  type PaywallScreenProps,
  pickPreferredProductId,
  resolveBillingPeriodUnit,
  type WeeklyPriceReference
} from './paywallPlanUtils';

interface UsePaywallControllerParams extends PaywallScreenProps {
  design: PaywallDesignVariant;
}

export function usePaywallController({
  onBack,
  paywallType,
  paywallSource,
  triggerItemId,
  source = 'default',
  design
}: UsePaywallControllerParams) {
  const { prefHaptic, showToast } = useV3Theme();

  const isMountedRef = useRef(true);
  const actionInFlightRef = useRef(false);
  const loadRequestIdRef = useRef(0);
  const impressionTrackedRef = useRef(false);

  const paywallConfig = useMemo(() => RemoteConfigService.getPaywallConfig(), []);
  const configuredProductIds = useMemo(() => RemoteConfigService.getPaywallProductIds(), []);

  const [activeProductIds, setActiveProductIds] =
    useState<PurchaseProductId[]>(configuredProductIds);
  const [products, setProducts] = useState<PurchaseProduct[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [storeUnavailableMessage, setStoreUnavailableMessage] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<PurchaseProductId>(() =>
    pickPreferredProductId(configuredProductIds)
  );
  const [busyProductId, setBusyProductId] = useState<PurchaseProductId | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [legalDocument, setLegalDocument] = useState<LegalDocument | null>(null);
  const [accessState, setAccessState] = useState<UserAccessState>(() => UserManager.getState());

  useEffect(() => UserManager.subscribe(setAccessState), []);

  const loadStoreProducts = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setProductsLoaded(false);
    setStoreUnavailableMessage(null);

    const loadStartMs = Date.now();
    const shouldFallbackToDefaults =
      configuredProductIds.join(',') !== purchaseProductIds.join(',');

    try {
      let resolvedProducts = await PurchaseService.getProducts(configuredProductIds);
      let resolvedIds = configuredProductIds;

      if (resolvedProducts.length === 0 && shouldFallbackToDefaults) {
        const fallbackProducts = await PurchaseService.getProducts(purchaseProductIds);
        if (fallbackProducts.length > 0) {
          resolvedProducts = fallbackProducts;
          resolvedIds = purchaseProductIds;
        }
      }

      void TrackingManager.paywall.productsLoaded(resolvedProducts, Date.now() - loadStartMs);
      if (!isMountedRef.current || requestId !== loadRequestIdRef.current) return;

      setActiveProductIds(resolvedIds);
      setProducts(resolvedProducts);
      setProductsLoaded(true);
      setStoreUnavailableMessage(
        resolvedProducts.length === 0
          ? !__DEV__
            ? 'Plans are not available right now. Please check your connection and try again.'
            : Platform.OS === 'ios'
              ? 'No StoreKit products were returned. Run from Xcode with Shot Coach AI.storekit enabled to test local purchases.'
              : 'No Google Play products were returned. Check Play Console subscription/in-app setup and test track.'
          : null
      );
    } catch (error) {
      void TrackingManager.paywall.productsFailed(error, Date.now() - loadStartMs);
      if (!isMountedRef.current || requestId !== loadRequestIdRef.current) return;

      const parsed = parseBillingError(error);
      setProductsLoaded(true);
      setStoreUnavailableMessage(
        Platform.OS === 'android' && parsed.billingCode === 'BILLING_UNAVAILABLE'
          ? 'Google Play Billing is unavailable on this device. Sign in to Google Play Store and try again.'
          : toSafeActionMessage(error, 'Could not load store products right now.')
      );
    }
  }, [configuredProductIds]);

  useEffect(() => {
    isMountedRef.current = true;
    const resolvedSource: PaywallSource =
      paywallSource ?? (source === 'onboarding' ? 'onboarding' : 'unknown');

    if (!impressionTrackedRef.current) {
      impressionTrackedRef.current = true;
      void TrackingManager.paywall.view(
        resolvedSource,
        paywallType,
        triggerItemId,
        paywallConfig.trackingName,
        design
      );
    }

    void loadStoreProducts();

    return () => {
      isMountedRef.current = false;
    };
  }, [
    design,
    loadStoreProducts,
    paywallConfig.trackingName,
    paywallSource,
    paywallType,
    source,
    triggerItemId
  ]);

  const productById = useMemo(() => {
    return products.reduce<Partial<Record<PurchaseProductId, PurchaseProduct>>>((acc, product) => {
      acc[product.id] = product;
      return acc;
    }, {});
  }, [products]);

  const displayPlans = useMemo<DisplayPlan[]>(() => {
    const orderedProducts = activeProductIds.flatMap(id => {
      const product = productById[id];
      return product ? [product] : [];
    });
    const weeklyProduct = orderedProducts.find(
      product =>
        resolveBillingPeriodUnit(product) === 'week' &&
        typeof product.priceAmount === 'number' &&
        Number.isFinite(product.priceAmount) &&
        product.priceAmount > 0 &&
        Boolean(product.currencyCode)
    );
    const weeklyRefPrice: WeeklyPriceReference | null =
      weeklyProduct &&
      typeof weeklyProduct.priceAmount === 'number' &&
      weeklyProduct.currencyCode
        ? { amount: weeklyProduct.priceAmount, currencyCode: weeklyProduct.currencyCode }
        : null;

    return orderedProducts.map(product => buildDisplayPlan(product, weeklyRefPrice));
  }, [activeProductIds, productById]);

  useEffect(() => {
    if (
      displayPlans.length > 0 &&
      !displayPlans.some(plan => plan.product.id === selectedProductId)
    ) {
      const preferred =
        displayPlans.find(plan => plan.product.id === FALLBACK_DEFAULT_PRODUCT_ID) ??
        displayPlans.find(plan => resolveBillingPeriodUnit(plan.product) === 'year') ??
        displayPlans.find(plan => isTrialProduct(plan.product)) ??
        displayPlans[0];
      setSelectedProductId(preferred.product.id);
    }
  }, [displayPlans, selectedProductId]);

  const selectedPlan =
    displayPlans.find(plan => plan.product.id === selectedProductId) ?? displayPlans[0];
  const processing = busyProductId !== null || restoring;
  const showFreeDismiss = source === 'onboarding' || !accessState.isPremium;

  const selectPlan = useCallback(
    (plan: DisplayPlan) => {
      if (plan.product.id !== selectedProductId) {
        triggerControlHaptic(prefHaptic);
        setSelectedProductId(plan.product.id);
        void TrackingManager.paywall.planSelected(plan.product);
      }
    },
    [prefHaptic, selectedProductId]
  );

  const purchasePlan = useCallback(
    async (plan: DisplayPlan) => {
      if (actionInFlightRef.current || processing) return;
      actionInFlightRef.current = true;
      setSelectedProductId(plan.product.id);
      setBusyProductId(plan.product.id);
      try {
        void TrackingManager.paywall.checkoutStart(plan.product);
        const result = await PurchaseService.purchase(plan.product.id);
        if (!isMountedRef.current) return;

        if (result.status === 'purchased') {
          await TrackingManager.paywall.purchaseCompleted(plan.product, result);
          if (result.activeEntitlements && result.activeEntitlements.length > 0) {
            UserManager.applyEntitlements(result.activeEntitlements, {
              isFreeTrial: isTrialProduct(plan.product)
            });
          } else {
            await UserManager.markPremiumActive(plan.product.id, result.transaction, {
              isFreeTrial: isTrialProduct(plan.product)
            });
          }
          if (!isMountedRef.current) return;
          showToast('ShotCoach PRO Unlocked ✓');
          if (paywallType === 'DirectStore') {
            onBack();
            return;
          }
          Alert.alert('Purchase complete', 'ShotCoach Pro is unlocked on this device.', [
            { text: 'Continue', onPress: () => onBack() }
          ]);
        } else if (result.status === 'already_owned') {
          void TrackingManager.paywall.purchaseFailed(
            plan.product.id,
            result.billingCode ?? 'ITEM_ALREADY_OWNED',
            'purchase'
          );
          if (result.activeEntitlements && result.activeEntitlements.length > 0) {
            UserManager.applyEntitlements(result.activeEntitlements);
          }
          await UserManager.refresh({ force: true });
          if (!isMountedRef.current) return;
          if (UserManager.getState().isPremium) {
            showToast('ShotCoach PRO Unlocked ✓');
            if (paywallType === 'DirectStore') {
              onBack();
              return;
            }
            Alert.alert('Subscription active', 'Your ShotCoach Pro purchase is already active.', [
              { text: 'Continue', onPress: () => onBack() }
            ]);
          } else {
            Alert.alert(
              'Subscription not verified',
              'Your store account reports an active subscription, but it could not be verified on this device. Tap Restore or check your App Store / Google Play account.'
            );
          }
        } else if (result.status === 'pending') {
          await TrackingManager.paywall.purchasePending(plan.product, result.transaction?.id);
          if (!isMountedRef.current) return;
          Alert.alert(
            'Purchase pending',
            'The purchase is waiting for approval or payment completion.'
          );
        } else if (result.status === 'cancelled') {
          void TrackingManager.paywall.purchaseCancelled(plan.product, result.billingCode);
        } else {
          void TrackingManager.paywall.purchaseFailed(
            plan.product.id,
            result.billingCode ?? 'UNKNOWN',
            'purchase'
          );
        }
      } catch (error) {
        void TrackingManager.paywall.purchaseFailed(plan.product.id, error);
        if (isMountedRef.current) {
          Alert.alert(
            'Purchase failed',
            toSafeActionMessage(error, 'Could not complete purchase. Please try again.')
          );
        }
      } finally {
        actionInFlightRef.current = false;
        if (isMountedRef.current) {
          setBusyProductId(null);
        }
      }
    },
    [onBack, paywallType, processing, showToast]
  );

  const handleRestore = useCallback(async () => {
    if (actionInFlightRef.current || processing) return;
    actionInFlightRef.current = true;
    void TrackingManager.paywall.restoreStart();
    setRestoring(true);
    try {
      const result = await PurchaseService.restore();
      if (!isMountedRef.current) return;
      if (result.activeEntitlements.length > 0) {
        UserManager.applyEntitlements(result.activeEntitlements);
        await UserManager.refresh({ force: true });
        if (!isMountedRef.current) return;
        void TrackingManager.paywall.restoreResult('restored', {
          entitlementCount: result.activeEntitlements.length,
          activePlanId: UserManager.getState().activePlanId
        });
        showToast('Purchases restored ✓');
        if (paywallType === 'DirectStore') {
          Alert.alert(
            'Purchases restored',
            'Your active ShotCoach Pro purchase is restored.',
            [{ text: 'Continue', onPress: () => onBack() }]
          );
        } else {
          Alert.alert('Purchases restored', 'Your active ShotCoach Pro purchase is restored.');
        }
      } else {
        void TrackingManager.paywall.restoreResult('empty', { entitlementCount: 0 });
        Alert.alert(
          'No purchases found',
          'No active ShotCoach Pro purchase was found for this account.'
        );
      }
    } catch (error) {
      void TrackingManager.paywall.restoreResult('failed', { error });
      if (isMountedRef.current) {
        Alert.alert(
          'Restore failed',
          toSafeActionMessage(error, 'Could not restore purchases. Please try again.')
        );
      }
    } finally {
      actionInFlightRef.current = false;
      if (isMountedRef.current) {
        setRestoring(false);
      }
    }
  }, [onBack, paywallType, processing, showToast]);

  const remainingAi = UserManager.remainingAiCredits();
  const freeDismissLabel =
    Number.isFinite(remainingAi) && remainingAi > 0
      ? source === 'onboarding'
        ? `Continue with ${remainingAi} Free AI ${remainingAi === 1 ? 'Scan' : 'Scans'}`
        : `Continue with ${remainingAi} Free AI ${remainingAi === 1 ? 'Scan' : 'Scans'} Left`
      : 'Maybe Later';

  const selectedHasTrial = selectedPlan ? isTrialProduct(selectedPlan.product) : false;
  const selectedTrialDays = selectedPlan ? getTrialDays(selectedPlan.product) : 0;
  const ctaTitle =
    selectedHasTrial && selectedTrialDays > 0
      ? `Start ${selectedTrialDays}-Day Free Trial`
      : selectedPlan
        ? `Continue · ${selectedPlan.product.displayPrice}`
        : 'Continue';

  const reassuranceLine = useMemo(
    () => buildBillingReassurance(selectedPlan),
    [selectedPlan]
  );

  return {
    prefHaptic,
    activeProductIds,
    displayPlans,
    productsLoaded,
    storeUnavailableMessage,
    selectedProductId,
    selectedPlan,
    processing,
    restoring,
    legalDocument,
    setLegalDocument,
    showFreeDismiss,
    freeDismissLabel,
    ctaTitle,
    reassuranceLine,
    loadStoreProducts,
    selectPlan,
    purchasePlan,
    handleRestore
  };
}
