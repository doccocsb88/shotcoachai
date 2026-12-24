import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Image,
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CaretLeft } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IslandButton } from '../../components/v3/IslandButton';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import {
  COACH_MODES,
  type CoachModeId,
  ONBOARDING_FILM_STOCKS,
  ONBOARDING_POSES,
  ONBOARDING_STEP_COPY,
  ONBOARDING_STEP_COUNT
} from './onboardingData';
import { SilhouetteOpacitySlider } from './SilhouetteOpacitySlider';

interface Props {
  initialStep?: number;
  onDone: (
    reason?: 'completed' | 'skipped',
    meta?: { stepsViewedCount: number; durationSec: number }
  ) => void;
}

const STEP_NAMES: Array<'ai_coach' | 'pose_guide' | 'film_stocks'> = [
  'ai_coach',
  'pose_guide',
  'film_stocks'
];

const PAGE_GAP = 16;

function clampStep(step: number): number {
  return Math.max(0, Math.min(ONBOARDING_STEP_COUNT - 1, step));
}

export function OnboardingScreen({ initialStep = 0, onDone }: Props) {
  const { width: windowWidth } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens } = useV3Theme();
  const localizedStepCopy = ONBOARDING_STEP_COPY.map((item, idx) => ({
    ...item,
    title: t(`onboarding.step${idx + 1}.title` as 'onboarding.step1.title'),
    subtitle:
      idx === 2
        ? t('onboarding.step3.subtitle', { count: PHOTO_RECIPES.length })
        : t(`onboarding.step${idx + 1}.subtitle` as 'onboarding.step1.subtitle')
  }));

  const [stepIndex, setStepIndex] = useState<number>(() => clampStep(initialStep));
  const [coachMode, setCoachMode] = useState<CoachModeId>('full');
  const [poseIndex, setPoseIndex] = useState<number>(0);
  const [outlinesOn, setOutlinesOn] = useState<boolean>(true);
  const [outlineOpacity, setOutlineOpacity] = useState<number>(0.92);
  const [filmIndex, setFilmIndex] = useState<number>(0);
  const [measuredStageWidth, setMeasuredStageWidth] = useState<number>(0);
  const [progressTrackWidth, setProgressTrackWidth] = useState<number>(0);

  const pageAnim = useRef(new Animated.Value(clampStep(initialStep))).current;
  const pageAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const stepIndexRef = useRef<number>(clampStep(initialStep));
  const doneCalledRef = useRef(false);
  const didMountAnimRef = useRef(false);
  const startedAtMsRef = useRef<number>(Date.now());
  const viewedStepsRef = useRef<Set<number>>(new Set([clampStep(initialStep)]));

  useEffect(() => {
    const clamped = clampStep(initialStep);
    if (clamped !== stepIndexRef.current) {
      stepIndexRef.current = clamped;
      setStepIndex(clamped);
    }
  }, [initialStep]);

  useEffect(() => {
    startedAtMsRef.current = Date.now();
    void TrackingManager.onboarding.start(ONBOARDING_STEP_COUNT);
    return () => {
      pageAnimRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    stepIndexRef.current = stepIndex;
    viewedStepsRef.current.add(stepIndex);
    const stepName = STEP_NAMES[stepIndex] ?? 'ai_coach';
    void TrackingManager.onboarding.stepView(stepIndex + 1, stepName);

    if (!didMountAnimRef.current) {
      didMountAnimRef.current = true;
      return;
    }

    pageAnimRef.current?.stop();
    const anim = Animated.timing(pageAnim, {
      toValue: stepIndex,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    });
    pageAnimRef.current = anim;
    anim.start();
  }, [pageAnim, stepIndex]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stepIndexRef.current > 0) {
        const next = clampStep(stepIndexRef.current - 1);
        stepIndexRef.current = next;
        setStepIndex(next);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, []);

  const horizontalPadding = windowWidth >= 768 ? 140 : windowWidth >= 600 ? 64 : 16;
  const fallbackStageWidth = Math.max(1, windowWidth - horizontalPadding * 2);
  const stageWidth = measuredStageWidth > 0 ? measuredStageWidth : fallbackStageWidth;
  const pageStride = stageWidth + PAGE_GAP;

  const activeCopy = ONBOARDING_STEP_COPY[stepIndex] ?? ONBOARDING_STEP_COPY[0];
  const activeCoach = COACH_MODES.find(mode => mode.id === coachMode) ?? COACH_MODES[2];
  const activePose = ONBOARDING_POSES[poseIndex] ?? ONBOARDING_POSES[0];
  const activeFilm = ONBOARDING_FILM_STOCKS[filmIndex] ?? ONBOARDING_FILM_STOCKS[0];

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width <= 0) return;
    setMeasuredStageWidth(prev => (Math.abs(width - prev) > 0.5 ? width : prev));
  }, []);

  const handleProgressTrackLayout = useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width <= 0) return;
    setProgressTrackWidth(prev => (Math.abs(width - prev) > 0.5 ? width : prev));
  }, []);

  const goToStep = useCallback((nextStep: number) => {
    const clamped = clampStep(nextStep);
    stepIndexRef.current = clamped;
    setStepIndex(clamped);
  }, []);

  const handleBack = useCallback(() => {
    const next = clampStep(stepIndexRef.current - 1);
    stepIndexRef.current = next;
    setStepIndex(next);
  }, []);

  const handleSkip = useCallback(() => {
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    const durationSec = Math.round((Date.now() - startedAtMsRef.current) / 1000);
    void TrackingManager.onboarding.skip(stepIndexRef.current + 1, durationSec);
    onDone('skipped', {
      stepsViewedCount: viewedStepsRef.current.size,
      durationSec
    });
  }, [onDone]);

  const handleContinue = useCallback(() => {
    if (stepIndexRef.current < ONBOARDING_STEP_COUNT - 1) {
      const next = clampStep(stepIndexRef.current + 1);
      stepIndexRef.current = next;
      setStepIndex(next);
      return;
    }
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    const durationSec = Math.round((Date.now() - startedAtMsRef.current) / 1000);
    onDone('completed', {
      stepsViewedCount: viewedStepsRef.current.size,
      durationSec
    });
  }, [onDone]);

  const handleSelectCoachMode = useCallback((id: CoachModeId) => {
    setCoachMode(id);
    void TrackingManager.onboarding.interact(1, 'coach_mode', id);
  }, []);

  const handleSelectPose = useCallback((index: number) => {
    setPoseIndex(index);
    const pose = ONBOARDING_POSES[index];
    if (pose) {
      void TrackingManager.onboarding.interact(2, 'pose_switch', pose.id);
    }
  }, []);

  const handleToggleOutlines = useCallback(() => {
    setOutlinesOn(prev => {
      const next = !prev;
      void TrackingManager.onboarding.interact(2, 'outline_toggle', next ? 'on' : 'off');
      return next;
    });
  }, []);

  const handleOpacityChange = useCallback((nextValue: number) => {
    setOutlinesOn(prev => {
      if (!prev) {
        void TrackingManager.onboarding.interact(2, 'outline_toggle', 'on');
      }
      return true;
    });
    setOutlineOpacity(nextValue);
  }, []);

  const handleSelectFilm = useCallback((index: number) => {
    setFilmIndex(index);
    const film = ONBOARDING_FILM_STOCKS[index];
    if (film) {
      void TrackingManager.onboarding.interact(3, 'film_preview', film.id);
    }
  }, []);

  const trackTranslateX = useMemo(
    () =>
      pageAnim.interpolate({
        inputRange: [0, 1, 2],
        outputRange: [0, -pageStride, -pageStride * 2]
      }),
    [pageAnim, pageStride]
  );

  const progressTranslateX = useMemo(
    () =>
      pageAnim.interpolate({
        inputRange: [0, 1, 2],
        outputRange: [-(progressTrackWidth * 2) / 3, -progressTrackWidth / 3, 0]
      }),
    [pageAnim, progressTrackWidth]
  );

  const totalTrackWidth =
    stageWidth * ONBOARDING_STEP_COUNT + PAGE_GAP * (ONBOARDING_STEP_COUNT - 1);

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: tokens.bg,
          paddingBottom: Math.max(insets.bottom, 18),
          paddingHorizontal: horizontalPadding,
          paddingTop: topInset + 6
        }
      ]}
    >
      {/* Top Bar: Back + Step Pill + Progress Track + Skip */}
      <View style={styles.topRow}>
        <View style={styles.topLeftGroup}>
          {stepIndex > 0 ? (
            <Pressable
              accessibilityLabel={t('common.back')}
              accessibilityRole="button"
              hitSlop={6}
              onPress={handleBack}
              style={({ pressed }) => [
                styles.backBtn,
                pressed && styles.pressed
              ]}
            >
              <CaretLeft size={18} color={tokens.text} weight="bold" />
            </Pressable>
          ) : null}

          <View
            style={[
              styles.stepPill,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              }
            ]}
          >
            <Text style={[styles.stepPillText, { color: tokens.accentText }]}>
              {activeCopy.stepLabel}
            </Text>
          </View>
        </View>

        <View
          onLayout={handleProgressTrackLayout}
          style={[styles.progressTrack, { backgroundColor: tokens.tray }]}
        >
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: tokens.accent },
              progressTrackWidth > 0
                ? {
                    width: progressTrackWidth,
                    transform: [{ translateX: progressTranslateX }]
                  }
                : {
                    width: `${((stepIndex + 1) / ONBOARDING_STEP_COUNT) * 100}%`
                  }
            ]}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={handleSkip}
          style={({ pressed }) => [
            styles.skipBtn,
            pressed && styles.pressed
          ]}
        >
          <Text style={[styles.skipText, { color: tokens.text }]}>{t('onboarding.skip')}</Text>
        </Pressable>
      </View>

      {/* Center Interactive Borderless Stage (all 3 steps pre-mounted for glitch-free transitions) */}
      <View onLayout={handleStageLayout} style={styles.stageWrap}>
        <Animated.View
          style={[
            styles.stageTrack,
            {
              width: totalTrackWidth,
              transform: [{ translateX: trackTranslateX }]
            }
          ]}
        >
          {/* Step 0: AI Photo Coach */}
          <View
            accessibilityElementsHidden={stepIndex !== 0}
            importantForAccessibility={stepIndex === 0 ? 'yes' : 'no-hide-descendants'}
            pointerEvents={stepIndex === 0 ? 'auto' : 'none'}
            style={[styles.stagePage, { width: stageWidth, marginRight: PAGE_GAP }]}
          >
            <View style={styles.stageViewport}>
              {COACH_MODES.map(mode => (
                <Image
                  key={mode.id}
                  fadeDuration={0}
                  resizeMode="cover"
                  source={mode.image}
                  style={[
                    StyleSheet.absoluteFillObject,
                    styles.fullImage,
                    { opacity: mode.id === coachMode ? 1 : 0 }
                  ]}
                />
              ))}

              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.80)']}
                locations={[0.45, 1]}
                pointerEvents="none"
                style={styles.bottomScrim}
              />

              <View pointerEvents="none" style={styles.stageCaptionWrap}>
                <Text style={styles.stageCueText}>{activeCoach.cue}</Text>
              </View>
            </View>

            <View style={styles.stagePillsRow}>
              {COACH_MODES.map(mode => {
                const selected = mode.id === coachMode;
                return (
                  <Pressable
                    key={mode.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectCoachMode(mode.id)}
                    style={({ pressed }) => [
                      styles.stagePillBtn,
                      selected
                        ? { backgroundColor: tokens.accent, borderColor: tokens.accent }
                        : { backgroundColor: tokens.chipBg, borderColor: tokens.chipBorder },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.stagePillText,
                        { color: selected ? tokens.onAccent : tokens.text }
                      ]}
                    >
                      {mode.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Step 1: Pose Guides */}
          <View
            accessibilityElementsHidden={stepIndex !== 1}
            importantForAccessibility={stepIndex === 1 ? 'yes' : 'no-hide-descendants'}
            pointerEvents={stepIndex === 1 ? 'auto' : 'none'}
            style={[styles.stagePage, { width: stageWidth, marginRight: PAGE_GAP }]}
          >
            <View style={styles.stageViewport}>
              {ONBOARDING_POSES.map((pose, idx) => {
                const visible = idx === poseIndex;
                return (
                  <Image
                    key={pose.id}
                    fadeDuration={0}
                    resizeMode="cover"
                    source={pose.image}
                    style={[
                      StyleSheet.absoluteFillObject,
                      styles.fullImage,
                      { opacity: visible ? 1 : 0 }
                    ]}
                  />
                );
              })}

              <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
                {ONBOARDING_POSES.map((pose, idx) => {
                  const visible = idx === poseIndex && outlinesOn;
                  return (
                    <Image
                      key={`${pose.id}-outline`}
                      fadeDuration={0}
                      resizeMode="cover"
                      source={pose.outline}
                      style={[
                        StyleSheet.absoluteFillObject,
                        styles.fullImage,
                        { opacity: visible ? outlineOpacity : 0 }
                      ]}
                    />
                  );
                })}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: outlinesOn }}
                onPress={handleToggleOutlines}
                style={({ pressed }) => [
                  styles.hudTag,
                  styles.hudTopRight,
                  outlinesOn
                    ? {
                        backgroundColor: tokens.accent,
                        borderColor: tokens.accent
                      }
                    : {
                        backgroundColor: 'rgba(15,23,42,0.82)',
                        borderColor: 'rgba(255,255,255,0.22)'
                      },
                  pressed && styles.pressed
                ]}
              >
                <Text
                  style={[
                    styles.hudTagText,
                    { color: outlinesOn ? tokens.onAccent : '#FFFFFF' }
                  ]}
                >
                  {outlinesOn ? t('onboarding.outlinesOn') : t('onboarding.outlinesOff')}
                </Text>
              </Pressable>

              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.80)']}
                locations={[0.45, 1]}
                pointerEvents="none"
                style={styles.bottomScrim}
              />

              <View pointerEvents="none" style={styles.stageCaptionWrap}>
                <Text style={styles.stagePoseMeta}>{activePose.meta}</Text>
              </View>
            </View>

            <View style={styles.stagePillsRow}>
              {ONBOARDING_POSES.map((pose, idx) => {
                const selected = idx === poseIndex;
                return (
                  <Pressable
                    key={pose.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectPose(idx)}
                    style={({ pressed }) => [
                      styles.stagePillBtn,
                      selected
                        ? { backgroundColor: tokens.accent, borderColor: tokens.accent }
                        : { backgroundColor: tokens.chipBg, borderColor: tokens.chipBorder },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.stagePillText,
                        { color: selected ? tokens.onAccent : tokens.text }
                      ]}
                    >
                      {pose.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <SilhouetteOpacitySlider
              outlinesOn={outlinesOn}
              value={outlineOpacity}
              onChange={handleOpacityChange}
            />
          </View>

          {/* Step 2: Optical Film Stocks */}
          <View
            accessibilityElementsHidden={stepIndex !== 2}
            importantForAccessibility={stepIndex === 2 ? 'yes' : 'no-hide-descendants'}
            pointerEvents={stepIndex === 2 ? 'auto' : 'none'}
            style={[styles.stagePage, { width: stageWidth }]}
          >
            <View style={styles.stageViewport}>
              {ONBOARDING_FILM_STOCKS.map((film, idx) => (
                <Image
                  key={film.id}
                  fadeDuration={0}
                  resizeMode="cover"
                  source={film.image}
                  style={[
                    StyleSheet.absoluteFillObject,
                    styles.fullImage,
                    { opacity: idx === filmIndex ? 1 : 0 }
                  ]}
                />
              ))}

              <View
                style={[
                  styles.hudTag,
                  styles.hudTopLeft,
                  {
                    backgroundColor: 'rgba(15,23,42,0.80)',
                    borderColor: 'rgba(255,255,255,0.18)'
                  }
                ]}
              >
                <Text style={[styles.hudTagText, { color: '#FFFFFF' }]}>
                  {t('onboarding.identityLocked')}
                </Text>
              </View>

              <View pointerEvents="none" style={styles.swatchRowTopRight}>
                {activeFilm.swatches.map((hex, i) => (
                  <View
                    key={`${activeFilm.id}-${i}`}
                    style={[styles.swatchCircle, { backgroundColor: hex }]}
                  />
                ))}
              </View>

              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.84)']}
                locations={[0.42, 1]}
                pointerEvents="none"
                style={styles.bottomScrim}
              />

              <View pointerEvents="none" style={styles.stageCaptionWrap}>
                <Text style={styles.filmTitle}>{activeFilm.label}</Text>
                <Text style={styles.filmSpec}>{activeFilm.stock}</Text>
              </View>
            </View>

            <ScrollView
              horizontal
              contentContainerStyle={styles.filmPillsRow}
              showsHorizontalScrollIndicator={false}
              style={styles.filmPillsScroll}
            >
              {ONBOARDING_FILM_STOCKS.map((film, idx) => {
                const selected = idx === filmIndex;
                return (
                  <Pressable
                    key={film.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectFilm(idx)}
                    style={({ pressed }) => [
                      styles.filmPillBtn,
                      selected
                        ? { backgroundColor: tokens.accent, borderColor: tokens.accent }
                        : { backgroundColor: tokens.chipBg, borderColor: tokens.chipBorder },
                      pressed && styles.pressed
                    ]}
                  >
                    <View
                      style={[
                        styles.filmPillDot,
                        { backgroundColor: film.swatches[0] }
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.filmPillText,
                        { color: selected ? tokens.onAccent : tokens.text }
                      ]}
                    >
                      {film.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Animated.View>
      </View>

      {/* Bottom Copy & Thumb-Zone Footer */}
      <View style={styles.bottomBlock}>
        <View style={styles.copyViewport}>
          <Animated.View
            style={[
              styles.copyTrack,
              {
                width: totalTrackWidth,
                transform: [{ translateX: trackTranslateX }]
              }
            ]}
          >
            {localizedStepCopy.map((item, idx) => (
              <View
                key={item.stepLabel}
                accessibilityElementsHidden={stepIndex !== idx}
                importantForAccessibility={stepIndex === idx ? 'yes' : 'no-hide-descendants'}
                style={[
                  styles.copyBlock,
                  {
                    width: stageWidth,
                    marginRight: idx < ONBOARDING_STEP_COUNT - 1 ? PAGE_GAP : 0
                  }
                ]}
              >
                <Text style={[styles.title, { color: tokens.text }]}>
                  {item.title}
                </Text>
                <Text style={[styles.subtitle, { color: tokens.muted }]}>
                  {item.subtitle}
                </Text>
              </View>
            ))}
          </Animated.View>
        </View>

        <View style={styles.footerRow}>
          <View style={styles.dotsRow}>
            {ONBOARDING_STEP_COPY.map((item, idx) => {
              const active = idx === stepIndex;
              return (
                <Pressable
                  key={item.stepLabel}
                  accessibilityLabel={`Step ${idx + 1}`}
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => goToStep(idx)}
                  style={[
                    styles.dot,
                    active
                      ? { backgroundColor: tokens.accent, width: 22 }
                      : { backgroundColor: tokens.chipBorder, width: 7 }
                  ]}
                />
              );
            })}
          </View>

          <IslandButton
            title={t('common.continue')}
            onPress={handleContinue}
            style={styles.ctaButton}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    gap: 14
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    minHeight: 36
  },
  topLeftGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  backBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
    minWidth: 32
  },
  stepPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  stepPillText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    letterSpacing: 0.2
  },
  progressTrack: {
    borderRadius: 999,
    flex: 1,
    height: 4,
    overflow: 'hidden'
  },
  progressFill: {
    borderRadius: 999,
    height: '100%'
  },
  skipBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
    minWidth: 44,
    paddingHorizontal: 4
  },
  skipText: {
    fontSize: 14,
    fontWeight: '700'
  },
  stageWrap: {
    flex: 1,
    minHeight: 180,
    overflow: 'hidden'
  },
  stageTrack: {
    flex: 1,
    flexDirection: 'row'
  },
  stagePage: {
    height: '100%'
  },
  stageViewport: {
    backgroundColor: '#15171B',
    borderCurve: 'continuous',
    borderRadius: 20,
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    position: 'relative'
  },
  fullImage: {
    height: '100%',
    width: '100%'
  },
  hudTag: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    position: 'absolute',
    zIndex: 5
  },
  hudTopLeft: {
    left: 10,
    top: 10
  },
  hudTopRight: {
    right: 10,
    top: 10
  },
  hudTagText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  swatchRowTopRight: {
    flexDirection: 'row',
    gap: 4,
    position: 'absolute',
    right: 10,
    top: 11,
    zIndex: 5
  },
  swatchCircle: {
    borderColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 1.5,
    height: 12,
    width: 12
  },
  bottomScrim: {
    bottom: 0,
    height: '48%',
    left: 0,
    position: 'absolute',
    right: 0
  },
  stageCaptionWrap: {
    bottom: 0,
    left: 0,
    paddingBottom: 16,
    paddingHorizontal: 16,
    position: 'absolute',
    right: 0,
    zIndex: 4
  },
  stageCueText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20
  },
  stagePoseMeta: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700'
  },
  filmTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800'
  },
  filmSpec: {
    color: 'rgba(255,255,255,0.86)',
    fontFamily: monoFont,
    fontSize: 10.5,
    marginTop: 2
  },
  stagePillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10
  },
  stagePillBtn: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 8
  },
  stagePillText: {
    fontSize: 12,
    fontWeight: '700'
  },
  filmPillsScroll: {
    flexGrow: 0,
    flexShrink: 0
  },
  filmPillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10
  },
  filmPillBtn: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    height: 36,
    paddingHorizontal: 12
  },
  filmPillDot: {
    borderRadius: 999,
    height: 9,
    width: 9
  },
  filmPillText: {
    fontSize: 12,
    fontWeight: '700'
  },
  bottomBlock: {
    gap: 14
  },
  copyViewport: {
    overflow: 'hidden'
  },
  copyTrack: {
    flexDirection: 'row'
  },
  copyBlock: {
    gap: 5
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.55,
    lineHeight: 26
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18.5
  },
  footerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    justifyContent: 'space-between'
  },
  dotsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5
  },
  dot: {
    borderRadius: 999,
    height: 7
  },
  ctaButton: {
    minWidth: 164
  },
  pressed: {
    opacity: 0.72
  }
});
