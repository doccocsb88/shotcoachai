import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Image,
  ImageSourcePropType,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { ImageSquare } from 'phosphor-react-native';

import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { monoFont } from '../../constants/theme';
import { useReduceMotion } from '../../utils/useReduceMotion';
import { useV3Theme } from '../../core/store/studioThemeStore';

const REVEAL_CYCLE_MS = 4400;
const IRIS_START = 0.18;
const IRIS_END = 0.52;
const PHASE_TAG_SWITCH = 0.35;
const IRIS_SAMPLE_STEPS = 16;

interface CoachHeroScenario {
  id: 'balcony' | 'cafe' | 'street' | 'couple';
  short: string;
  badge: string;
  beforeNote: string;
  afterNote: string;
  aspectRatio: number;
  focalYBefore: number;
  focalYAfter: number;
  before: ImageSourcePropType;
  after: ImageSourcePropType;
}

const COACH_HERO_SCENARIOS: CoachHeroScenario[] = [
  {
    id: 'balcony',
    short: 'Balcony',
    badge: 'POSE + 3/4 ANGLE',
    beforeNote: 'Stiff straight posture · flat angle',
    afterNote: 'Same balcony — turns posture natural & opens 3/4 sea view',
    aspectRatio: 760 / 1018,
    focalYBefore: 0.24,
    focalYAfter: 0.22,
    before: require('../../../assets/onboarding/step1-original.webp'),
    after: require('../../../assets/onboarding/step1-fullcoach.webp')
  },
  {
    id: 'cafe',
    short: 'Cafe',
    badge: 'POSE + WINDOW LIGHT',
    beforeNote: 'Dead-center stiff sit · empty table',
    afterNote: 'Same cafe — closer rule-of-thirds & warm window pose',
    aspectRatio: 760 / 568,
    focalYBefore: 0.28,
    focalYAfter: 0.24,
    before: require('../../../assets/home/coach-cafe-before.webp'),
    after: require('../../../assets/home/coach-cafe-after.webp')
  },
  {
    id: 'street',
    short: 'Street',
    badge: 'CANDID STRIDE',
    beforeNote: 'Flat tourist stance · arms down',
    afterNote: 'Same street — turns stiff front stance into candid stride',
    aspectRatio: 760 / 568,
    focalYBefore: 0.28,
    focalYAfter: 0.28,
    before: require('../../../assets/home/coach-street-before.webp'),
    after: require('../../../assets/home/coach-street-after.webp')
  },
  {
    id: 'couple',
    short: 'Couple',
    badge: 'CANDID INTERACTION',
    beforeNote: 'Stiff front stare · arms at sides',
    afterNote: 'Same pier — turns stiff front stare into candid laughter',
    aspectRatio: 760 / 568,
    focalYBefore: 0.10,
    focalYAfter: 0.10,
    before: require('../../../assets/home/coach-couple-before.webp'),
    after: require('../../../assets/home/coach-couple-after.webp')
  }
];

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

const IRIS_INPUT_RANGE: number[] = [
  0,
  ...Array.from(
    { length: IRIS_SAMPLE_STEPS + 1 },
    (_, k) => IRIS_START + (k / IRIS_SAMPLE_STEPS) * (IRIS_END - IRIS_START)
  ),
  1
];

const IRIS_EASED_PROGRESS: number[] = [
  0,
  ...Array.from({ length: IRIS_SAMPLE_STEPS + 1 }, (_, k) =>
    easeInOutCubic(k / IRIS_SAMPLE_STEPS)
  ),
  1
];

function computeCoverFrame(
  stageW: number,
  stageH: number,
  imgAspect: number,
  focalY: number
): { width: number; height: number; left: number; top: number } {
  if (stageW / stageH > imgAspect) {
    const width = stageW;
    const height = stageW / imgAspect;
    return {
      width,
      height,
      left: 0,
      top: -(height - stageH) * focalY
    };
  }
  const height = stageH;
  const width = stageH * imgAspect;
  return {
    width,
    height,
    left: -(width - stageW) * 0.5,
    top: 0
  };
}

