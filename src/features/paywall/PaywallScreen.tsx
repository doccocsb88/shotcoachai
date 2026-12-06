import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { X } from 'phosphor-react-native';

import { AppWebView } from '../../components/common/AppWebView';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { useNavBarTopInset } from '../../constants/layout';
import { type LegalDocumentKey } from '../../constants/legal';
import { monoFont, spacing } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import {
  PurchaseProduct,
  PurchaseProductId,
  PurchaseService,
  purchaseProductIds
} from '../../services/purchase/PurchaseService';
import { PurchaseTracking } from '../../services/tracking/purchaseTracking';
import { UserManager } from '../../services/user/UserManager';

const paywallHeroImages = [
  require('../../../assets/paywall/carousel/hero-best-shot.png'),
  require('../../../assets/paywall/carousel/hero-compose.png'),
  require('../../../assets/paywall/carousel/hero-recipes.png'),
  require('../../../assets/paywall/carousel/hero-edit-tools.png')
] as const;

const heroLoopCopies = 3;
const heroAutoScrollIntervalMs = 3000;

type LegalDocument = {
  title: string;
  documentKey: LegalDocumentKey;
};

interface Props {
  onBack: () => void;
  paywallType: PaywallType;
}

export type PaywallType = 'Store' | 'DirectStore';

type PaywallPlan = {
  id: PurchaseProductId;
  badge?: string;
  description?: string;
};

type DisplayPlan = {
  product: PurchaseProduct;
  badge?: string;
  description: string;
};

const configuredPlans: PaywallPlan[] = [
  {
    id: 'co.q7labs.shotcoachai.weekly1',
    description: 'Flexible short trip pass'
  },
  {
    id: 'co.q7labs.shotcoachai.monthlytrial1',
    badge: 'POPULAR',
    description: 'Cancel anytime before trial ends'
  },
  {
    id: 'co.q7labs.shotcoachai.lifetime1',
    description: 'One-time unlock forever'
  }
];

const defaultProductId: PurchaseProductId = 'co.q7labs.shotcoachai.monthlytrial1';

