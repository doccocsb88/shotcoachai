import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Image,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Line, Path } from 'react-native-svg';

import { monoFont, V3_THEMES } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { triggerControlHaptic, triggerShutterHaptic } from '../camera/cameraHaptics';
import {
  CopyRise,
  PhotoReveal,
  PoseOutlineLock,
  ShutterPing,
  SlidingNeedle,
  useReduceMotion
} from './onboardingMotion';
import {
  VIEWFINDER_COACH_MODES,
  VIEWFINDER_FILM_BODY,
  VIEWFINDER_FILM_LOOKS,
  VIEWFINDER_MOTION_FILMS,
  VIEWFINDER_POSE_COPY,
  VIEWFINDER_POSES,
  VIEWFINDER_STEP_COUNT,
  VIEWFINDER_STORIES
} from './viewfinderOnboardingData';

import { LiveAnalysisOnboarding } from './LiveAnalysisOnboarding';

interface Props {
  liveAnalysis?: boolean;
  initialStep?: number;
  /** v3: autoplayed page stories and animated photo changes. Off keeps v2 as is. */
  motion?: boolean;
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

const COACH_IMAGES = VIEWFINDER_COACH_MODES.map(mode => mode.image);
const POSE_IMAGES = VIEWFINDER_POSES.map(pose => pose.image);
const FILM_IMAGES = VIEWFINDER_MOTION_FILMS.map(film => film.image);
const DIAL_PAD_STANDARD = 18;
const DIAL_PAD_FILM = 8;
const RETICLE_W = 67;
const RETICLE_H = 77;
const RETICLE_PATHS = [
  'M 1 15 L 1 6 A 5 5 0 0 1 6 1 L 15 1',
  'M 52 1 L 61 1 A 5 5 0 0 1 66 6 L 66 15',
  'M 66 62 L 66 71 A 5 5 0 0 1 61 76 L 52 76',
  'M 15 76 L 6 76 A 5 5 0 0 1 1 71 L 1 62'
].join(' ');

function clampStep(step: number): number {
  return Math.max(0, Math.min(VIEWFINDER_STEP_COUNT - 1, step));
}

export function ViewfinderOnboardingScreen({
  initialStep = 0,
  motion = false,
  liveAnalysis = false,
  onDone
}: Props) {
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens: appTokens, isDark: appIsDark, prefHaptic } = useV3Theme();
  const getCoachTitle = (idx: number) =>
    idx === 0
      ? t('onboarding.vf.coach.original.title')
      : idx === 1
        ? t('onboarding.vf.coach.pose.title')
        : t('onboarding.vf.coach.full.title');
  const getCoachBody = (idx: number, isMotion: boolean) =>
    idx === 0
      ? isMotion
        ? t('onboarding.vf.coach.original.motionBody')
        : t('onboarding.vf.coach.original.body')
      : idx === 1
        ? isMotion
          ? t('onboarding.vf.coach.pose.motionBody')
          : t('onboarding.vf.coach.pose.body')
        : t('onboarding.vf.coach.full.body');
  const tokens = appIsDark ? appTokens : V3_THEMES.gunmetal_cyan;

  const [stepIndex, setStepIndex] = useState<number>(() => clampStep(initialStep));
  const [coachIndex, setCoachIndex] = useState<number>(motion ? 0 : 2);
  const [poseIndex, setPoseIndex] = useState<number>(0);
  const [outlinesOn, setOutlinesOn] = useState<boolean>(true);
  const [filmIndex, setFilmIndex] = useState<number>(0);
  const films = motion ? VIEWFINDER_MOTION_FILMS : VIEWFINDER_FILM_LOOKS;
  const [figureSize, setFigureSize] = useState({ width: 0, height: 0 });
  const [dialWidth, setDialWidth] = useState(0);
  const [copyColWidth, setCopyColWidth] = useState(0);
  const [storyDoneStep, setStoryDoneStep] = useState(-1);
  const reduceMotionSetting = useReduceMotion();
  const reduceMotion = reduceMotionSetting ?? false;

