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
import { LinearGradient } from 'expo-linear-gradient';
import { CaretLeft } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { prepareAdsTrackingForOnboarding } from '../../services/ads/mobileAds';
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

function clampStep(step: number): number {
  return Math.max(0, Math.min(ONBOARDING_STEP_COUNT - 1, step));
}

export function OnboardingScreen({ initialStep = 0, onDone }: Props) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens } = useV3Theme();

  const [stepIndex, setStepIndex] = useState<number>(() => clampStep(initialStep));
  const [coachMode, setCoachMode] = useState<CoachModeId>('full');
  const [poseIndex, setPoseIndex] = useState<number>(0);
  const [outlinesOn, setOutlinesOn] = useState<boolean>(true);
  const [outlineOpacity, setOutlineOpacity] = useState<number>(0.92);
  const [filmIndex, setFilmIndex] = useState<number>(0);

  const stageAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value((clampStep(initialStep) + 1) / ONBOARDING_STEP_COUNT)).current;
  const didMountAnimRef = useRef(false);
  const startedAtMsRef = useRef<number>(Date.now());
  const viewedStepsRef = useRef<Set<number>>(new Set([clampStep(initialStep)]));

  useEffect(() => {
    setStepIndex(clampStep(initialStep));
  }, [initialStep]);

  useEffect(() => {
    void prepareAdsTrackingForOnboarding();
    startedAtMsRef.current = Date.now();
    void TrackingManager.onboarding.start(ONBOARDING_STEP_COUNT);
  }, []);

  useEffect(() => {
    viewedStepsRef.current.add(stepIndex);
    const stepName = STEP_NAMES[stepIndex] ?? 'ai_coach';
    void TrackingManager.onboarding.stepView(stepIndex + 1, stepName);

    Animated.timing(progressAnim, {
      toValue: (stepIndex + 1) / ONBOARDING_STEP_COUNT,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false
    }).start();

    if (!didMountAnimRef.current) {
      didMountAnimRef.current = true;
      return;
    }

    stageAnim.setValue(0);
    Animated.timing(stageAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    }).start();
  }, [progressAnim, stageAnim, stepIndex]);

  const horizontalPadding = windowWidth >= 768 ? 140 : windowWidth >= 600 ? 64 : 16;
  const baseStageHeight = Math.round(Math.min(Math.max(windowHeight * 0.43, 276), 440));
  const stageHeight = stepIndex === 1 ? Math.max(246, baseStageHeight - 34) : baseStageHeight;

  const activeCopy = ONBOARDING_STEP_COPY[stepIndex] ?? ONBOARDING_STEP_COPY[0];
  const activeCoach = COACH_MODES.find(mode => mode.id === coachMode) ?? COACH_MODES[2];
  const activePose = ONBOARDING_POSES[poseIndex] ?? ONBOARDING_POSES[0];
  const activeFilm = ONBOARDING_FILM_STOCKS[filmIndex] ?? ONBOARDING_FILM_STOCKS[0];

  const goToStep = useCallback((nextStep: number) => {
    setStepIndex(clampStep(nextStep));
  }, []);

  const handleBack = useCallback(() => {
    setStepIndex(prev => clampStep(prev - 1));
  }, []);

  const handleSkip = useCallback(() => {
    const durationSec = Math.round((Date.now() - startedAtMsRef.current) / 1000);
    void TrackingManager.onboarding.skip(stepIndex + 1, durationSec);
    onDone('skipped', {
      stepsViewedCount: viewedStepsRef.current.size,
      durationSec
    });
  }, [onDone, stepIndex]);

  const handleContinue = useCallback(() => {
    if (stepIndex < ONBOARDING_STEP_COUNT - 1) {
      setStepIndex(stepIndex + 1);
      return;
    }
    const durationSec = Math.round((Date.now() - startedAtMsRef.current) / 1000);
    onDone('completed', {
      stepsViewedCount: viewedStepsRef.current.size,
      durationSec
    });
  }, [onDone, stepIndex]);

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

  const animatedStageStyle = {
    opacity: stageAnim,
    transform: [
      {
        translateY: stageAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [8, 0]
        })
      }
    ]
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%']
  });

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
              accessibilityLabel="Back"
              accessibilityRole="button"
              onPress={handleBack}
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

        <View style={[styles.progressTrack, { backgroundColor: tokens.tray }]}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                backgroundColor: tokens.accent,
                width: progressWidth
              }
            ]}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleSkip}
          style={({ pressed }) => [
            styles.skipPill,
            {
              backgroundColor: tokens.chipBg,
              borderColor: tokens.chipBorder
            },
            pressed && styles.pressed
          ]}
        >
          <Text style={[styles.skipText, { color: tokens.text }]}>Skip</Text>
        </Pressable>
      </View>

      {/* Center Interactive Double-Bezel Stage */}
      <Animated.View style={animatedStageStyle}>
        <DoubleBezel coreStyle={styles.bezelCore}>
          {stepIndex === 0 ? (
            <>
              <View style={[styles.stageViewport, { height: stageHeight }]}>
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

                <View
                  style={[
                    styles.hudTag,
                    styles.hudTopLeft,
                    {
                      backgroundColor: activeCoach.hudBg,
                      borderColor: activeCoach.hudBorder
                    }
                  ]}
                >
                  <Text style={[styles.hudTagText, { color: activeCoach.hudColor }]}>
                    {activeCoach.hudTag}
                  </Text>
                </View>

                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.82)']}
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
            </>
          ) : stepIndex === 1 ? (
            <>
              <View style={[styles.stageViewport, { height: stageHeight }]}>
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
                    {outlinesOn ? 'OUTLINES ON' : 'OUTLINES OFF'}
                  </Text>
                </Pressable>

                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.82)']}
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
            </>
          ) : (
            <>
              <View style={[styles.stageViewport, { height: stageHeight }]}>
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
                    IDENTITY LOCKED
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
            </>
          )}
        </DoubleBezel>
      </Animated.View>

      {/* Bottom Copy & Thumb-Zone Footer */}
      <View style={styles.bottomBlock}>
        <Animated.View style={[styles.copyBlock, animatedStageStyle]}>
          <Text style={[styles.title, { color: tokens.text }]}>
            {activeCopy.title}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.muted }]}>
            {activeCopy.subtitle}
          </Text>
        </Animated.View>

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
            title="Continue"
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
    justifyContent: 'space-between'
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between'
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
    height: 28,
    justifyContent: 'center',
    width: 30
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
  skipPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    paddingHorizontal: 12
  },
  skipText: {
    fontSize: 12,
    fontWeight: '700'
  },
  bezelCore: {
    padding: 7
  },
  stageViewport: {
    backgroundColor: '#06080C',
    borderCurve: 'continuous',
    borderRadius: 17,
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
    height: '55%',
    left: 0,
    position: 'absolute',
    right: 0
  },
  stageCaptionWrap: {
    bottom: 0,
    left: 0,
    paddingBottom: 11,
    paddingHorizontal: 12,
    position: 'absolute',
    right: 0,
    zIndex: 4
  },
  stageCueText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16.5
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
    gap: 6,
    paddingHorizontal: 2,
    paddingTop: 8
  },
  stagePillBtn: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    height: 32,
    justifyContent: 'center',
    paddingHorizontal: 6
  },
  stagePillText: {
    fontSize: 11.5,
    fontWeight: '700'
  },
  filmPillsRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 2,
    paddingTop: 8
  },
  filmPillBtn: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    height: 32,
    paddingHorizontal: 11
  },
  filmPillDot: {
    borderRadius: 999,
    height: 9,
    width: 9
  },
  filmPillText: {
    fontSize: 11,
    fontWeight: '700'
  },
  bottomBlock: {
    gap: 14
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
