import { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { ArrowRight, CaretLeft, Check, Eye, EyeSlash, X } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppWebView } from '../../components/common/AppWebView';
import { OpticalApertureSpinner } from '../../components/common/OpticalApertureSpinner';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { useReduceMotion } from '../../utils/useReduceMotion';
import { triggerControlHaptic, triggerShutterHaptic } from '../camera/cameraHaptics';
import { OpticalApertureLoadingHud } from '../camera/OpticalApertureLoadingHud';
import {
  formatPlanTitle,
  getPurchaseHudSteps,
  getRestoreHudSteps,
  type PaywallScreenProps,
  periodSuffix,
  resolveBillingPeriodUnit
} from './paywallPlanUtils';
import { getPaywallV2Features, resolvePaywallV2Hero } from './paywallV2Content';
import { useI18n } from '../../i18n';
import { usePaywallController } from './usePaywallController';

const BG = '#090A09';
const SURFACE = '#141614';
const BORDER = 'rgba(255,255,255,0.10)';
const BORDER_SUBTLE = 'rgba(255,255,255,0.08)';
const LIME = '#C6FF3D';
const LIME_SOFT = 'rgba(198,255,61,0.09)';
const LIME_INK = '#101407';
const TEXT = '#FFFFFF';
const TEXT_FEATURE = '#EBECEA';
const TEXT_SEC = '#C8CBC5';
const TEXT_MUTED = '#8E938B';

const CONTENT_MAX_WIDTH = 520;