  const startedAtMsRef = useRef<number>(Date.now());
  const viewedStepsRef = useRef<Set<number>>(new Set([clampStep(initialStep)]));
  const didMountStepAnimRef = useRef(false);
  const didMountOutlineRef = useRef(false);
  const reticleInitializedRef = useRef(false);
  const stepIndexRef = useRef<number>(clampStep(initialStep));
  const doneCalledRef = useRef(false);
  const playedStoriesRef = useRef<Set<number>>(new Set());
  const storyTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const stepAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const reticleAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const outlineAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const stepAnim = useRef(new Animated.Value(clampStep(initialStep))).current;
  const reticleX = useRef(new Animated.Value(0)).current;
  const reticleY = useRef(new Animated.Value(0)).current;
  const outlineSwitchAnim = useRef(new Animated.Value(1)).current;
  const reticleScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const clamped = clampStep(initialStep);
    if (clamped !== stepIndexRef.current) {
      stepIndexRef.current = clamped;
      setStepIndex(clamped);
    }
  }, [initialStep]);

  useEffect(() => {
    startedAtMsRef.current = Date.now();
    void TrackingManager.onboarding.start(VIEWFINDER_STEP_COUNT);
    return () => {
      stepAnimRef.current?.stop();
      reticleAnimRef.current?.stop();
      outlineAnimRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    stepIndexRef.current = stepIndex;
    viewedStepsRef.current.add(stepIndex);
    const stepName = STEP_NAMES[stepIndex] ?? 'ai_coach';
    void TrackingManager.onboarding.stepView(stepIndex + 1, stepName);

    if (liveAnalysis || !didMountStepAnimRef.current) {
      didMountStepAnimRef.current = true;
      return;
    }

    stepAnimRef.current?.stop();
    const anim = Animated.timing(stepAnim, {
      toValue: stepIndex,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    });
    stepAnimRef.current = anim;
    anim.start();
  }, [liveAnalysis, stepAnim, stepIndex]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stepIndexRef.current > 0) {
        triggerControlHaptic(prefHaptic);
        const next = clampStep(stepIndexRef.current - 1);
        stepIndexRef.current = next;
        setStepIndex(next);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [prefHaptic]);

  const stopStory = useCallback(() => {
    storyTimersRef.current.forEach(clearTimeout);
    storyTimersRef.current = [];
  }, []);

  // Each page tells its story once, on first visit; any tap hands control to the user.
  useEffect(() => {
    if (liveAnalysis || !motion || reduceMotionSetting === null || playedStoriesRef.current.has(stepIndex)) return;
    playedStoriesRef.current.add(stepIndex);
    const story = VIEWFINDER_STORIES[stepIndex];
    const select = stepIndex === 0 ? setCoachIndex : setFilmIndex;
    if (reduceMotionSetting) {
      story.beats.slice(-1).forEach(beat => select(beat.index));
      return;
    }
    storyTimersRef.current = [
      ...story.beats.map(beat => setTimeout(() => select(beat.index), beat.atMs)),
      setTimeout(() => setStoryDoneStep(stepIndex), story.endMs)
    ];
    return stopStory;
  }, [liveAnalysis, motion, reduceMotionSetting, stepIndex, stopStory]);

  const activeCoach = VIEWFINDER_COACH_MODES[coachIndex] ?? VIEWFINDER_COACH_MODES[2];
  const activePose = VIEWFINDER_POSES[poseIndex] ?? VIEWFINDER_POSES[0];
  const activeFilm = films[filmIndex] ?? films[0];

  useEffect(() => {
    if (figureSize.width <= 0 || figureSize.height <= 0) return;
    const targetX = activeCoach.reticle.leftPct * figureSize.width - RETICLE_W / 2;
    const targetY = activeCoach.reticle.topPct * figureSize.height - RETICLE_H / 2;

    if (!reticleInitializedRef.current) {
      reticleInitializedRef.current = true;
      reticleX.setValue(targetX);
      reticleY.setValue(targetY);
      return;
    }

    reticleAnimRef.current?.stop();
    const move = Animated.parallel([
      Animated.spring(reticleX, {
        toValue: targetX,
        tension: 120,
        friction: 14,
        useNativeDriver: true
      }),
      Animated.spring(reticleY, {
        toValue: targetY,
        tension: 120,
        friction: 14,
        useNativeDriver: true
      })
    ]);
    // v3: let the scan line pass her face first, then hunt and lock focus.
    const anim =
      motion && !reduceMotion
        ? Animated.sequence([
            Animated.timing(reticleScale, { toValue: 1.3, duration: 350, useNativeDriver: true }),
            Animated.parallel([
              move,
              Animated.spring(reticleScale, {
                toValue: 1,
                tension: 120,
                friction: 9,
                useNativeDriver: true
              })
            ])
          ])
        : move;
    reticleAnimRef.current = anim;
    anim.start();
  }, [activeCoach.reticle.leftPct, activeCoach.reticle.topPct, figureSize.height, figureSize.width, motion, reduceMotion, reticleScale, reticleX, reticleY]);

  useEffect(() => {
    if (!didMountOutlineRef.current) {
      didMountOutlineRef.current = true;
      return;
    }
    outlineAnimRef.current?.stop();
    const anim = Animated.timing(outlineSwitchAnim, {
      toValue: outlinesOn ? 1 : 0,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    });
    outlineAnimRef.current = anim;
    anim.start();
  }, [outlineSwitchAnim, outlinesOn]);

  const handleFigureLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setFigureSize(prev =>
      Math.abs(width - prev.width) > 0.5 || Math.abs(height - prev.height) > 0.5
        ? { width, height }
        : prev
    );
  }, []);

  const handleDialLayout = useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width <= 0) return;
    setDialWidth(prev => (Math.abs(width - prev) > 0.5 ? width : prev));
  }, []);

  const handleCopyColLayout = useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width <= 0) return;
    setCopyColWidth(prev => (Math.abs(width - prev) > 0.5 ? width : prev));
  }, []);

  const handleBack = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    const next = clampStep(stepIndexRef.current - 1);
    stepIndexRef.current = next;
    setStepIndex(next);
  }, [prefHaptic]);

  const handleSkip = useCallback(() => {
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    triggerControlHaptic(prefHaptic);
    const durationSec = Math.round((Date.now() - startedAtMsRef.current) / 1000);
    void TrackingManager.onboarding.skip(stepIndexRef.current + 1, durationSec);
    onDone('skipped', {
      stepsViewedCount: viewedStepsRef.current.size,
      durationSec
    });
  }, [onDone, prefHaptic]);

  const handleAdvance = useCallback(() => {
    triggerShutterHaptic(prefHaptic);
    if (stepIndexRef.current < VIEWFINDER_STEP_COUNT - 1) {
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
  }, [onDone, prefHaptic]);

  const handleSelectMode = useCallback(
    (targetStep: number, idx: number) => {
      triggerControlHaptic(prefHaptic);
      stopStory();
      if (targetStep === 0) {
        setCoachIndex(idx);
        const mode = VIEWFINDER_COACH_MODES[idx];
        if (mode) {
          void TrackingManager.onboarding.interact(1, 'coach_mode', mode.id);
        }
      } else if (targetStep === 1) {
        setPoseIndex(idx);
        const pose = VIEWFINDER_POSES[idx];
        if (pose) {
          void TrackingManager.onboarding.interact(2, 'pose_switch', pose.id);
        }
      } else {
        setFilmIndex(idx);
        const film = films[idx];
        if (film) {
          void TrackingManager.onboarding.interact(3, 'film_preview', film.id);
        }
      }
    },
    [films, prefHaptic, stopStory]
  );

  const handleToggleOutline = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    setOutlinesOn(prev => {
      const next = !prev;
      void TrackingManager.onboarding.interact(2, 'outline_toggle', next ? 'on' : 'off');
      return next;
    });
  }, [prefHaptic]);

  const rulerTicks = useMemo(() => {
    if (dialWidth <= 0) return [];
    const ticks: Array<{ x: number; major: boolean }> = [];
    for (let x = 0; x <= dialWidth; x += 7) {
      ticks.push({ x, major: x % 35 === 0 });
    }
    return ticks;
  }, [dialWidth]);

  const dialPages = [
    {
      step: 0,
      isFilm: false,
      items: VIEWFINDER_COACH_MODES.map((m, idx) => ({
        key: m.id,
        label: m.label,
        selected: idx === coachIndex
      }))
    },
    {
      step: 1,
      isFilm: false,
      items: VIEWFINDER_POSES.map((p, idx) => ({
        key: p.id,
        label: p.label,
        selected: idx === poseIndex
      }))
    },
    {
      step: 2,
      isFilm: true,
      items: films.map((f, idx) => ({
        key: f.id,
        label: f.label,
        selected: idx === filmIndex
      }))
    }
  ];

  const figureWidth = figureSize.width > 0 ? figureSize.width : Math.max(1, windowWidth);
  const resolvedDialWidth = dialWidth > 0 ? dialWidth : Math.max(1, windowWidth);
  const resolvedCopyWidth =
    copyColWidth > 0 ? copyColWidth : Math.max(1, windowWidth - 40 - 12 - 66);

  const figureTranslateX = useMemo(
    () =>
      stepAnim.interpolate({
        inputRange: [0, 1, 2],
        outputRange: [0, -figureWidth, -figureWidth * 2]
      }),
    [figureWidth, stepAnim]
  );

  const dialTranslateX = useMemo(
    () =>
      stepAnim.interpolate({
        inputRange: [0, 1, 2],
        outputRange: [0, -resolvedDialWidth, -resolvedDialWidth * 2]
      }),
    [resolvedDialWidth, stepAnim]
  );

  const copyTranslateX = useMemo(
    () =>
      stepAnim.interpolate({
        inputRange: [0, 1, 2],
        outputRange: [0, -resolvedCopyWidth, -resolvedCopyWidth * 2]
      }),
    [resolvedCopyWidth, stepAnim]
  );

  const outlineKnobTranslate = useMemo(
    () =>
      outlineSwitchAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 12]
      }),
    [outlineSwitchAnim]
  );

  const copyEntries = [
    {
      key: 'coach',
      title: activeCoach.title,
      body: (motion && activeCoach.motionBody) || activeCoach.body
    },
    { key: 'pose', title: t('onboarding.vf.poseTitle'), body: t('onboarding.vf.poseBody') },
    {
      key: 'film',
      title: activeFilm.title ?? activeFilm.label,
      body: activeFilm.body ?? t('onboarding.vf.filmBody')
    }
  ];

  if (liveAnalysis) {
    return (
      <LiveAnalysisOnboarding
        step={stepIndex}
        reduceMotion={reduceMotionSetting}
        onBack={handleBack}
        onSkip={handleSkip}
        onContinue={handleAdvance}
      />
    );
  }

  const topPadding =
    Platform.OS === 'ios'
      ? insets.top
      : Math.max(insets.top, StatusBar.currentHeight ?? 0) + 8;

  const bottomInset = Math.max(insets.bottom, 16);

  return (
    <View style={[styles.root, { backgroundColor: tokens.bg, paddingTop: topPadding }]}>
      {/* Top Header */}
      <View style={styles.header}>
        {stepIndex > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={handleBack}
            style={({ pressed }) => [styles.headerBtn, pressed && styles.pressedScale]}
          >
            <Text style={[styles.headerBtnText, { color: tokens.text }]}>{t('common.back')}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.brandText, { color: tokens.text }]}>ShotCoach</Text>
        )}

        <View pointerEvents="none" style={styles.stepIndicatorWrap}>
          <Text style={styles.stepIndicatorText}>
            <Text style={{ color: tokens.accentText }}>{`0${stepIndex + 1}`}</Text>
            <Text style={{ color: tokens.muted }}>{` / 0${VIEWFINDER_STEP_COUNT}`}</Text>
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('onboarding.skip')}
          onPress={handleSkip}
          style={({ pressed }) => [styles.headerBtn, styles.headerBtnRight, pressed && styles.pressedScale]}
        >
          <Text style={[styles.headerBtnText, { color: tokens.text }]}>{t('onboarding.skip')}</Text>
        </Pressable>
      </View>

      {/* Edge-to-Edge Viewfinder Figure (all 3 steps pre-mounted for glitch-free transitions) */}
      <View
        onLayout={handleFigureLayout}
        style={[styles.figure, { backgroundColor: tokens.darkSensor }]}
      >
        <Animated.View
          style={[
            styles.figureTrack,
            {
              width: figureWidth * VIEWFINDER_STEP_COUNT,
              transform: [{ translateX: figureTranslateX }]
            }
          ]}
        >
          {/* Step 0: AI Coach Mode Photos + Focus Reticle */}
          <View
            accessibilityElementsHidden={stepIndex !== 0}
            importantForAccessibility={stepIndex === 0 ? 'yes' : 'no-hide-descendants'}
            pointerEvents={stepIndex === 0 ? 'auto' : 'none'}
            style={[styles.figurePage, { width: figureWidth }]}
          >
            {motion ? (
              <PhotoReveal
                images={COACH_IMAGES}
                index={coachIndex}
                mode={reduceMotion ? 'fade' : 'scan'}
                width={figureWidth}
                height={figureSize.height}
                edgeColor={tokens.accent}
              />
            ) : (
              VIEWFINDER_COACH_MODES.map((mode, idx) => (
                <Image
                  key={mode.id}
                  fadeDuration={0}
                  resizeMode="cover"
                  source={mode.image}
                  style={[
                    StyleSheet.absoluteFillObject,
                    styles.fullImage,
                    { opacity: idx === coachIndex ? 1 : 0 }
                  ]}
                />
              ))
            )}

            {figureSize.width > 0 && figureSize.height > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.reticleWrap,
                  {
                    transform: [
                      { translateX: reticleX },
                      { translateY: reticleY },
                      { scale: reticleScale }
                    ]
                  }
                ]}
              >
                <Svg width={RETICLE_W} height={RETICLE_H + 1} viewBox={`0 0 ${RETICLE_W} ${RETICLE_H + 1}`}>
                  <G y={1}>
                    <Path
                      d={RETICLE_PATHS}
                      fill="none"
                      stroke="rgba(0, 0, 0, 0.6)"
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  </G>
                  <Path
                    d={RETICLE_PATHS}
                    fill="none"
                    stroke={tokens.reticle}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </Animated.View>
            ) : null}
          </View>

          {/* Step 1: Pose Photos + Outline Overlays + Floating Outline Switch */}
          <View
            accessibilityElementsHidden={stepIndex !== 1}
            importantForAccessibility={stepIndex === 1 ? 'yes' : 'no-hide-descendants'}
            pointerEvents={stepIndex === 1 ? 'auto' : 'none'}
            style={[styles.figurePage, { width: figureWidth }]}
          >
            {motion ? (
              <PhotoReveal
                images={POSE_IMAGES}
                index={poseIndex}
                mode="fade"
                width={figureWidth}
                height={figureSize.height}
                edgeColor={tokens.accent}
              />
            ) : (
              VIEWFINDER_POSES.map((pose, idx) => (
                <Image
                  key={pose.id}
                  fadeDuration={0}
                  resizeMode="cover"
                  source={pose.image}
                  style={[
                    StyleSheet.absoluteFillObject,
                    styles.fullImage,
                    { opacity: idx === poseIndex ? 1 : 0 }
                  ]}
                />
              ))
            )}

            {motion ? (
              <PoseOutlineLock
                key={activePose.id}
                source={activePose.outline}
                active={stepIndex === 1}
                visible={outlinesOn}
                reduceMotion={reduceMotion}
                accentColor={tokens.accent}
                onLock={() => triggerControlHaptic(prefHaptic)}
              />
            ) : (
              <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
                {VIEWFINDER_POSES.map((pose, idx) => (
                  <Image
                    key={`${pose.id}-outline`}
                    fadeDuration={0}
                    resizeMode="cover"
                    source={pose.outline}
                    style={[
                      StyleSheet.absoluteFillObject,
                      styles.fullImage,
                      { opacity: idx === poseIndex && outlinesOn ? 1 : 0 }
                    ]}
                  />
                ))}
              </View>
            )}

            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Outline"
              accessibilityState={{ checked: outlinesOn }}
              onPress={handleToggleOutline}
              style={({ pressed }) => [
                styles.outlineSwitchPill,
                { backgroundColor: tokens.dockBg, borderColor: tokens.dockBorder },
                pressed && styles.pressedScale
              ]}
            >
              <Text style={[styles.outlineSwitchLabel, { color: tokens.text }]}>
                {t('onboarding.demo.outline')}
              </Text>
              <View
                style={[
                  styles.outlineTrack,
                  { backgroundColor: outlinesOn ? tokens.accent : tokens.tertiary }
                ]}
              >
                <Animated.View
                  style={[
                    styles.outlineKnob,
                    {
                      backgroundColor: outlinesOn ? tokens.onAccent : '#FFFFFF',
                      transform: [{ translateX: outlineKnobTranslate }]
                    }
                  ]}
                />
              </View>
            </Pressable>
          </View>

          {/* Step 2: Film Look Photos */}
          <View
            accessibilityElementsHidden={stepIndex !== 2}
            importantForAccessibility={stepIndex === 2 ? 'yes' : 'no-hide-descendants'}
            pointerEvents={stepIndex === 2 ? 'auto' : 'none'}
            style={[styles.figurePage, { width: figureWidth }]}
          >
            {motion ? (
              <PhotoReveal
                images={FILM_IMAGES}
                index={filmIndex}
                mode={reduceMotion ? 'fade' : 'wipe'}
                width={figureWidth}
                height={figureSize.height}
                edgeColor={tokens.accent}
              />
            ) : (
              VIEWFINDER_FILM_LOOKS.map((film, idx) => (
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
              ))
            )}
          </View>
        </Animated.View>
      </View>

      {/* Mechanical Ruler Mode Dial */}
      <View
        onLayout={handleDialLayout}
        style={[styles.dialBar, { borderBottomColor: tokens.trayBorder }]}
      >
        <LinearGradient
          colors={[tokens.core, tokens.chipBg]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={[styles.dialTopInset, { backgroundColor: tokens.coreInset }]}
        />

        {dialWidth > 0 ? (
          <View pointerEvents="none" style={styles.rulerWrap}>
            <Svg width={dialWidth} height={7}>
              {rulerTicks.map(tick => (
                <Line
                  key={tick.x}
                  x1={tick.x + 0.5}
                  y1={0}
                  x2={tick.x + 0.5}
                  y2={tick.major ? 7 : 4}
                  stroke={tick.major ? tokens.tertiary : tokens.trayBorder}
                  strokeWidth={1}
                />
              ))}
            </Svg>
          </View>
        ) : null}

        <Animated.View
          style={[
            styles.dialTrack,
            {
              width: resolvedDialWidth * VIEWFINDER_STEP_COUNT,
              transform: [{ translateX: dialTranslateX }]
            }
          ]}
        >
          {dialPages.map(page => {
            const active = stepIndex === page.step;
            const rowPadding = page.isFilm ? DIAL_PAD_FILM : DIAL_PAD_STANDARD;
            return (
              <View
                key={page.step}
                accessibilityElementsHidden={!active}
                importantForAccessibility={active ? 'yes' : 'no-hide-descendants'}
                pointerEvents={active ? 'auto' : 'none'}
                style={[
                  styles.dialButtonsRow,
                  page.isFilm ? styles.dialButtonsRowFilm : styles.dialButtonsRowStandard,
                  { width: resolvedDialWidth }
                ]}
              >
                {motion ? (
                  <SlidingNeedle
                    x={
                      rowPadding +
                      ((resolvedDialWidth - rowPadding * 2) / page.items.length) *
                        (page.items.findIndex(item => item.selected) + 0.5)
                    }
                    color={tokens.accent}
                    reduceMotion={reduceMotion}
                  />
                ) : null}
                {page.items.map((item, idx) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: item.selected }}
                    onPress={() => handleSelectMode(page.step, idx)}
                    style={({ pressed }) => [styles.modeBtn, pressed && styles.pressedScale]}
                  >
                    {item.selected && !motion ? (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.modeNeedle,
                          page.isFilm ? styles.modeNeedleFilm : styles.modeNeedleStandard,
                          { backgroundColor: tokens.accent }
                        ]}
                      />
                    ) : null}
                    <Text
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      numberOfLines={1}
                      style={[
                        styles.modeLabel,
                        page.isFilm ? styles.modeLabelFilm : styles.modeLabelStandard,
                        { color: item.selected ? tokens.accentText : tokens.muted }
                      ]}
                    >
                      {page.isFilm ? item.label : item.label.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>
            );
          })}
        </Animated.View>
      </View>

      {/* Bottom Copy + Shutter Advance Row */}
      <View
        style={[
          styles.copyRow,
          {
            paddingBottom: bottomInset + 12,
            minHeight: 118 + bottomInset
          }
        ]}
      >
        <View onLayout={handleCopyColLayout} style={styles.copyTextCol}>
          <Animated.View
            style={[
              styles.copyTrack,
              {
                width: resolvedCopyWidth * VIEWFINDER_STEP_COUNT,
                transform: [{ translateX: copyTranslateX }]
              }
            ]}
          >
            {copyEntries.map((entry, idx) => {
              const copy = (
                <>
                  <Text
                    adjustsFontSizeToFit
                    minimumFontScale={0.82}
                    numberOfLines={1}
                    style={[styles.copyTitle, { color: tokens.text }]}
                  >
                    {entry.title}
                  </Text>
                  <Text style={[styles.copyBody, { color: tokens.muted }]}>{entry.body}</Text>
                </>
              );
              return (
                <View
                  key={entry.key}
                  accessibilityElementsHidden={stepIndex !== idx}
                  importantForAccessibility={stepIndex === idx ? 'yes' : 'no-hide-descendants'}
                  style={{ width: resolvedCopyWidth }}
                >
                  {motion ? (
                    <CopyRise key={entry.title} reduceMotion={reduceMotion}>
                      {copy}
                    </CopyRise>
                  ) : (
                    copy
                  )}
                </View>
              );
            })}
          </Animated.View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            stepIndex === VIEWFINDER_STEP_COUNT - 1
              ? t('onboarding.getStarted')
              : t('common.continue')
          }
          onPress={handleAdvance}
          style={({ pressed }) => [
            styles.shutterRing,
            { borderColor: tokens.accent },
            pressed && styles.pressedScale
          ]}
        >
          {motion && !reduceMotion && storyDoneStep === stepIndex ? (
            <ShutterPing color={tokens.accent} />
          ) : null}
          <View style={[styles.shutterCore, { backgroundColor: tokens.accent }]}>
            <Svg width={30} height={30} viewBox="0 0 30 30" fill="none">
              <Path
                d="M5 15h19m-8-8 8 8-8 8"
                stroke={tokens.onAccent}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 48,
    justifyContent: 'space-between',
    paddingHorizontal: 19,
    position: 'relative'
  },
  brandText: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.65
  },
  headerBtn: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44
  },
  headerBtnRight: {
    alignItems: 'flex-end'
  },
  headerBtnText: {
    fontSize: 15,
    fontWeight: '600'
  },
  stepIndicatorWrap: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0
  },
  stepIndicatorText: {
    fontFamily: monoFont,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    letterSpacing: 1
  },
  figure: {
    flex: 1,
    overflow: 'hidden',
    position: 'relative'
  },
  figureTrack: {
    flex: 1,
    flexDirection: 'row'
  },
  figurePage: {
    height: '100%',
    overflow: 'hidden',
    position: 'relative'
  },
  fullImage: {
    height: '100%',
    width: '100%'
  },
  reticleWrap: {
    height: RETICLE_H + 1,
    left: 0,
    position: 'absolute',
    top: 0,
    width: RETICLE_W
  },
  outlineSwitchPill: {
    alignItems: 'center',
    borderRadius: 24,
    borderWidth: 1,
    bottom: 17,
    flexDirection: 'row',
    gap: 10,
    minHeight: 44,
    overflow: 'hidden',
    paddingHorizontal: 13,
    position: 'absolute',
    right: 16
  },
  outlineSwitchLabel: {
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1
  },
  outlineTrack: {
    borderRadius: 15,
    height: 18,
    justifyContent: 'center',
    padding: 3,
    width: 30
  },
  outlineKnob: {
    borderRadius: 6,
    height: 12,
    width: 12
  },
  dialBar: {
    borderBottomWidth: 1,
    height: 67,
    overflow: 'hidden',
    position: 'relative'
  },
  dialTrack: {
    flex: 1,
    flexDirection: 'row'
  },
  dialTopInset: {
    height: 1,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0
  },
  rulerWrap: {
    height: 7,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0
  },
  dialButtonsRow: {
    flexDirection: 'row',
    height: '100%'
  },
  dialButtonsRowStandard: {
    paddingHorizontal: DIAL_PAD_STANDARD,
    paddingTop: 7
  },
  dialButtonsRowFilm: {
    paddingHorizontal: DIAL_PAD_FILM,
    paddingTop: 8
  },
  modeBtn: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    position: 'relative'
  },
  modeNeedle: {
    height: 11,
    position: 'absolute',
    width: 3
  },
  modeNeedleStandard: {
    top: -7
  },
  modeNeedleFilm: {
    top: -8
  },
  modeLabel: {
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '600'
  },
  modeLabelStandard: {
    letterSpacing: 1
  },
  modeLabelFilm: {
    letterSpacing: 0
  },
  copyRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20
  },
  copyTextCol: {
    flex: 1,
    overflow: 'hidden'
  },
  copyTrack: {
    flexDirection: 'row'
  },
  copyTitle: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -1.2,
    lineHeight: 33
  },
  copyBody: {
    fontSize: 15,
    lineHeight: 20.5,
    marginTop: 7
  },
  shutterRing: {
    alignItems: 'center',
    borderRadius: 33,
    borderWidth: 2,
    height: 66,
    justifyContent: 'center',
    padding: 4,
    width: 66
  },
  shutterCore: {
    alignItems: 'center',
    borderRadius: 27,
    height: 54,
    justifyContent: 'center',
    width: 54
  },
  pressedScale: {
    transform: [{ scale: 0.95 }]
  }
});