export interface HomeCoachHeroCardProps {
  onStartCoach: () => void;
  onImportCoach: () => void;
}

export function HomeCoachHeroCard({
  onStartCoach,
  onImportCoach
}: HomeCoachHeroCardProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { tokens } = useV3Theme();

  const isLargeScreen = Platform.OS === 'ios' ? windowWidth >= 768 : windowWidth >= 600;
  const stageHeight = isLargeScreen ? 272 : 212;

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: Math.max(260, windowWidth - 54),
    height: stageHeight
  });
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isAfterPhase, setIsAfterPhase] = useState(false);
  const [isAppActive, setIsAppActive] = useState(
    () => AppState.currentState === 'active'
  );
  const [isUserHeld, setIsUserHeld] = useState(false);
  const reduceMotion = useReduceMotion() ?? false;

  const shouldRun = isFocused && isAppActive && !isUserHeld && !reduceMotion;

  const cycleAnim = useRef(new Animated.Value(0)).current;
  const progressRef = useRef(0);
  const sceneIdxRef = useRef(0);
  const shouldRunRef = useRef(shouldRun);
  shouldRunRef.current = shouldRun;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const runIdRef = useRef(0);
  const longPressTriggeredRef = useRef(false);
  const isAfterPhaseRef = useRef(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setIsAppActive(nextState === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const listenerId = cycleAnim.addListener(({ value }) => {
      progressRef.current = value;
      const nextIsAfter = value >= PHASE_TAG_SWITCH;
      if (nextIsAfter !== isAfterPhaseRef.current) {
        isAfterPhaseRef.current = nextIsAfter;
        setIsAfterPhase(nextIsAfter);
      }
    });
    return () => {
      cycleAnim.removeListener(listenerId);
    };
  }, [cycleAnim]);

  const stopCurrentAnimation = useCallback(() => {
    runIdRef.current += 1;
    activeAnimRef.current?.stop();
    activeAnimRef.current = null;
    cycleAnim.stopAnimation();
  }, [cycleAnim]);

  const runCycleFrom = useCallback(
    (startFromRaw: number) => {
      stopCurrentAnimation();
      const currentRunId = runIdRef.current;
      const startFrom = startFromRaw >= 0.98 ? 0 : Math.max(0, startFromRaw);

      progressRef.current = startFrom;
      cycleAnim.setValue(startFrom);

      const nextIsAfter = startFrom >= PHASE_TAG_SWITCH;
      if (nextIsAfter !== isAfterPhaseRef.current) {
        isAfterPhaseRef.current = nextIsAfter;
        setIsAfterPhase(nextIsAfter);
      }

      const remainingMs = Math.max(50, Math.round((1 - startFrom) * REVEAL_CYCLE_MS));
      const anim = Animated.timing(cycleAnim, {
        toValue: 1,
        duration: remainingMs,
        easing: Easing.linear,
        useNativeDriver: false
      });
      activeAnimRef.current = anim;

      anim.start(({ finished }) => {
        if (!finished || runIdRef.current !== currentRunId) {
          return;
        }
        activeAnimRef.current = null;
        const nextIdx = (sceneIdxRef.current + 1) % COACH_HERO_SCENARIOS.length;
        sceneIdxRef.current = nextIdx;
        progressRef.current = 0;
        isAfterPhaseRef.current = false;
        cycleAnim.setValue(0);
        setIsAfterPhase(false);
        setSceneIdx(nextIdx);

        if (shouldRunRef.current) {
          runCycleFrom(0);
        }
      });
    },
    [cycleAnim, stopCurrentAnimation]
  );

  useEffect(() => {
    if (!shouldRun) {
      stopCurrentAnimation();
      return;
    }
    runCycleFrom(progressRef.current);
    return () => {
      stopCurrentAnimation();
    };
  }, [runCycleFrom, shouldRun, stopCurrentAnimation]);

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setStageSize(prev => {
      if (Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5) {
        return prev;
      }
      return { width, height };
    });
  }, []);

  const handleSelectScene = useCallback(
    (index: number) => {
      stopCurrentAnimation();
      const count = COACH_HERO_SCENARIOS.length;
      const nextIdx = ((index % count) + count) % count;
      sceneIdxRef.current = nextIdx;
      progressRef.current = 0;
      isAfterPhaseRef.current = false;
      cycleAnim.setValue(0);
      setIsAfterPhase(false);
      setSceneIdx(nextIdx);
      if (shouldRunRef.current) {
        runCycleFrom(0);
      }
    },
    [cycleAnim, runCycleFrom, stopCurrentAnimation]
  );

  const handlePressIn = useCallback(() => {
    longPressTriggeredRef.current = false;
    setIsUserHeld(true);
  }, []);

  const handleLongPress = useCallback(() => {
    longPressTriggeredRef.current = true;
  }, []);

  const handlePressOut = useCallback(() => {
    setIsUserHeld(false);
  }, []);

  const handleStagePress = useCallback(() => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    onStartCoach();
  }, [onStartCoach]);

  const scenario = COACH_HERO_SCENARIOS[sceneIdx] ?? COACH_HERO_SCENARIOS[0];

  const scenarioFrames = useMemo(
    () =>
      COACH_HERO_SCENARIOS.map(item => ({
        before: computeCoverFrame(
          stageSize.width,
          stageSize.height,
          item.aspectRatio,
          item.focalYBefore
        ),
        after: computeCoverFrame(
          stageSize.width,
          stageSize.height,
          item.aspectRatio,
          item.focalYAfter
        )
      })),
    [stageSize.height, stageSize.width]
  );

  const irisInterpolations = useMemo(() => {
    const cx = stageSize.width / 2;
    const cy = stageSize.height / 2;
    const maxRadius = Math.ceil(Math.hypot(cx, cy)) + 6;

    const irisRadius = cycleAnim.interpolate({
      inputRange: IRIS_INPUT_RANGE,
      outputRange: IRIS_EASED_PROGRESS.map(p => p * maxRadius),
      extrapolate: 'clamp'
    });

    const irisDiameter = cycleAnim.interpolate({
      inputRange: IRIS_INPUT_RANGE,
      outputRange: IRIS_EASED_PROGRESS.map(p => p * maxRadius * 2),
      extrapolate: 'clamp'
    });

    const clipLeft = cycleAnim.interpolate({
      inputRange: IRIS_INPUT_RANGE,
      outputRange: IRIS_EASED_PROGRESS.map(p => cx - p * maxRadius),
      extrapolate: 'clamp'
    });

    const clipTop = cycleAnim.interpolate({
      inputRange: IRIS_INPUT_RANGE,
      outputRange: IRIS_EASED_PROGRESS.map(p => cy - p * maxRadius),
      extrapolate: 'clamp'
    });

    // Offset counter-shifts by exact inverse of clip origin so the After image stays pixel-locked.
    const innerLeft = cycleAnim.interpolate({
      inputRange: IRIS_INPUT_RANGE,
      outputRange: IRIS_EASED_PROGRESS.map(p => p * maxRadius - cx),
      extrapolate: 'clamp'
    });

    const innerTop = cycleAnim.interpolate({
      inputRange: IRIS_INPUT_RANGE,
      outputRange: IRIS_EASED_PROGRESS.map(p => p * maxRadius - cy),
      extrapolate: 'clamp'
    });

    const irisClipOpacity = cycleAnim.interpolate({
      inputRange: [0, IRIS_START, IRIS_START + 0.01, 1],
      outputRange: [0, 0, 1, 1],
      extrapolate: 'clamp'
    });

    const irisRingOpacity = cycleAnim.interpolate({
      inputRange: [0, IRIS_START, IRIS_START + 0.02, 0.46, IRIS_END, 1],
      outputRange: [0, 0, 0.92, 0.85, 0, 0],
      extrapolate: 'clamp'
    });

    const storyFillWidth = cycleAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0%', '100%'],
      extrapolate: 'clamp'
    });

    return {
      irisRadius,
      irisDiameter,
      clipLeft,
      clipTop,
      innerLeft,
      innerTop,
      irisClipOpacity,
      irisRingOpacity,
      storyFillWidth
    };
  }, [cycleAnim, stageSize.height, stageSize.width]);

  return (
    <DoubleBezel coreStyle={styles.heroCore}>
      <View
        onLayout={handleStageLayout}
        style={[styles.heroStage, { height: stageHeight }]}
      >
        <Pressable
          accessibilityLabel={`Start AI Coach, ${scenario.short} example`}
          accessibilityRole="button"
          delayLongPress={220}
          onLongPress={handleLongPress}
          onPress={handleStagePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={({ pressed }) => [
            StyleSheet.absoluteFill,
            pressed && styles.pressedCard
          ]}
        >
          {/* Base Layer: Active + Next Before Snapshot (avoid keeping all 8 decoded) */}
          <View pointerEvents="none" style={styles.beforeLayer}>
            {COACH_HERO_SCENARIOS.map((item, idx) => {
              const isNext = idx === (sceneIdx + 1) % COACH_HERO_SCENARIOS.length;
              if (idx !== sceneIdx && !isNext) return null;
              return (
                <Image
                  key={item.id}
                  source={item.before}
                  fadeDuration={0}
                  resizeMode="cover"
                  style={[
                    styles.coverImage,
                    scenarioFrames[idx].before,
                    { opacity: idx === sceneIdx ? 1 : 0 }
                  ]}
                />
              );
            })}
          </View>

          {/* Circular Iris Reveal Layer: Active + Next AI Coach Result */}
          <Animated.View
            collapsable={false}
            pointerEvents="none"
            style={[
              styles.irisClipLayer,
              {
                left: irisInterpolations.clipLeft,
                top: irisInterpolations.clipTop,
                width: irisInterpolations.irisDiameter,
                height: irisInterpolations.irisDiameter,
                borderRadius: irisInterpolations.irisRadius,
                opacity: reduceMotion ? 1 : irisInterpolations.irisClipOpacity
              }
            ]}
          >
            <Animated.View
              style={{
                position: 'absolute',
                left: irisInterpolations.innerLeft,
                top: irisInterpolations.innerTop,
                width: stageSize.width,
                height: stageSize.height
              }}
            >
              {COACH_HERO_SCENARIOS.map((item, idx) => {
                const isNext = idx === (sceneIdx + 1) % COACH_HERO_SCENARIOS.length;
                if (idx !== sceneIdx && !isNext) return null;
                return (
                  <Image
                    key={item.id}
                    source={item.after}
                    fadeDuration={0}
                    resizeMode="cover"
                    style={[
                      styles.coverImage,
                      scenarioFrames[idx].after,
                      { opacity: idx === sceneIdx ? 1 : 0 }
                    ]}
                  />
                );
              })}
            </Animated.View>
          </Animated.View>

          {/* Glowing Aperture Iris Ring */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.irisRing,
              {
                left: irisInterpolations.clipLeft,
                top: irisInterpolations.clipTop,
                width: irisInterpolations.irisDiameter,
                height: irisInterpolations.irisDiameter,
                borderRadius: irisInterpolations.irisRadius,
                opacity: irisInterpolations.irisRingOpacity,
                shadowColor: tokens.accent
              }
            ]}
          />

          <LinearGradient
            pointerEvents="none"
            colors={['rgba(6,8,12,0.42)', 'rgba(6,8,12,0.12)', 'rgba(6,8,12,0.88)']}
            locations={[0, 0.48, 1]}
            style={styles.heroScrim}
          />

          {/* Phase HUD Tag */}
          <View
            pointerEvents="none"
            style={[
              styles.hudTag,
              isAfterPhase ? styles.hudTagAfter : styles.hudTagBefore
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.hudTagText,
                isAfterPhase ? styles.hudTagTextAfter : styles.hudTagTextBefore
              ]}
            >
              {isAfterPhase ? `AI COACH · ${scenario.badge}` : 'BEFORE · ORIGINAL'}
            </Text>
          </View>

          {/* Bottom Caption */}
          <View pointerEvents="none" style={styles.captionWrap}>
            <Text numberOfLines={2} style={styles.captionText}>
              {isAfterPhase ? scenario.afterNote : scenario.beforeNote}
            </Text>
          </View>
        </Pressable>

        {/* 4 Story Progress Bars (sibling overlay so tapping skips scene cleanly) */}
        <View style={styles.storyBarsRow}>
          {COACH_HERO_SCENARIOS.map((item, idx) => {
            const isPast = idx < sceneIdx;
            const isCurrent = idx === sceneIdx;
            return (
              <Pressable
                key={item.id}
                accessibilityLabel={`Show ${item.short} AI Coach example`}
                accessibilityRole="button"
                onPress={() => handleSelectScene(idx)}
                style={styles.storyBarButton}
              >
                <View style={styles.storyBarTrack}>
                  {isPast ? (
                    <View style={styles.storyBarFillComplete} />
                  ) : isCurrent ? (
                    <Animated.View
                      style={[
                        styles.storyBarFillActive,
                        { width: irisInterpolations.storyFillWidth }
                      ]}
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Split CTA Row: Start AI Coach (7) + Import (5) */}
      <View style={styles.heroCtaRow}>
        <View style={styles.heroPrimaryCol}>
          <IslandButton compact title="Start AI Coach" onPress={onStartCoach} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onImportCoach}
          style={({ pressed }) => [
            styles.importButton,
            {
              backgroundColor: tokens.secondaryBtn,
              borderColor: tokens.chipBorder
            },
            pressed && styles.pressed
          ]}
        >
          <ImageSquare size={16} color={tokens.text} weight="bold" />
          <Text style={[styles.importButtonText, { color: tokens.text }]}>
            Import
          </Text>
        </Pressable>
      </View>
    </DoubleBezel>
  );
}

const styles = StyleSheet.create({
  heroCore: {
    gap: 8,
    padding: 8
  },
  heroStage: {
    backgroundColor: '#06080C',
    borderCurve: 'continuous',
    borderRadius: 17,
    overflow: 'hidden',
    position: 'relative',
    width: '100%'
  },
  beforeLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1
  },
  coverImage: {
    position: 'absolute'
  },
  heroScrim: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5
  },
  irisClipLayer: {
    overflow: 'hidden',
    position: 'absolute',
    zIndex: 3
  },
  irisRing: {
    borderColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 2,
    position: 'absolute',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 12,
    zIndex: 6
  },
  storyBarsRow: {
    flexDirection: 'row',
    gap: 4,
    left: 10,
    position: 'absolute',
    right: 10,
    top: 6,
    zIndex: 10
  },
  storyBarButton: {
    flex: 1,
    paddingVertical: 6
  },
  storyBarTrack: {
    backgroundColor: 'rgba(255, 255, 255, 0.30)',
    borderRadius: 999,
    height: 3,
    overflow: 'hidden',
    width: '100%'
  },
  storyBarFillComplete: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    height: '100%',
    width: '100%'
  },
  storyBarFillActive: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    height: '100%'
  },
  hudTag: {
    borderColor: 'rgba(255, 255, 255, 0.20)',
    borderRadius: 999,
    borderWidth: 1,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    position: 'absolute',
    top: 26,
    zIndex: 7
  },
  hudTagBefore: {
    backgroundColor: 'rgba(15, 23, 42, 0.84)'
  },
  hudTagAfter: {
    backgroundColor: 'rgba(16, 185, 129, 0.92)'
  },
  hudTagText: {
    fontFamily: monoFont,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    letterSpacing: 0.4
  },
  hudTagTextBefore: {
    color: '#E2E8F0'
  },
  hudTagTextAfter: {
    color: '#052E16'
  },
  captionWrap: {
    bottom: 10,
    left: 12,
    position: 'absolute',
    right: 12,
    zIndex: 7
  },
  captionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17.5
  },
  heroCtaRow: {
    flexDirection: 'row',
    gap: 8
  },
  heroPrimaryCol: {
    flex: 7
  },
  importButton: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flex: 5,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12
  },
  importButtonText: {
    fontSize: 13,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.97 }]
  },
  pressedCard: {
    opacity: 0.94
  }
});
