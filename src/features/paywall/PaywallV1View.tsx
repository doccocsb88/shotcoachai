import { useCallback, useEffect, useRef, useState } from 'react';
import {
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
import { CaretLeft, Check, X } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppWebView } from '../../components/common/AppWebView';
import { OpticalApertureSpinner } from '../../components/common/OpticalApertureSpinner';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont, spacing } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { useReduceMotion } from '../../utils/useReduceMotion';
import { triggerShutterHaptic } from '../camera/cameraHaptics';
import { OpticalApertureLoadingHud } from '../camera/OpticalApertureLoadingHud';
import { PAYWALL_HERO_SLIDES } from '../onboarding/onboardingData';
import {
  formatPlanTitle,
  type PaywallScreenProps,
  PRO_BENEFITS,
  PURCHASE_HUD_STEPS,
  RESTORE_HUD_STEPS
} from './paywallPlanUtils';
import { usePaywallController } from './usePaywallController';

const HERO_SLIDE_INTERVAL_MS = 3200;

export function PaywallV1View(props: PaywallScreenProps) {
  const { onBack, source = 'default', onStepBack } = props;
  const { width, height } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens, isDark, cardShadow } = useV3Theme();
  const reduceMotion = useReduceMotion() ?? false;

  const {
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
    loadStoreProducts,
    selectPlan,
    purchasePlan,
    handleRestore
  } = usePaywallController({ ...props, design: 'v1' });

  const isLargeScreen = Platform.OS === 'ios' ? width >= 768 : width >= 600;
  const horizontalPad = width >= 768 ? 140 : width >= 600 ? 64 : 16;
  const heroInnerWidth = Math.max(240, width - horizontalPad * 2 - 24);
  const usableHeight = Math.max(0, height - topInset - insets.bottom);
  const isCompact = !isLargeScreen && usableHeight < 720;
  const nonHeroBudget = isCompact ? 448 : 532;
  const heroHeight = isLargeScreen
    ? 320
    : Math.round(
        Math.min(
          Math.max(usableHeight - nonHeroBudget, isCompact ? 136 : 184),
          isCompact ? 232 : 288
        )
      );

  const heroScrollRef = useRef<ScrollView | null>(null);
  const autoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeSlideAnim = useRef(new Animated.Value(0)).current;
  const isDraggingHeroRef = useRef(false);
  const heroSlideIndexRef = useRef(0);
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
      if (slide && !fromAuto) {
        void TrackingManager.paywall.heroSlideInteract(nextIdx, slide.tag);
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
    if (reduceMotion) {
      return;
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
      startSlideProgress();
    }, HERO_SLIDE_INTERVAL_MS);
  }, [heroInnerWidth, reduceMotion, startSlideProgress]);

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
          isCompact && styles.topBarCompact,
          {
            paddingHorizontal: horizontalPad,
            paddingTop: topInset + (isCompact ? 2 : 6)
          }
        ]}
      >
        <View style={styles.topLeftGroup}>
          {source !== 'onboarding' && onStepBack ? (
            <Pressable
              accessibilityLabel="Back to onboarding"
              accessibilityRole="button"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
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
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          onPress={() => {
            onBack('close_x');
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
          isCompact && styles.scrollContentCompact,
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
                    void TrackingManager.paywall.heroSlideInteract(nextIdx, slide.tag);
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
                  <View style={[styles.heroTagPill, isCompact && styles.heroTagPillCompact]}>
                    <Text style={styles.heroTagText}>{slide.tag}</Text>
                  </View>
                  <View
                    pointerEvents="none"
                    style={[styles.heroCaption, isCompact && styles.heroCaptionCompact]}
                  >
                    <Text
                      style={[styles.heroHeadline, isCompact && styles.heroHeadlineCompact]}
                    >
                      {slide.title}
                    </Text>
                    <Text style={[styles.heroSub, isCompact && styles.heroSubCompact]}>
                      {slide.subtitle}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>

            {/* Top-Right Slide Counter */}
            <View
              pointerEvents="none"
              style={[styles.heroCounterPill, isCompact && styles.heroCounterPillCompact]}
            >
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

        {/* Pro Benefits List Card */}
        <View
          style={[
            styles.benefitsCard,
            isCompact && styles.benefitsCardCompact,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder
            },
            cardShadow
          ]}
        >
          {PRO_BENEFITS.map(benefit => (
            <View key={benefit} style={styles.benefitRow}>
              <View
                style={[
                  styles.benefitIconWrap,
                  isCompact && styles.benefitIconWrapCompact,
                  { backgroundColor: tokens.accentSoft }
                ]}
              >
                <Check size={isCompact ? 10 : 11} color={tokens.accent} weight="bold" />
              </View>
              <Text
                style={[
                  styles.benefitText,
                  isCompact && styles.benefitTextCompact,
                  { color: tokens.text }
                ]}
              >
                {benefit}
              </Text>
            </View>
          ))}
        </View>

        {/* 3 Plan Cards */}
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Subscription plans"
          style={[styles.planList, isCompact && styles.planListCompact]}
        >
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
              <OpticalApertureSpinner size={34} color={tokens.accent} />
              <Text style={[styles.statusTitle, { color: tokens.text }]}>
                Loading plans…
              </Text>
              <Text style={[styles.statusBody, { color: tokens.muted }]}>
                {Platform.OS === 'ios'
                  ? 'Fetching live localized pricing from the App Store.'
                  : 'Fetching live localized pricing from Google Play.'}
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
                  `Store did not return configured products: ${activeProductIds.join(', ')}`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Try again loading store products"
                disabled={!productsLoaded}
                onPress={() => {
                  void loadStoreProducts();
                }}
                style={({ pressed }) => [
                  styles.retryButton,
                  {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accent,
                    opacity: !productsLoaded ? 0.5 : pressed ? 0.8 : 1
                  }
                ]}
              >
                <Text style={[styles.retryButtonText, { color: tokens.accent }]}>
                  Try Again
                </Text>
              </Pressable>
            </View>
          ) : (
            displayPlans.map(plan => {
              const selected = plan.product.id === selectedProductId;
              return (
                <Pressable
                  key={plan.product.id}
                  accessibilityRole="radio"
                  accessibilityLabel={`${formatPlanTitle(plan.product.displayName)}, ${plan.product.displayPrice}${plan.badge ? `, ${plan.badge}` : ''}`}
                  accessibilityState={{ checked: selected }}
                  disabled={processing}
                  onPress={() => selectPlan(plan)}
                  style={({ pressed }) => [
                    styles.planCard,
                    isCompact && styles.planCardCompact,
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
                        style={[
                          styles.planTitle,
                          isCompact && styles.planTitleCompact,
                          { color: tokens.text }
                        ]}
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
                      {plan.savingsBadge ? (
                        <View
                          style={[
                            styles.savingsBadge,
                            {
                              backgroundColor: tokens.chipBg,
                              borderColor: tokens.accentBorder
                            }
                          ]}
                        >
                          <Text
                            style={[
                              styles.savingsBadgeText,
                              { color: tokens.accentText }
                            ]}
                          >
                            {plan.savingsBadge}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.planSubtitle,
                        isCompact && styles.planSubtitleCompact,
                        { color: tokens.muted }
                      ]}
                    >
                      {plan.description}
                    </Text>
                  </View>

                  <View style={styles.planPriceCol}>
                    <Text
                      style={[
                        styles.planPrice,
                        isCompact && styles.planPriceCompact,
                        { color: tokens.text }
                      ]}
                    >
                      {plan.product.displayPrice}
                    </Text>
                    {plan.subPriceLabel ? (
                      <Text
                        style={[
                          styles.planSubPrice,
                          isCompact && styles.planSubPriceCompact,
                          { color: tokens.muted }
                        ]}
                      >
                        {plan.subPriceLabel}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })
          )}
        </View>

        {/* Primary Island CTA + Soft Free Option */}
        <View style={[styles.ctaGroup, isCompact && styles.ctaGroupCompact]}>
          {!(productsLoaded && displayPlans.length === 0) ? (
            <IslandButton
              title={ctaTitle}
              compact={isCompact}
              disabled={processing || !selectedPlan}
              loading={processing && !restoring}
              onPress={() => {
                if (selectedPlan) {
                  triggerShutterHaptic(prefHaptic);
                  void purchasePlan(selectedPlan);
                }
              }}
            />
          ) : null}

          {showFreeDismiss ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
              disabled={processing}
              onPress={() => {
                onBack('continue_free');
              }}
              style={({ pressed }) => [
                styles.freeDismissBtn,
                isCompact && styles.freeDismissBtnCompact,
                pressed && styles.pressed
              ]}
            >
              <Text
                style={[
                  styles.freeDismissText,
                  isCompact && styles.freeDismissTextCompact,
                  { color: tokens.muted }
                ]}
              >
                {freeDismissLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Terms · Privacy · Restore */}
        <View style={styles.linksRow}>
          <Pressable
            accessibilityRole="button"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            onPress={() =>
              setLegalDocument({
                title: 'Terms of Use',
                documentKey: 'termsOfUse'
              })
            }
            style={({ pressed }) => [
              styles.linkHit,
              isCompact && styles.linkHitCompact,
              pressed && styles.pressed
            ]}
          >
            <Text
              style={[
                styles.linkText,
                isCompact && styles.linkTextCompact,
                { color: tokens.muted }
              ]}
            >
              Terms of Use
            </Text>
          </Pressable>
          <Text style={[styles.linkDot, { color: tokens.muted }]}>·</Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            onPress={() =>
              setLegalDocument({
                title: 'Privacy Policy',
                documentKey: 'privacyPolicy'
              })
            }
            style={({ pressed }) => [
              styles.linkHit,
              isCompact && styles.linkHitCompact,
              pressed && styles.pressed
            ]}
          >
            <Text
              style={[
                styles.linkText,
                isCompact && styles.linkTextCompact,
                { color: tokens.muted }
              ]}
            >
              Privacy Policy
            </Text>
          </Pressable>
          <Text style={[styles.linkDot, { color: tokens.muted }]}>·</Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            disabled={processing}
            onPress={() => {
              void handleRestore();
            }}
            style={({ pressed }) => [
              styles.linkHit,
              isCompact && styles.linkHitCompact,
              pressed && styles.pressed
            ]}
          >
            <Text
              style={[
                styles.linkText,
                isCompact && styles.linkTextCompact,
                { color: tokens.muted }
              ]}
            >
              Restore
            </Text>
          </Pressable>
        </View>

        <View style={styles.termsBlock}>
          <Text style={[styles.termsText, { color: tokens.muted }]}>
            Subscribed users have unlimited access to all ShotCoach Pro features. Payment will be
            charged to your{' '}
            {Platform.OS === 'ios' ? 'Apple ID account' : 'Google Play account'} at purchase
            confirmation.
          </Text>
          <Text style={[styles.termsText, { color: tokens.muted }]}>
            Subscription automatically renews within 24 hours prior to the end of the current
            subscription period.
          </Text>
          <Text style={[styles.termsText, { color: tokens.muted }]}>
            Subscription may be managed and auto-renewal may be turned off by going to{' '}
            {Platform.OS === 'ios' ? 'the Settings application' : 'the Google Play Store'} after
            purchase.
          </Text>
          <Text style={[styles.termsText, { color: tokens.muted }]}>
            Any unused portion of a free trial period, if offered, will be forfeited when you
            purchase a subscription, where applicable.
          </Text>
        </View>
      </ScrollView>

      <AppWebView
        title={legalDocument?.title ?? ''}
        documentKey={legalDocument?.documentKey}
        visible={legalDocument !== null}
        onClose={() => setLegalDocument(null)}
      />

      <OpticalApertureLoadingHud
        visible={processing}
        isAnalyzing={false}
        isGeneratingImage={processing}
        autoAdvanceAllSteps
        skipCompletionFlash
        accentColor={tokens.accent}
        accentSoft={tokens.accentSoft}
        accentBorder={tokens.accentBorder}
        successColor={tokens.success}
        steps={restoring ? RESTORE_HUD_STEPS : PURCHASE_HUD_STEPS}
        analyzingHeadline={restoring ? 'Checking store receipts…' : 'Connecting to store…'}
        generatingHeadline={restoring ? 'Restoring purchases…' : 'Processing purchase…'}
        readyHeadline={restoring ? 'Purchases restored' : 'Pro unlocked'}
        footerLabel={Platform.OS === 'ios' ? 'APP STORE' : 'GOOGLE PLAY'}
      />
    </View>
  );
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
  topBarCompact: {
    paddingBottom: 5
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
  scrollContentCompact: {
    gap: 7,
    paddingTop: 0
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
  heroTagPillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    top: 8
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
  heroCounterPillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    top: 8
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
  heroCaptionCompact: {
    bottom: 19
  },
  heroHeadline: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.35,
    lineHeight: 20
  },
  heroHeadlineCompact: {
    fontSize: 15,
    lineHeight: 18
  },
  heroSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2
  },
  heroSubCompact: {
    fontSize: 11.5,
    lineHeight: 15,
    marginTop: 1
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
  benefitsCard: {
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 10
  },
  benefitsCardCompact: {
    gap: 4,
    paddingVertical: 7
  },
  benefitRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9
  },
  benefitIconWrap: {
    alignItems: 'center',
    borderRadius: 999,
    height: 18,
    justifyContent: 'center',
    width: 18
  },
  benefitIconWrapCompact: {
    height: 16,
    width: 16
  },
  benefitText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17
  },
  benefitTextCompact: {
    fontSize: 12,
    lineHeight: 16
  },
  planList: {
    gap: 6
  },
  planListCompact: {
    gap: 5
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
  planCardCompact: {
    paddingVertical: 7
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
    flexWrap: 'wrap',
    gap: 5
  },
  planTitle: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '800'
  },
  planTitleCompact: {
    fontSize: 12.5,
    lineHeight: 16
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
  savingsBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1.5
  },
  savingsBadgeText: {
    fontFamily: monoFont,
    fontSize: 8.5,
    fontWeight: '800'
  },
  planSubtitle: {
    fontSize: 11,
    marginTop: 2
  },
  planSubtitleCompact: {
    fontSize: 10.5,
    lineHeight: 14,
    marginTop: 1
  },
  planPriceCol: {
    alignItems: 'flex-end',
    flexShrink: 0
  },
  planPrice: {
    fontFamily: monoFont,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  planPriceCompact: {
    fontSize: 12
  },
  planSubPrice: {
    fontFamily: monoFont,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    marginTop: 1
  },
  planSubPriceCompact: {
    fontSize: 9.5
  },
  ctaGroup: {
    gap: 6,
    marginTop: 2
  },
  ctaGroupCompact: {
    gap: 4,
    marginTop: 0
  },
  freeDismissBtn: {
    alignItems: 'center',
    paddingVertical: 5
  },
  freeDismissBtnCompact: {
    paddingVertical: 3
  },
  freeDismissText: {
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline'
  },
  freeDismissTextCompact: {
    fontSize: 11.5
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
  retryButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderCurve: 'continuous',
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  retryButtonText: {
    fontSize: 12.5,
    fontWeight: '700'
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
  linkHitCompact: {
    paddingVertical: 2
  },
  linkText: {
    fontSize: 11.5,
    fontWeight: '600'
  },
  linkTextCompact: {
    fontSize: 11
  },
  linkDot: {
    fontSize: 12,
    fontWeight: '700'
  },
  termsBlock: {
    gap: 10,
    marginTop: 4,
    paddingHorizontal: 4
  },
  termsText: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'left'
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.97 }]
  }
});