export function PaywallScreen({ onBack, paywallType }: Props) {
  const { width } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const { tokens, isDark, cardShadow, showToast } = useV3Theme();

  const isIpad = Platform.OS === 'ios' && width >= 768;
  const horizontalPad = isIpad ? 140 : 16;
  const heroInnerWidth = Math.max(240, width - horizontalPad * 2 - 28);
  const heroHeight = isIpad ? 240 : 178;

  const impressionTrackedRef = useRef(false);
  const heroScrollRef = useRef<ScrollView | null>(null);
  const [products, setProducts] = useState<PurchaseProduct[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [storeUnavailableMessage, setStoreUnavailableMessage] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<PurchaseProductId>(defaultProductId);
  const [busyProductId, setBusyProductId] = useState<PurchaseProductId | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [legalDocument, setLegalDocument] = useState<LegalDocument | null>(null);
  const [heroIndex, setHeroIndex] = useState<number>(paywallHeroImages.length);

  const heroLoopImages = useMemo(
    () => Array.from({ length: heroLoopCopies }, () => [...paywallHeroImages]).flat(),
    []
  );

  useEffect(() => {
    let mounted = true;

    if (!impressionTrackedRef.current) {
      impressionTrackedRef.current = true;
      void PurchaseTracking.paywallImpression();
    }

    PurchaseService.getProducts()
      .then(storeProducts => {
        void PurchaseTracking.productsLoaded(storeProducts);
        if (mounted) {
          setProducts(storeProducts);
          setProductsLoaded(true);
          setStoreUnavailableMessage(
            storeProducts.length === 0
              ? Platform.OS === 'ios'
                ? 'No StoreKit products were returned. Run from Xcode with Shot Coach AI.storekit enabled to test local purchases.'
                : 'In-app purchases are not yet available on this platform.'
              : null
          );
        }
      })
      .catch(error => {
        void PurchaseTracking.productsLoadFailed(error);
        if (mounted) {
          setProductsLoaded(true);
          setStoreUnavailableMessage(
            error instanceof Error ? error.message : 'Could not load store products.'
          );
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const initialOffset = heroInnerWidth * paywallHeroImages.length;
    const timeoutId = setTimeout(() => {
      heroScrollRef.current?.scrollTo({ x: initialOffset, animated: false });
    }, 20);
    return () => clearTimeout(timeoutId);
  }, [heroInnerWidth]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setHeroIndex(currentIndex => {
        const nextIndex = currentIndex + 1;
        heroScrollRef.current?.scrollTo({ x: nextIndex * heroInnerWidth, animated: true });
        return nextIndex;
      });
    }, heroAutoScrollIntervalMs);

    return () => clearInterval(intervalId);
  }, [heroInnerWidth]);

  const productById = useMemo(() => {
    return products.reduce<Partial<Record<PurchaseProductId, PurchaseProduct>>>((acc, product) => {
      acc[product.id] = product;
      return acc;
    }, {});
  }, [products]);

  const displayPlans = useMemo<DisplayPlan[]>(() => {
    return configuredPlans.flatMap(plan => {
      const product = productById[plan.id];
      return product
        ? [{ product, badge: plan.badge, description: plan.description ?? product.description }]
        : [];
    });
  }, [productById]);

  useEffect(() => {
    if (
      displayPlans.length > 0 &&
      !displayPlans.some(plan => plan.product.id === selectedProductId)
    ) {
      setSelectedProductId(
        displayPlans.find(plan => plan.product.id === defaultProductId)?.product.id ??
          displayPlans[0].product.id
      );
    }
  }, [displayPlans, selectedProductId]);

  const selectedPlan =
    displayPlans.find(plan => plan.product.id === selectedProductId) ?? displayPlans[0];
  const processing = busyProductId !== null || restoring;

  const purchasePlan = async (plan: DisplayPlan, source: 'plan_card' | 'primary_cta') => {
    setSelectedProductId(plan.product.id);
    void PurchaseTracking.itemSelected(plan.product, source);
    setBusyProductId(plan.product.id);
    try {
      void PurchaseTracking.purchaseStarted(plan.product, source);
      const result = await PurchaseService.purchase(plan.product.id);

      if (result.status === 'purchased') {
        void PurchaseTracking.purchaseCompleted(plan.product, result);
        await UserManager.markPremiumActive();
        showToast('ShotCoach PRO Unlocked ✓');
        if (paywallType === 'DirectStore') {
          onBack();
          return;
        }
        Alert.alert('Purchase complete', 'ShotCoach Pro is unlocked on this device.');
      } else if (result.status === 'pending') {
        void PurchaseTracking.purchaseResolved(plan.product, result);
        Alert.alert(
          'Purchase pending',
          'The purchase is waiting for approval or payment completion.'
        );
      } else if (result.status === 'cancelled') {
        void PurchaseTracking.purchaseResolved(plan.product, result);
      } else {
        void PurchaseTracking.purchaseResolved(plan.product, result);
      }
    } catch (error) {
      void PurchaseTracking.purchaseFailed(plan.product.id, error);
      Alert.alert(
        'Purchase failed',
        error instanceof Error ? error.message : 'Could not complete purchase.'
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleRestore = async () => {
    void PurchaseTracking.restoreStarted();
    setRestoring(true);
    try {
      const result = await PurchaseService.restore();
      void PurchaseTracking.restoreCompleted(result);
      if (result.activeEntitlements.length > 0) {
        await UserManager.markPremiumActive();
        showToast('Purchases restored ✓');
        Alert.alert('Purchases restored', 'Your active ShotCoach Pro purchase is restored.');
      } else {
        Alert.alert(
          'No purchases found',
          'No active ShotCoach Pro purchase was found for this account.'
        );
      }
    } catch (error) {
      void PurchaseTracking.restoreFailed(error);
      Alert.alert(
        'Restore failed',
        error instanceof Error ? error.message : 'Could not restore purchases.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const benefits = [
    ['Unlimited Coach', 'Real-time angle & pose cues'],
    [`All ${PHOTO_RECIPES.length} Film Stocks`, 'Kodachrome, Classic Neg & more'],
    ['120+ Silhouettes', 'Solo & couple live outlines'],
    ['4K AI Darkroom', 'Upscale, remove & relight']
  ] as const;

  const ctaTitle =
    selectedPlan?.product.id === 'co.q7labs.shotcoachai.monthlytrial1'
      ? 'Start 3-Day Free Trial'
      : 'Unlock ShotCoach PRO';

  return (
    <View style={[styles.root, { backgroundColor: tokens.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          {
            paddingHorizontal: horizontalPad,
            paddingTop: topInset + 6
          }
        ]}
      >
        <View
          style={[
            styles.proHeaderPill,
            {
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accentBorder
            }
          ]}
        >
          <Text style={[styles.proHeaderPillText, { color: tokens.accentText }]}>
            SHOTCOACH PRO
          </Text>
        </View>

        <Pressable
          accessibilityLabel="Close Paywall"
          accessibilityRole="button"
          onPress={() => {
            void PurchaseTracking.dismissed('close_button');
            onBack();
          }}
          style={({ pressed }) => [
            styles.closeButton,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder
            },
            cardShadow,
            pressed && styles.pressed
          ]}
        >
          <X size={16} color={tokens.text} weight="bold" />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPad }
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Double-Bezel Hero Visual */}
        <DoubleBezel coreStyle={styles.heroBezelCore}>
          <View style={[styles.heroStage, { height: heroHeight }]}>
            <ScrollView
              ref={heroScrollRef}
              horizontal
              pagingEnabled
              decelerationRate="fast"
              disableIntervalMomentum
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={event => {
                const offsetX = event.nativeEvent.contentOffset.x;
                const rawIndex = Math.round(offsetX / heroInnerWidth);
                const normalizedIndex =
                  ((rawIndex % paywallHeroImages.length) + paywallHeroImages.length) %
                  paywallHeroImages.length;
                const middleIndex = paywallHeroImages.length + normalizedIndex;
                setHeroIndex(middleIndex);
                if (rawIndex !== middleIndex) {
                  heroScrollRef.current?.scrollTo({
                    x: middleIndex * heroInnerWidth,
                    animated: false
                  });
                }
              }}
              onScrollBeginDrag={() => {
                setHeroIndex(Math.round(heroIndex));
              }}
            >
              {heroLoopImages.map((source, index) => (
                <View
                  key={`paywall-hero-${index}`}
                  style={{ width: heroInnerWidth, height: heroHeight }}
                >
                  <Image source={source} style={styles.heroImage} resizeMode="cover" />
                </View>
              ))}
            </ScrollView>

            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0.88)']}
              locations={[0, 0.45, 1]}
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />

            <View pointerEvents="none" style={styles.heroHeadlineWrap}>
              <Text style={styles.heroHeadline}>
                Every shot framed &amp; graded like a pro
              </Text>
            </View>
          </View>
        </DoubleBezel>

        {/* 2x2 Crisp Benefits Grid */}
        <View style={styles.benefitsGrid}>
          {benefits.map(([title, sub]) => (
            <View
              key={title}
              style={[
                styles.benefitCard,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow
              ]}
            >
              <Text style={[styles.benefitTitle, { color: tokens.text }]}>
                ✓ {title}
              </Text>
              <Text style={[styles.benefitSub, { color: tokens.muted }]}>
                {sub}
              </Text>
            </View>
          ))}
        </View>

        {/* 3 Plan Cards */}
        <View style={styles.planList}>
          {!productsLoaded ? (
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow
              ]}
            >
              <ActivityIndicator color={tokens.accent} size="small" />
              <Text style={[styles.statusTitle, { color: tokens.text }]}>
                Loading StoreKit plans…
              </Text>
              <Text style={[styles.statusBody, { color: tokens.muted }]}>
                Fetching live localized pricing from the App Store.
              </Text>
            </View>
          ) : displayPlans.length === 0 ? (
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow
              ]}
            >
              <Text style={[styles.statusTitle, { color: tokens.text }]}>
                Store products unavailable
              </Text>
              <Text style={[styles.statusBody, { color: tokens.muted }]}>
                {storeUnavailableMessage ??
                  `StoreKit did not return configured products: ${purchaseProductIds.join(', ')}`}
              </Text>
            </View>
          ) : (
            displayPlans.map(plan => {
              const selected = plan.product.id === selectedProductId;
              return (
                <Pressable
                  key={plan.product.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  disabled={processing}
                  onPress={() => {
                    setSelectedProductId(plan.product.id);
                    void PurchaseTracking.itemSelected(plan.product, 'plan_card');
                  }}
                  style={({ pressed }) => [
                    styles.planCard,
                    selected
                      ? {
                          backgroundColor: tokens.accentSoft,
                          borderColor: tokens.accentBorder
                        }
                      : {
                          backgroundColor: tokens.card,
                          borderColor: tokens.cardBorder
                        },
                    !selected && cardShadow,
                    processing && styles.disabledCard,
                    pressed && styles.pressed
                  ]}
                >
                  <View style={styles.planCopy}>
                    <View style={styles.planTitleRow}>
                      <Text
                        numberOfLines={1}
                        style={[styles.planTitle, { color: tokens.text }]}
                      >
                        {formatPlanTitle(plan.product.displayName)}
                      </Text>
                      {plan.badge ? (
                        <View
                          style={[
                            styles.popularBadge,
                            { backgroundColor: tokens.accent }
                          ]}
                        >
                          <Text
                            style={[
                              styles.popularBadgeText,
                              { color: tokens.onAccent }
                            ]}
                          >
                            {plan.badge}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.planSubtitle, { color: tokens.muted }]}
                    >
                      {plan.description}
                    </Text>
                  </View>

                  <Text style={[styles.planPrice, { color: tokens.text }]}>
                    {plan.product.displayPrice}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>

        {/* Primary Island CTA */}
        <IslandButton
          title={ctaTitle}
          disabled={processing || !selectedPlan}
          loading={processing && !restoring}
          onPress={() => {
            if (selectedPlan) {
              void purchasePlan(selectedPlan, 'primary_cta');
            }
          }}
        />

        {/* Restore · Terms · Privacy */}
        <View style={styles.linksRow}>
          <Pressable
            accessibilityRole="button"
            disabled={processing}
            onPress={handleRestore}
            style={({ pressed }) => [styles.linkHit, pressed && styles.pressed]}
          >
            <Text style={[styles.linkText, { color: tokens.muted }]}>Restore</Text>
          </Pressable>
          <Text style={[styles.linkDot, { color: tokens.muted }]}>·</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              setLegalDocument({
                title: 'Terms of Use',
                documentKey: 'termsOfUse'
              })
            }
            style={({ pressed }) => [styles.linkHit, pressed && styles.pressed]}
          >
            <Text style={[styles.linkText, { color: tokens.muted }]}>Terms</Text>
          </Pressable>
          <Text style={[styles.linkDot, { color: tokens.muted }]}>·</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              setLegalDocument({
                title: 'Privacy Policy',
                documentKey: 'privacyPolicy'
              })
            }
            style={({ pressed }) => [styles.linkHit, pressed && styles.pressed]}
          >
            <Text style={[styles.linkText, { color: tokens.muted }]}>Privacy</Text>
          </Pressable>
        </View>

        <Text style={[styles.termsText, { color: tokens.muted }]}>
          Payment will be charged to your{' '}
          {Platform.OS === 'ios' ? 'Apple ID account' : 'Google Play account'} at purchase
          confirmation. Subscription automatically renews within 24 hours prior to the end of the
          current period unless cancelled in{' '}
          {Platform.OS === 'ios' ? 'Settings' : 'Google Play Store'}. Any unused portion of a free
          trial period will be forfeited upon subscription purchase where applicable.
        </Text>
      </ScrollView>

      <AppWebView
        title={legalDocument?.title ?? ''}
        documentKey={legalDocument?.documentKey}
        visible={legalDocument !== null}
        onClose={() => setLegalDocument(null)}
      />

      {processing ? (
        <View style={styles.progressOverlay} pointerEvents="auto">
          <View
            style={[
              styles.progressHub,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              cardShadow
            ]}
          >
            <ActivityIndicator color={tokens.accent} size="large" />
            <Text style={[styles.progressTitle, { color: tokens.text }]}>
              {restoring ? 'Restoring purchases…' : 'Processing purchase…'}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function formatPlanTitle(displayName: string) {
  return displayName.replace(/^ShotCoach Pro\s+/i, '');
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 10
  },
  proHeaderPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5
  },
  proHeaderPillText: {
    fontFamily: monoFont,
    fontSize: 11.5,
    fontWeight: '800'
  },
  closeButton: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
  },
  scrollContent: {
    gap: 14,
    paddingBottom: spacing.xl,
    paddingTop: 2
  },
  heroBezelCore: {
    padding: 8
  },
  heroStage: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative'
  },
  heroImage: {
    height: '100%',
    width: '100%'
  },
  heroHeadlineWrap: {
    bottom: 12,
    left: 14,
    position: 'absolute',
    right: 14
  },
  heroHeadline: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.45,
    lineHeight: 23
  },
  benefitsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  benefitCard: {
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    padding: 11,
    width: '48.7%'
  },
  benefitTitle: {
    fontSize: 12.5,
    fontWeight: '800'
  },
  benefitSub: {
    fontSize: 11.5,
    lineHeight: 15,
    marginTop: 3
  },
  planList: {
    gap: 8
  },
  planCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13
  },
  disabledCard: {
    opacity: 0.55
  },
  planCopy: {
    flex: 1,
    minWidth: 0
  },
  planTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  planTitle: {
    flexShrink: 1,
    fontSize: 13.5,
    fontWeight: '800'
  },
  popularBadge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  popularBadgeText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800'
  },
  planSubtitle: {
    fontSize: 12,
    marginTop: 3
  },
  planPrice: {
    fontFamily: monoFont,
    fontSize: 13.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  statusCard: {
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    gap: 6,
    padding: 14
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '800'
  },
  statusBody: {
    fontSize: 12,
    lineHeight: 17
  },
  linksRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
    paddingTop: 2
  },
  linkHit: {
    paddingHorizontal: 4,
    paddingVertical: 4
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '600',
    textDecorationLine: 'underline'
  },
  linkDot: {
    fontSize: 12,
    fontWeight: '700'
  },
  termsText: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center'
  },
  progressOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.36)',
    justifyContent: 'center',
    padding: spacing.lg
  },
  progressHub: {
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    minWidth: 190,
    padding: 20
  },
  progressTitle: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center'
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.97 }]
  }
});