export function PaywallV2View(props: PaywallScreenProps) {
  const { onBack, paywallSource, source = 'default', onStepBack } = props;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion() ?? false;
  const { isDark } = useV3Theme();

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    RNStatusBar.setBarStyle('light-content', true);
    RNStatusBar.setTranslucent(true);
    RNStatusBar.setBackgroundColor('transparent', true);
    return () => {
      RNStatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content', true);
    };
  }, [isDark]);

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
    reassuranceLine,
    loadStoreProducts,
    selectPlan,
    purchasePlan,
    handleRestore
  } = usePaywallController({ ...props, design: 'v2' });

  const { t } = useI18n();
  const hero = useMemo(() => resolvePaywallV2Hero(paywallSource, t), [paywallSource, t]);
  const features = useMemo(() => getPaywallV2Features(t), [t]);
  const [proofActive, setProofActive] = useState(true);

  const topInset =
    Platform.OS === 'ios' ? insets.top : Math.max(insets.top, RNStatusBar.currentHeight ?? 0);
  const bottomInset = Math.max(14, insets.bottom);
  const isCompact = height < 740;
  const hasExtraHeaderCopy = Boolean(hero.tag || hero.subline);
  const heroRevealHeight = isCompact
    ? Math.round(
        hasExtraHeaderCopy
          ? Math.max(152, Math.min(196, height * 0.25))
          : Math.max(176, Math.min(220, height * 0.29))
      )
    : Math.round(
        hasExtraHeaderCopy
          ? Math.max(216, Math.min(276, height * 0.30))
          : Math.max(248, Math.min(316, height * 0.35))
      );

  const posePhotoHeight = width * (16 / 9);
  const posePhotoTop = -width * 0.06;
  const poseGuideHeight = width * 1.065;
  const poseGuideTop = posePhotoTop - width * 0.01;

  const hasToggle = Boolean(hero.beforeImage || hero.outlineImage);
  const imageTransition = reduceMotion ? 0 : 180;

  const handleToggleProof = () => {
    const next = !proofActive;
    triggerControlHaptic(prefHaptic);
    setProofActive(next);
    void TrackingManager.paywall.heroSlideInteract(next ? 1 : 0, hero.slideTag);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" translucent backgroundColor="transparent" />

      <ScrollView
        bounces={false}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
      >
        {/* Full-Bleed Contextual Hero extending down near bottom of Benefit List */}
        <View style={styles.heroStage}>
          <View pointerEvents="none" style={styles.heroBackdrop}>
            {hero.contextKey === 'pose' && hero.outlineImage ? (
              <View style={styles.heroMediaClip}>
                <ExpoImage
                  contentFit="cover"
                  source={hero.afterImage}
                  style={{
                    height: posePhotoHeight,
                    left: 0,
                    position: 'absolute',
                    top: posePhotoTop,
                    width
                  }}
                />
                {proofActive ? (
                  <ExpoImage
                    contentFit="fill"
                    source={hero.outlineImage}
                    style={{
                      height: poseGuideHeight,
                      left: 0,
                      opacity: 0.92,
                      position: 'absolute',
                      top: poseGuideTop,
                      width
                    }}
                  />
                ) : null}
              </View>
            ) : (
              <ExpoImage
                contentFit="cover"
                contentPosition={{ top: hero.contentPositionTop }}
                source={
                  proofActive || !hero.beforeImage ? hero.afterImage : hero.beforeImage
                }
                style={StyleSheet.absoluteFill}
                transition={imageTransition}
              />
            )}

            {/* Top Scrim for Floating Header Legibility */}
            <LinearGradient
              colors={['rgba(9,10,9,0.62)', 'rgba(9,10,9,0)']}
              locations={[0, 1]}
              style={[styles.topScrim, { height: topInset + 56 }]}
            />

            {/* Bottom Black Gradient Blending Hero Into Obsidian Canvas */}
            <LinearGradient
              colors={[
                'rgba(9,10,9,0)',
                'rgba(9,10,9,0.22)',
                'rgba(9,10,9,0.68)',
                'rgba(9,10,9,0.92)',
                BG
              ]}
              locations={[0, 0.28, 0.56, 0.82, 1]}
              style={styles.bottomScrim}
            />
          </View>

          {/* Floating Header Bar */}
          <View style={[styles.topBar, { top: topInset + 4 }]}>
            <View style={styles.topLeft}>
              {source !== 'onboarding' && onStepBack ? (
                <Pressable
                  accessibilityLabel="Back to onboarding"
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={onStepBack}
                  style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
                >
                  <CaretLeft color={TEXT} size={16} weight="bold" />
                </Pressable>
              ) : null}

              <View style={styles.brandRow}>
                <Text style={styles.brand}>
                  ShotCoach<Text style={styles.brandDot}>.</Text>
                </Text>
                <View style={styles.proPill}>
                  <Text style={styles.proPillText}>PRO</Text>
                </View>
              </View>
            </View>

            <Pressable
              accessibilityLabel="Close Paywall"
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => onBack('close_x')}
              style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
            >
              <X color={TEXT} size={16} weight="bold" />
            </Pressable>
          </View>

          {/* Clear Showcase Area with Viewfinder Ticks & Proof Toggle */}
          <View style={[styles.heroShowcase, { height: heroRevealHeight }]}>
            {/* Subtle Optical Viewfinder Corner Ticks */}
            <View pointerEvents="none" style={styles.tickBottomLeft} />
            <View pointerEvents="none" style={styles.tickBottomRight} />

            {/* Interactive Proof Toggle Pill */}
            {hasToggle ? (
              <View style={styles.toggleAnchor}>
                <Pressable
                  accessibilityLabel={
                    proofActive
                      ? `Showing ${hero.toggleActiveLabel}. Tap to show ${hero.toggleInactiveLabel}`
                      : `Showing ${hero.toggleInactiveLabel}. Tap to show ${hero.toggleActiveLabel}`
                  }
                  accessibilityRole="switch"
                  accessibilityState={{ checked: proofActive }}
                  hitSlop={8}
                  onPress={handleToggleProof}
                  style={({ pressed }) => [
                    styles.proofPill,
                    pressed && styles.pressed
                  ]}
                >
                  {hero.contextKey === 'pose' ? (
                    proofActive ? (
                      <Eye color={LIME} size={13} weight="bold" />
                    ) : (
                      <EyeSlash color={TEXT_SEC} size={13} weight="bold" />
                    )
                  ) : (
                    <View
                      style={[
                        styles.proofDot,
                        { backgroundColor: proofActive ? LIME : TEXT_MUTED }
                      ]}
                    />
                  )}
                  <Text style={styles.proofLabel}>
                    {proofActive ? hero.toggleActiveLabel : hero.toggleInactiveLabel}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Editorial Header & Benefit List layered over the Hero Gradient */}
          <View style={styles.bodyContainer}>
            <View style={[styles.headerBlock, !hero.tag && styles.headerBlockNoTag]}>
              {hero.tag ? <Text style={styles.microTag}>{hero.tag}</Text> : null}
              <Text
                numberOfLines={2}
                style={[styles.headline, isCompact && styles.headlineCompact]}
              >
                {hero.headline}
              </Text>
              {hero.subline ? (
                <Text style={[styles.subline, isCompact && styles.sublineCompact]}>
                  {hero.subline}
                </Text>
              ) : null}
            </View>

            {/* Compact 2×2 Feature Value Strip */}
            <View
              style={[
                styles.featureStrip,
                isCompact && styles.featureStripCompact
              ]}
            >
              <View style={styles.featureGrid}>
                {features.map(feature => (
                  <View key={feature} style={styles.featureItem}>
                    <View style={styles.featureCheckCircle}>
                      <Check color={LIME} size={10} weight="bold" />
                    </View>
                    <Text numberOfLines={1} style={styles.featureText}>
                      {feature}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </View>

        {/* Main Content Column */}
        <View style={styles.bodyContainer}>
          {/* Plan Selector */}
          <View
            accessibilityLabel="Subscription plans"
            accessibilityRole="radiogroup"
            style={[styles.planList, isCompact && styles.planListCompact]}
          >
            {!productsLoaded ? (
              <View style={styles.statusCard}>
                <OpticalApertureSpinner color={LIME} size={32} />
                <Text style={styles.statusTitle}>{t('common.loading')}</Text>
                <Text style={styles.statusBody}>
                  {Platform.OS === 'ios'
                    ? t('paywall.fetchingIos')
                    : t('paywall.fetchingAndroid')}
                </Text>
              </View>
            ) : displayPlans.length === 0 ? (
              <View style={styles.statusCard}>
                <Text style={styles.statusTitle}>{t('paywall.storeMissingTitle')}</Text>
                <Text style={styles.statusBody}>
                  {storeUnavailableMessage ?? t('paywall.storeMissingBody')}
                </Text>
                <Pressable
                  accessibilityLabel={t('common.retry')}
                  accessibilityRole="button"
                  onPress={() => {
                    void loadStoreProducts();
                  }}
                  style={({ pressed }) => [
                    styles.retryBtn,
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
                </Pressable>
              </View>
            ) : (
              displayPlans.map(plan => {
                const selected = plan.product.id === selectedProductId;
                const unit = resolveBillingPeriodUnit(plan.product);
                const secondaryPrice = plan.subPriceLabel ?? periodSuffix(unit, t);
                return (
                  <Pressable
                    key={plan.product.id}
                    accessibilityLabel={`${formatPlanTitle(plan.product.displayName)}, ${plan.product.displayPrice}${plan.badge ? `, ${plan.badge}` : ''}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    disabled={processing}
                    onPress={() => selectPlan(plan)}
                    style={({ pressed }) => [
                      styles.planCard,
                      isCompact && styles.planCardCompact,
                      selected ? styles.planCardSelected : styles.planCardUnselected,
                      processing && styles.disabledCard,
                      pressed && styles.pressed
                    ]}
                  >
                    <View
                      style={[
                        styles.radioOuter,
                        selected && styles.radioOuterSelected
                      ]}
                    >
                      {selected ? (
                        <Check color={LIME_INK} size={11} weight="bold" />
                      ) : null}
                    </View>

                    <View style={styles.planCopy}>
                      <View style={styles.planTitleRow}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.planTitle,
                            isCompact && styles.planTitleCompact
                          ]}
                        >
                          {formatPlanTitle(plan.product.displayName)}
                        </Text>
                        {plan.badge ? (
                          <View style={styles.limeBadge}>
                            <Text style={styles.limeBadgeText}>{plan.badge}</Text>
                          </View>
                        ) : null}
                        {plan.savingsBadge ? (
                          <View style={styles.outlineBadge}>
                            <Text style={styles.outlineBadgeText}>
                              {plan.savingsBadge}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.planDesc,
                          selected && { color: TEXT_SEC }
                        ]}
                      >
                        {plan.description}
                      </Text>
                    </View>

                    <View style={styles.planPriceCol}>
                      <Text
                        style={[
                          styles.planPrice,
                          isCompact && styles.planPriceCompact
                        ]}
                      >
                        {plan.product.displayPrice}
                      </Text>
                      {secondaryPrice ? (
                        <Text
                          style={[
                            styles.planSubPrice,
                            { color: selected ? LIME : TEXT_MUTED }
                          ]}
                        >
                          {secondaryPrice}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })
            )}
          </View>

          {/* App Store / Google Play Auto-Renewal Fine Print */}
          <View style={styles.termsBlock}>
            <Text style={styles.termsText}>
              {Platform.OS === 'ios'
                ? t('paywall.legalChargeIos')
                : t('paywall.legalChargeAndroid')}
            </Text>
            <Text style={styles.termsText}>{t('paywall.legalRenew')}</Text>
            <Text style={styles.termsText}>
              {Platform.OS === 'ios'
                ? t('paywall.legalManageIos')
                : t('paywall.legalManageAndroid')}
            </Text>
            <Text style={styles.termsText}>{t('paywall.legalTrialForfeit')}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Pinned Conversion Dock */}
      <View
        style={[
          styles.dock,
          {
            paddingBottom: bottomInset,
            paddingTop: isCompact ? 8 : 10
          }
        ]}
      >
        <View style={styles.dockInner}>
          <Text
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            numberOfLines={1}
            style={styles.reassurance}
          >
            {reassuranceLine}
          </Text>

          {!(productsLoaded && displayPlans.length === 0) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                busy: processing && !restoring,
                disabled: processing || !selectedPlan
              }}
              disabled={processing || !selectedPlan}
              onPress={() => {
                if (selectedPlan) {
                  triggerShutterHaptic(prefHaptic);
                  void purchasePlan(selectedPlan);
                }
              }}
              style={({ pressed }) => [
                styles.cta,
                isCompact && styles.ctaCompact,
                (processing || !selectedPlan) && styles.ctaDisabled,
                pressed && !(processing || !selectedPlan) && styles.ctaPressed
              ]}
            >
              {processing && !restoring ? (
                <OpticalApertureSpinner
                  color={LIME_INK}
                  showOuterRing={false}
                  size={22}
                  tone="onAccent"
                />
              ) : (
                <>
                  <Text numberOfLines={1} style={styles.ctaText}>
                    {ctaTitle}
                  </Text>
                  <ArrowRight color={LIME_INK} size={20} weight="bold" />
                </>
              )}
            </Pressable>
          ) : null}

          {showFreeDismiss ? (
            <Pressable
              accessibilityRole="button"
              disabled={processing}
              hitSlop={8}
              onPress={() => onBack('continue_free')}
              style={({ pressed }) => [
                styles.freeDismissBtn,
                pressed && styles.pressed
              ]}
            >
              <Text style={styles.freeDismissText}>{freeDismissLabel}</Text>
            </Pressable>
          ) : null}

          <View style={styles.linksRow}>
            <Pressable
              accessibilityRole="button"
              disabled={processing}
              hitSlop={{ bottom: 10, left: 8, right: 8, top: 10 }}
              onPress={() => {
                void handleRestore();
              }}
              style={({ pressed }) => [styles.linkHit, pressed && styles.pressed]}
            >
              <Text style={styles.linkText}>{t('paywall.restore')}</Text>
            </Pressable>
            <Text style={styles.linkDot}>·</Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={{ bottom: 10, left: 8, right: 8, top: 10 }}
              onPress={() =>
                setLegalDocument({
                  documentKey: 'termsOfUse',
                  title: t('legal.termsOfUse')
                })
              }
              style={({ pressed }) => [styles.linkHit, pressed && styles.pressed]}
            >
              <Text style={styles.linkText}>{t('legal.termsOfUse')}</Text>
            </Pressable>
            <Text style={styles.linkDot}>·</Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={{ bottom: 10, left: 8, right: 8, top: 10 }}
              onPress={() =>
                setLegalDocument({
                  documentKey: 'privacyPolicy',
                  title: t('legal.privacyPolicy')
                })
              }
              style={({ pressed }) => [styles.linkHit, pressed && styles.pressed]}
            >
              <Text style={styles.linkText}>{t('legal.privacyPolicy')}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <AppWebView
        documentKey={legalDocument?.documentKey}
        onClose={() => setLegalDocument(null)}
        title={legalDocument?.title ?? ''}
        visible={legalDocument !== null}
      />

      <OpticalApertureLoadingHud
        accentBorder="rgba(198,255,61,0.38)"
        accentColor={LIME}
        accentSoft="rgba(198,255,61,0.14)"
        analyzingHeadline={
          restoring ? 'Checking store receipts…' : 'Connecting to store…'
        }
        autoAdvanceAllSteps
        footerLabel={Platform.OS === 'ios' ? 'APP STORE' : 'GOOGLE PLAY'}
        generatingHeadline={
          restoring ? 'Restoring purchases…' : 'Processing purchase…'
        }
        isAnalyzing={false}
        isGeneratingImage={processing}
        readyHeadline={restoring ? 'Purchases restored' : 'Pro unlocked'}
        skipCompletionFlash
        steps={restoring ? getRestoreHudSteps(t) : getPurchaseHudSteps(t)}
        successColor={LIME}
        visible={processing}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: BG,
    flex: 1
  },
  scroll: {
    flex: 1
  },
  scrollContent: {
    paddingBottom: 16
  },
  heroStage: {
    position: 'relative',
    width: '100%'
  },
  heroBackdrop: {
    backgroundColor: BG,
    bottom: 4,
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    right: 0,
    top: 0
  },
  heroShowcase: {
    position: 'relative',
    width: '100%'
  },
  heroMediaClip: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden'
  },
  topScrim: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0
  },
  bottomScrim: {
    bottom: 0,
    height: '58%',
    left: 0,
    position: 'absolute',
    right: 0
  },
  tickBottomLeft: {
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderLeftWidth: 1,
    bottom: 34,
    height: 12,
    left: 16,
    position: 'absolute',
    width: 12
  },
  tickBottomRight: {
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRightWidth: 1,
    bottom: 34,
    height: 12,
    position: 'absolute',
    right: 16,
    width: 12
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 18,
    position: 'absolute',
    right: 18,
    zIndex: 10
  },
  topLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  brandRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7
  },
  brand: {
    color: TEXT,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.9,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 6
  },
  brandDot: {
    color: LIME
  },
  proPill: {
    backgroundColor: LIME,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  proPillText: {
    color: LIME_INK,
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  circleBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(9,10,9,0.58)',
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 17,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    width: 34
  },
  toggleAnchor: {
    bottom: 34,
    position: 'absolute',
    right: 34,
    zIndex: 8
  },
  proofPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(9,10,9,0.72)',
    borderColor: 'rgba(255,255,255,0.20)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 30,
    paddingHorizontal: 11,
    paddingVertical: 5
  },
  proofDot: {
    borderRadius: 3.5,
    height: 7,
    width: 7
  },
  proofLabel: {
    color: TEXT,
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.3
  },
  bodyContainer: {
    alignSelf: 'center',
    maxWidth: CONTENT_MAX_WIDTH,
    paddingHorizontal: 20,
    width: '100%'
  },
  headerBlock: {
    marginTop: -28
  },
  headerBlockNoTag: {
    marginTop: -22
  },
  microTag: {
    color: LIME,
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginBottom: 4
  },
  headline: {
    color: TEXT,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.9,
    lineHeight: 32,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 8
  },
  headlineCompact: {
    fontSize: 24,
    lineHeight: 28
  },
  subline: {
    color: TEXT_SEC,
    fontSize: 14,
    lineHeight: 19,
    marginTop: 5
  },
  sublineCompact: {
    fontSize: 13,
    lineHeight: 17,
    marginTop: 3
  },
  featureStrip: {
    backgroundColor: 'rgba(20,22,20,0.78)',
    borderColor: 'rgba(255,255,255,0.12)',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  featureStripCompact: {
    marginTop: 10,
    paddingVertical: 9
  },
  featureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8
  },
  featureItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
    paddingRight: 6,
    width: '50%'
  },
  featureCheckCircle: {
    alignItems: 'center',
    backgroundColor: LIME_SOFT,
    borderColor: 'rgba(198,255,61,0.32)',
    borderRadius: 8,
    borderWidth: 1,
    height: 16,
    justifyContent: 'center',
    width: 16
  },
  featureText: {
    color: TEXT_FEATURE,
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600'
  },
  planList: {
    gap: 9,
    marginTop: 14
  },
  planListCompact: {
    gap: 7,
    marginTop: 10
  },
  planCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    flexDirection: 'row',
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 12
  },
  planCardCompact: {
    paddingVertical: 9
  },
  planCardUnselected: {
    backgroundColor: SURFACE,
    borderColor: BORDER,
    borderWidth: 1
  },
  planCardSelected: {
    backgroundColor: LIME_SOFT,
    borderColor: LIME,
    borderWidth: 1.5
  },
  disabledCard: {
    opacity: 0.55
  },
  radioOuter: {
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 10,
    borderWidth: 1.5,
    flexShrink: 0,
    height: 20,
    justifyContent: 'center',
    width: 20
  },
  radioOuterSelected: {
    backgroundColor: LIME,
    borderColor: LIME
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
    color: TEXT,
    flexShrink: 1,
    fontSize: 14.5,
    fontWeight: '700'
  },
  planTitleCompact: {
    fontSize: 13.5
  },
  limeBadge: {
    backgroundColor: LIME,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  limeBadgeText: {
    color: LIME_INK,
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.2
  },
  outlineBadge: {
    backgroundColor: 'rgba(198,255,61,0.08)',
    borderColor: 'rgba(198,255,61,0.34)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1.5
  },
  outlineBadgeText: {
    color: LIME,
    fontFamily: monoFont,
    fontSize: 9,
    fontWeight: '800'
  },
  planDesc: {
    color: TEXT_MUTED,
    fontSize: 11.5,
    marginTop: 2
  },
  planPriceCol: {
    alignItems: 'flex-end',
    flexShrink: 0
  },
  planPrice: {
    color: TEXT,
    fontFamily: monoFont,
    fontSize: 15.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  planPriceCompact: {
    fontSize: 14.5
  },
  planSubPrice: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    marginTop: 1
  },
  statusCard: {
    backgroundColor: SURFACE,
    borderColor: BORDER,
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
    padding: 16
  },
  statusTitle: {
    color: TEXT,
    fontSize: 14.5,
    fontWeight: '700'
  },
  statusBody: {
    color: TEXT_SEC,
    fontSize: 12.5,
    lineHeight: 17
  },
  retryBtn: {
    alignSelf: 'flex-start',
    borderColor: LIME,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 8
  },
  retryBtnText: {
    color: LIME,
    fontSize: 12.5,
    fontWeight: '700'
  },
  termsBlock: {
    gap: 8,
    marginTop: 36,
    paddingBottom: 6
  },
  termsText: {
    color: TEXT_MUTED,
    fontSize: 10.5,
    lineHeight: 15
  },
  dock: {
    backgroundColor: BG,
    borderTopColor: BORDER_SUBTLE,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20
  },
  dockInner: {
    alignSelf: 'center',
    maxWidth: CONTENT_MAX_WIDTH,
    width: '100%'
  },
  reassurance: {
    color: TEXT_SEC,
    fontSize: 11.5,
    fontWeight: '500',
    marginBottom: 8,
    textAlign: 'center'
  },
  cta: {
    alignItems: 'center',
    backgroundColor: LIME,
    borderRadius: 27,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 54,
    paddingHorizontal: 20
  },
  ctaCompact: {
    borderRadius: 25,
    minHeight: 50
  },
  ctaDisabled: {
    opacity: 0.45
  },
  ctaPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }]
  },
  ctaText: {
    color: LIME_INK,
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2
  },
  freeDismissBtn: {
    alignItems: 'center',
    marginTop: 7,
    paddingVertical: 3
  },
  freeDismissText: {
    color: TEXT_MUTED,
    fontSize: 12.5,
    fontWeight: '600'
  },
  linksRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginTop: 5
  },
  linkHit: {
    paddingHorizontal: 4,
    paddingVertical: 2
  },
  linkText: {
    color: TEXT_MUTED,
    fontSize: 11,
    fontWeight: '600'
  },
  linkDot: {
    color: TEXT_MUTED,
    fontSize: 11,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.72
  }
});
