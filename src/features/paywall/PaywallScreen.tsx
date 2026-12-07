import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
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
import { CaretLeft, X } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { PRODUCTION_FREE_CAPTURE_LIMIT } from '../../services/user/usageLimits';
import { UserManager } from '../../services/user/UserManager';
import { PAYWALL_HERO_SLIDES } from '../onboarding/onboardingData';

const HERO_SLIDE_INTERVAL_MS = 3200;

type LegalDocument = {
  title: string;
  documentKey: LegalDocumentKey;
};

interface Props {
  onBack: () => void;
  paywallType: PaywallType;
  source?: 'onboarding' | 'default';
  onStepBack?: () => void;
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
    badge: '3-DAY FREE TRIAL',
    description: 'Cancel anytime · $0.00 due today'
  },
  {
    id: 'co.q7labs.shotcoachai.lifetime1',
    description: `All ${PHOTO_RECIPES.length} film stocks forever`
  }
];

const defaultProductId: PurchaseProductId = 'co.q7labs.shotcoachai.monthlytrial1';

export function PaywallScreen({
  onBack,
  paywallType,
  source = 'default',
  onStepBack
}: Props) {
  const { width } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens, isDark, cardShadow, showToast } = useV3Theme();

  const isIpad = Platform.OS === 'ios' && width >= 768;
  const horizontalPad = isIpad ? 140 : 16;
  const heroInnerWidth = Math.max(240, width - horizontalPad * 2 - 24);
  const heroHeight = isIpad ? 240 : 196;

  const impressionTrackedRef = useRef(false);
  const heroScrollRef = useRef<ScrollView | null>(null);
  const autoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeSlideAnim = useRef(new Animated.Value(0)).current;
  const isDraggingHeroRef = useRef(false);
  const heroSlideIndexRef = useRef(0);

  const [products, setProducts] = useState<PurchaseProduct[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [storeUnavailableMessage, setStoreUnavailableMessage] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<PurchaseProductId>(defaultProductId);
  const [busyProductId, setBusyProductId] = useState<PurchaseProductId | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [legalDocument, setLegalDocument] = useState<LegalDocument | null>(null);
  const [heroSlideIndex, setHeroSlideIndex] = useState<number>(0);

  heroSlideIndexRef.current = heroSlideIndex;

  const stopSlideProgress = useCallback(() => {
    activeSlideAnim.stopAnimation();
  }, [activeSlideAnim]);

  const startSlideProgress = useCallback(() => {
    activeSlideAnim.stopAnimation();
    activeSlideAnim.setValue(0);
    Animated.timing(activeSlideAnim, {
      toValue: 1,
      duration: HERO_SLIDE_INTERVAL_MS,
      easing: Easing.linear,
      useNativeDriver: false
    }).start();
  }, [activeSlideAnim]);

  const goToHeroSlide = useCallback(
    (nextRawIdx: number, fromAuto = false) => {
      const count = PAYWALL_HERO_SLIDES.length;
      const nextIdx = ((nextRawIdx % count) + count) % count;
      heroScrollRef.current?.scrollTo({
        x: nextIdx * heroInnerWidth,
        animated: true
      });
      setHeroSlideIndex(nextIdx);
      const slide = PAYWALL_HERO_SLIDES[nextIdx];
      if (slide) {
        void TrackingManager.paywall.heroSlideViewed(nextIdx, slide.tag);
      }
      if (!fromAuto) {
        startSlideProgress();
      }
    },
    [heroInnerWidth, startSlideProgress]
  );

  const stopAutoplay = useCallback(() => {
    if (autoTimerRef.current) {
      clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    stopSlideProgress();
  }, [stopSlideProgress]);

  const startAutoplay = useCallback(() => {
    if (autoTimerRef.current) {
      clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    startSlideProgress();
    autoTimerRef.current = setInterval(() => {
      if (isDraggingHeroRef.current) return;
      const count = PAYWALL_HERO_SLIDES.length;
      const nextIdx = (heroSlideIndexRef.current + 1) % count;
      heroScrollRef.current?.scrollTo({
        x: nextIdx * heroInnerWidth,
        animated: true
      });
      setHeroSlideIndex(nextIdx);
      const slide = PAYWALL_HERO_SLIDES[nextIdx];
      if (slide) {
        void TrackingManager.paywall.heroSlideViewed(nextIdx, slide.tag);
      }
      startSlideProgress();
    }, HERO_SLIDE_INTERVAL_MS);
  }, [heroInnerWidth, startSlideProgress]);

  useEffect(() => {
    let mounted = true;

    if (!impressionTrackedRef.current) {
      impressionTrackedRef.current = true;
      void PurchaseTracking.paywallImpression();
      const firstSlide = PAYWALL_HERO_SLIDES[0];
      if (firstSlide) {
        void TrackingManager.paywall.heroSlideViewed(0, firstSlide.tag);
      }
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
    heroScrollRef.current?.scrollTo({
      x: heroSlideIndexRef.current * heroInnerWidth,
      animated: false
    });
    startAutoplay();
    return () => {
      stopAutoplay();
    };
  }, [heroInnerWidth, startAutoplay, stopAutoplay]);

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
  const showFreeDismiss = source === 'onboarding' || !UserManager.getState().isPremium;

  const purchasePlan = async (plan: DisplayPlan, purchaseSource: 'plan_card' | 'primary_cta') => {
    setSelectedProductId(plan.product.id);
    void PurchaseTracking.itemSelected(plan.product, purchaseSource);
    setBusyProductId(plan.product.id);
    try {
      void PurchaseTracking.purchaseStarted(plan.product, purchaseSource);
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
        if (paywallType === 'DirectStore') {
          Alert.alert(
            'Purchases restored',
            'Your active ShotCoach Pro purchase is restored.',
            [{ text: 'Continue', onPress: onBack }]
          );
        } else {
          Alert.alert('Purchases restored', 'Your active ShotCoach Pro purchase is restored.');
        }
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

  const ctaTitle =
    selectedProductId === 'co.q7labs.shotcoachai.monthlytrial1'
      ? 'Start 3-Day Free Trial'
      : 'Continue with Selected Plan';

  const activeProgressWidth = activeSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%']
  });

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
        <View style={styles.topLeftGroup}>
          {onStepBack ? (
            <Pressable
              accessibilityLabel="Back to onboarding"
              accessibilityRole="button"
              onPress={onStepBack}
              style={({ pressed }) => [
                styles.backPill,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                },
                pressed && styles.pressed
              ]}
            >
              <CaretLeft size={14} color={tokens.text} weight="bold" />
            </Pressable>
          ) : null}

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
              PRO OPTICS
            </Text>
          </View>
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
              backgroundColor: tokens.chipBg,
              borderColor: tokens.chipBorder
            },
            pressed && styles.pressed
          ]}
        >
          <X size={15} color={tokens.text} weight="bold" />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: Math.max(insets.bottom, spacing.lg),
            paddingHorizontal: horizontalPad
          }
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 4-Slide Interactive Hero Carousel inside DoubleBezel */}
        <DoubleBezel coreStyle={styles.heroBezelCore}>
          <View style={[styles.heroStage, { height: heroHeight }]}>
            <ScrollView
              ref={heroScrollRef}
              horizontal
              pagingEnabled
              decelerationRate="fast"
              disableIntervalMomentum
              showsHorizontalScrollIndicator={false}
              onScrollBeginDrag={() => {
                isDraggingHeroRef.current = true;
                stopAutoplay();
              }}
              onMomentumScrollEnd={event => {
                isDraggingHeroRef.current = false;
                const offsetX = event.nativeEvent.contentOffset.x;
                const nextIdx = Math.max(
                  0,
                  Math.min(
                    PAYWALL_HERO_SLIDES.length - 1,
                    Math.round(offsetX / heroInnerWidth)
                  )
                );
                if (nextIdx !== heroSlideIndexRef.current) {
                  setHeroSlideIndex(nextIdx);
                  const slide = PAYWALL_HERO_SLIDES[nextIdx];
                  if (slide) {
                    void TrackingManager.paywall.heroSlideViewed(nextIdx, slide.tag);
                  }
                }
                startAutoplay();
              }}
              onScrollEndDrag={event => {
                const vx = Math.abs(event.nativeEvent.velocity?.x ?? 0);
                if (vx < 0.05) {
                  isDraggingHeroRef.current = false;
                  startAutoplay();
                }
              }}
            >
              {PAYWALL_HERO_SLIDES.map(slide => (
                <View
                  key={slide.id}
                  style={{ width: heroInnerWidth, height: heroHeight }}
                >
                  <Image
                    fadeDuration={0}
                    resizeMode="cover"
                    source={slide.image}
                    style={styles.heroImage}
                  />
                  {slide.outline ? (
                    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
                      <Image
                        fadeDuration={0}
                        resizeMode="cover"
                        source={slide.outline}
                        style={[StyleSheet.absoluteFillObject, styles.heroOutline]}
                      />
                    </View>
                  ) : null}
                  <LinearGradient
                    colors={['rgba(0,0,0,0.16)', 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0.88)']}
                    locations={[0, 0.45, 1]}
                    pointerEvents="none"
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.heroTagPill}>
                    <Text style={styles.heroTagText}>{slide.tag}</Text>
                  </View>
                  <View pointerEvents="none" style={styles.heroCaption}>
                    <Text style={styles.heroHeadline}>{slide.title}</Text>
                    <Text style={styles.heroSub}>{slide.subtitle}</Text>
                  </View>
                </View>
              ))}
            </ScrollView>

            {/* Top-Right Slide Counter */}
            <View pointerEvents="none" style={styles.heroCounterPill}>
              <Text style={styles.heroTagText}>
                {`0${heroSlideIndex + 1} / 0${PAYWALL_HERO_SLIDES.length}`}
              </Text>
            </View>

            {/* Bottom 4 Story-Style Segmented Progress Bars */}
            <View style={styles.heroProgressRow}>
              {PAYWALL_HERO_SLIDES.map((slide, idx) => {
                const isPast = idx < heroSlideIndex;
                const isActive = idx === heroSlideIndex;
                return (
                  <Pressable
                    key={slide.id}
                    accessibilityLabel={`Slide ${idx + 1}`}
                    accessibilityRole="button"
                    hitSlop={6}
                    onPress={() => {
                      goToHeroSlide(idx, false);
                      startAutoplay();
                    }}
                    style={styles.heroSegHit}
                  >
                    <View style={styles.heroSegTrack}>
                      {isPast ? (
                        <View style={[styles.heroSegFill, { width: '100%' }]} />
                      ) : isActive ? (
                        <Animated.View
                          style={[styles.heroSegFill, { width: activeProgressWidth }]}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </DoubleBezel>

        {/* Transparent 3-Day Free Trial Timeline Card */}
        <View
          style={[
            styles.timelineCard,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder
            },
            cardShadow
          ]}
        >
          <View style={styles.timelineRow}>
            <View style={[styles.timelinePill, { backgroundColor: tokens.accent }]}>
              <Text style={[styles.timelinePillText, { color: tokens.onAccent }]}>
                TODAY
              </Text>
            </View>
            <Text style={[styles.timelineTextBold, { color: tokens.text }]}>
              Full Pro access unlocked · $0 due now
            </Text>
          </View>

          <View style={styles.timelineRow}>
            <View
              style={[
                styles.timelinePill,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder,
                  borderWidth: 1
                }
              ]}
            >
              <Text style={[styles.timelinePillText, { color: tokens.text }]}>
                DAY 2
              </Text>
            </View>
            <Text style={[styles.timelineTextMuted, { color: tokens.muted }]}>
              Friendly reminder before trial ends
            </Text>
          </View>

          <View style={styles.timelineRow}>
            <View
              style={[
                styles.timelinePill,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder,
                  borderWidth: 1
                }
              ]}
            >
              <Text style={[styles.timelinePillText, { color: tokens.text }]}>
                DAY 3
              </Text>
            </View>
            <Text style={[styles.timelineTextMuted, { color: tokens.muted }]}>
              Renews or cancel anytime in 1 tap
            </Text>
          </View>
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
                          borderColor: tokens.accent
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

        {/* Primary Island CTA + Soft Free Option */}
        <View style={styles.ctaGroup}>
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

          {showFreeDismiss ? (
            <Pressable
              accessibilityRole="button"
              disabled={processing}
              onPress={() => {
                void PurchaseTracking.dismissed('continue_free');
                onBack();
              }}
              style={({ pressed }) => [styles.freeDismissBtn, pressed && styles.pressed]}
            >
              <Text style={[styles.freeDismissText, { color: tokens.muted }]}>
                {`Continue with ${PRODUCTION_FREE_CAPTURE_LIMIT} Free AI Scans`}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Terms · Privacy · Restore */}
        <View style={styles.linksRow}>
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
            <Text style={[styles.linkText, { color: tokens.muted }]}>Terms of Use</Text>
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
            <Text style={[styles.linkText, { color: tokens.muted }]}>Privacy Policy</Text>
          </Pressable>
          <Text style={[styles.linkDot, { color: tokens.muted }]}>·</Text>
          <Pressable
            accessibilityRole="button"
            disabled={processing}
            onPress={handleRestore}
            style={({ pressed }) => [styles.linkHit, pressed && styles.pressed]}
          >
            <Text style={[styles.linkText, { color: tokens.muted }]}>Restore</Text>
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
    paddingBottom: 8
  },
  topLeftGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  backPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: 'center',
    width: 32
  },
  proHeaderPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5
  },
  proHeaderPillText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  closeButton: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    width: 32
  },
  scrollContent: {
    gap: 10,
    paddingTop: 2
  },
  heroBezelCore: {
    padding: 6
  },
  heroStage: {
    backgroundColor: '#06080C',
    borderCurve: 'continuous',
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative'
  },
  heroImage: {
    height: '100%',
    width: '100%'
  },
  heroOutline: {
    height: '100%',
    opacity: 0.92,
    width: '100%'
  },
  heroTagPill: {
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderColor: 'rgba(255,255,255,0.20)',
    borderRadius: 999,
    borderWidth: 1,
    left: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    position: 'absolute',
    top: 10,
    zIndex: 5
  },
  heroCounterPill: {
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderColor: 'rgba(255,255,255,0.20)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    position: 'absolute',
    right: 10,
    top: 10,
    zIndex: 6
  },
  heroTagText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    letterSpacing: 0.4
  },
  heroCaption: {
    bottom: 22,
    left: 12,
    position: 'absolute',
    right: 12,
    zIndex: 4
  },
  heroHeadline: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.35,
    lineHeight: 20
  },
  heroSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2
  },
  heroProgressRow: {
    bottom: 6,
    flexDirection: 'row',
    gap: 5,
    left: 12,
    position: 'absolute',
    right: 12,
    zIndex: 6
  },
  heroSegHit: {
    flex: 1,
    paddingVertical: 6
  },
  heroSegTrack: {
    backgroundColor: 'rgba(255,255,255,0.30)',
    borderRadius: 999,
    height: 3.5,
    overflow: 'hidden',
    width: '100%'
  },
  heroSegFill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    height: '100%'
  },
  timelineCard: {
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  timelineRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  timelinePill: {
    borderRadius: 999,
    minWidth: 50,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    alignItems: 'center'
  },
  timelinePillText: {
    fontFamily: monoFont,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  timelineTextBold: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700'
  },
  timelineTextMuted: {
    flex: 1,
    fontSize: 11.5
  },
  planList: {
    gap: 6
  },
  planCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 10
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
    gap: 6
  },
  planTitle: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '800'
  },
  popularBadge: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  popularBadgeText: {
    fontFamily: monoFont,
    fontSize: 9,
    fontWeight: '800'
  },
  planSubtitle: {
    fontSize: 11,
    marginTop: 2
  },
  planPrice: {
    fontFamily: monoFont,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  ctaGroup: {
    gap: 6,
    marginTop: 2
  },
  freeDismissBtn: {
    alignItems: 'center',
    paddingVertical: 5
  },
  freeDismissText: {
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline'
  },
  statusCard: {
    borderCurve: 'continuous',
    borderRadius: 16,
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
    gap: 10,
    justifyContent: 'center'
  },
  linkHit: {
    paddingHorizontal: 4,
    paddingVertical: 3
  },
  linkText: {
    fontSize: 11.5,
    fontWeight: '600'
  },
  linkDot: {
    fontSize: 12,
    fontWeight: '700'
  },
  termsText: {
    fontSize: 10.5,
    lineHeight: 15,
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
