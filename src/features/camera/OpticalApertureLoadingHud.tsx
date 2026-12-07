import { BlurView } from 'expo-blur';
import { Check } from 'phosphor-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { monoFont } from '../../constants/theme';

export interface OpticalApertureLoadingHudProps {
  visible: boolean;
  isAnalyzing: boolean;
  isGeneratingImage: boolean;
  accentColor: string;
  accentSoft: string;
  accentBorder: string;
  successColor?: string;
  onCancel?: () => void;
}

interface StepSpec {
  id: number;
  label: string;
  activeTag: string;
}

const STEPS: readonly StepSpec[] = [
  { id: 1, label: 'Light & Framing', activeTag: 'SCAN' },
  { id: 2, label: 'Subject & Pose', activeTag: 'POSE' },
  { id: 3, label: 'Coach Reference', activeTag: 'GEN' }
];

const DEFAULT_SUCCESS_COLOR = '#10B981';

/**
 * Optical Aperture HUD loading modal for CameraScreen.
 * Displays an animated mechanical 6-blade aperture, 3-step AI progress stepper,
 * hairline progress bar, live elapsed telemetry clock, and cancellation action.
 */
export function OpticalApertureLoadingHud({
  visible,
  isAnalyzing,
  isGeneratingImage,
  accentColor,
  accentSoft,
  accentBorder,
  successColor = DEFAULT_SUCCESS_COLOR,
  onCancel
}: OpticalApertureLoadingHudProps) {
  const [shouldRender, setShouldRender] = useState(visible);
  const [isCompleting, setIsCompleting] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const cancelledRef = useRef(false);
  const startTimeRef = useRef<number>(Date.now());
  const wasVisibleRef = useRef(visible);
  const completionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Native-driver animated values for overlay, card scale, aperture, and dot
  const overlayOpacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const cardScale = useRef(new Animated.Value(visible ? 1 : 0.94)).current;
  const outerRingSpin = useRef(new Animated.Value(0)).current;
  const apertureSpin = useRef(new Animated.Value(0)).current;
  const apertureBreath = useRef(new Animated.Value(0)).current;
  const dotPulse = useRef(new Animated.Value(0)).current;

  // Non-native animated value for percentage width bar
  const progressValue = useRef(new Animated.Value(0)).current;

  const clearCompletionTimer = () => {
    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current);
      completionTimerRef.current = null;
    }
  };

  // Visibility transition lifecycle (enter / completion flash / cancel exit)
  useEffect(() => {
    clearCompletionTimer();

    if (visible) {
      wasVisibleRef.current = true;
      cancelledRef.current = false;
      setIsCompleting(false);
      setShouldRender(true);
      startTimeRef.current = Date.now();
      setElapsedMs(0);

      overlayOpacity.setValue(0);
      cardScale.setValue(0.94);
      progressValue.setValue(12);

      Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(cardScale, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        })
      ]).start();
      return;
    }

    if (!wasVisibleRef.current) {
      return;
    }
    wasVisibleRef.current = false;

    const fadeOut = (duration: number) => {
      Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(cardScale, {
          toValue: 0.95,
          duration,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true
        })
      ]).start(({ finished }) => {
        if (finished) {
          setShouldRender(false);
          setIsCompleting(false);
        }
      });
    };

    if (cancelledRef.current) {
      fadeOut(150);
      return;
    }

    setIsCompleting(true);
    completionTimerRef.current = setTimeout(() => {
      fadeOut(180);
    }, 280);

    return () => {
      clearCompletionTimer();
    };
  }, [visible, overlayOpacity, cardScale, progressValue]);

  // Continuous mechanical aperture & pulse loops while mounted/active
  useEffect(() => {
    if (!shouldRender) {
      return;
    }

    outerRingSpin.setValue(0);
    apertureSpin.setValue(0);
    apertureBreath.setValue(0);
    dotPulse.setValue(0);

    const outerLoop = Animated.loop(
      Animated.timing(outerRingSpin, {
        toValue: 1,
        duration: 10000,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );

    const innerSpinLoop = Animated.loop(
      Animated.timing(apertureSpin, {
        toValue: 1,
        duration: 3800,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );

    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(apertureBreath, {
          toValue: 1,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        }),
        Animated.timing(apertureBreath, {
          toValue: 0,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        })
      ])
    );

    const dotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(dotPulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        }),
        Animated.timing(dotPulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        })
      ])
    );

    outerLoop.start();
    innerSpinLoop.start();
    breathLoop.start();
    dotLoop.start();

    return () => {
      outerLoop.stop();
      innerSpinLoop.stop();
      breathLoop.stop();
      dotLoop.stop();
    };
  }, [shouldRender, outerRingSpin, apertureSpin, apertureBreath, dotPulse]);

  // Live elapsed telemetry timer (100ms tick)
  useEffect(() => {
    if (!visible) {
      return;
    }

    const timer = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 100);

    return () => {
      clearInterval(timer);
    };
  }, [visible]);

  const activeStep = useMemo(() => {
    if (isCompleting) return 3;
    if (isAnalyzing && !isGeneratingImage) {
      return elapsedMs < 1300 ? 0 : 1;
    }
    if (elapsedMs < 1300) return 0;
    if (elapsedMs < 2900) return 1;
    return 2;
  }, [elapsedMs, isAnalyzing, isCompleting, isGeneratingImage]);

  const targetProgress = useMemo(() => {
    if (isCompleting) return 100;
    if (activeStep === 0) return 28;
    if (activeStep === 1) return 58;
    return Math.min(92, 76 + Math.floor(Math.max(0, elapsedMs - 2900) / 800) * 2);
  }, [activeStep, elapsedMs, isCompleting]);

  useEffect(() => {
    if (!shouldRender) {
      return;
    }
    Animated.timing(progressValue, {
      toValue: targetProgress,
      duration: isCompleting ? 180 : 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false
    }).start();
  }, [shouldRender, targetProgress, isCompleting, progressValue]);

  const headline = useMemo(() => {
    if (isCompleting) return 'Coach reference ready';
    if (isAnalyzing && !isGeneratingImage) return 'Analyzing optical frame…';
    return 'Generating coach reference…';
  }, [isAnalyzing, isCompleting, isGeneratingImage]);

  if (!shouldRender) {
    return null;
  }

  const outerRotate = outerRingSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });

  const innerRotate = apertureSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });

  const innerScale = apertureBreath.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.88]
  });

  const dotScale = dotPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.84]
  });

  const dotOpacity = dotPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.45]
  });

  const progressWidth = progressValue.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%']
  });

  const handleCancelPress = () => {
    cancelledRef.current = true;
    onCancel?.();
  };

  const activeAccent = isCompleting ? successColor : accentColor;

  return (
    <Animated.View
      accessibilityViewIsModal
      accessibilityLiveRegion="polite"
      style={[styles.overlay, { opacity: overlayOpacity }]}
    >
      <Animated.View
        style={[
          styles.card,
          {
            transform: [{ scale: cardScale }],
            borderColor: isCompleting
              ? 'rgba(34, 197, 94, 0.68)'
              : 'rgba(255, 255, 255, 0.14)'
          }
        ]}
      >
        {/* Obsidian Frosted Backdrop */}
        {Platform.OS === 'ios' ? (
          <>
            <BlurView intensity={42} tint="dark" style={StyleSheet.absoluteFill} />
            <View pointerEvents="none" style={styles.iosObsidianTint} />
          </>
        ) : (
          <View pointerEvents="none" style={styles.androidObsidianTint} />
        )}

        {/* 4 Micro-Corner Reticle Ticks */}
        <View pointerEvents="none" style={[styles.tick, styles.tickTL, { borderColor: activeAccent }]} />
        <View pointerEvents="none" style={[styles.tick, styles.tickTR, { borderColor: activeAccent }]} />
        <View pointerEvents="none" style={[styles.tick, styles.tickBL, { borderColor: activeAccent }]} />
        <View pointerEvents="none" style={[styles.tick, styles.tickBR, { borderColor: activeAccent }]} />

        {/* 6-Blade Mechanical Camera Aperture Emblem */}
        <View style={styles.apertureWrap}>
          <Animated.View
            style={[styles.outerRingWrap, { transform: [{ rotate: outerRotate }] }]}
          >
            <Svg width={58} height={58} viewBox="0 0 58 58" fill="none">
              <Circle
                cx={29}
                cy={29}
                r={27.5}
                stroke="rgba(255, 255, 255, 0.20)"
                strokeWidth={1}
                strokeDasharray="3 4"
              />
            </Svg>
          </Animated.View>

          <Animated.View
            style={{
              transform: [{ rotate: innerRotate }, { scale: innerScale }]
            }}
          >
            <Svg width={44} height={44} viewBox="0 0 48 48" fill="none">
              <Circle
                cx={24}
                cy={24}
                r={20}
                stroke="rgba(255, 255, 255, 0.22)"
                strokeWidth={1.3}
              />
              <Path
                d="M24 4L33 19M41.3 14L27 21M41.3 34L27 27M24 44L15 29M6.7 34L21 27M6.7 14L21 21"
                stroke={activeAccent}
                strokeWidth={2}
                strokeLinecap="round"
              />
            </Svg>
          </Animated.View>

          <Animated.View
            style={[
              styles.focalDot,
              {
                backgroundColor: activeAccent,
                opacity: dotOpacity,
                transform: [{ scale: dotScale }]
              }
            ]}
          />
        </View>

        <Text style={styles.headline}>{headline}</Text>

        {/* 3-Step Live Micro-Stepper */}
        <View style={styles.stepper}>
          {STEPS.map((step, index) => {
            const isDone = activeStep > index;
            const isCurrent = activeStep === index;
            const tag = isDone ? 'OK' : isCurrent ? step.activeTag : 'WAIT';

            return (
              <View key={step.id} style={styles.stepRow}>
                <View style={styles.stepLeft}>
                  <View
                    style={[
                      styles.stepInd,
                      isDone && styles.stepIndDone,
                      isCurrent && {
                        backgroundColor: accentSoft,
                        borderColor: accentBorder
                      }
                    ]}
                  >
                    {isDone ? (
                      <Check size={9} color="#4ADE80" weight="bold" />
                    ) : (
                      <Text
                        style={[
                          styles.stepIndNum,
                          isCurrent && styles.stepIndNumActive
                        ]}
                      >
                        {step.id}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      isDone && styles.stepLabelDone,
                      isCurrent && styles.stepLabelActive
                    ]}
                  >
                    {step.label}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.stepTag,
                    isDone && styles.stepTagDone,
                    isCurrent && { color: accentColor }
                  ]}
                >
                  {tag}
                </Text>
              </View>
            );
          })}
        </View>

        {/* Hairline Progress Bar */}
        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                width: progressWidth,
                backgroundColor: activeAccent
              }
            ]}
          />
        </View>

        {/* Telemetry Clock & Cancel Action */}
        <View style={styles.footer}>
          <Text style={styles.timerText}>
            {`${isCompleting ? 'READY' : 'AI ENGINE'} · ${(elapsedMs / 1000).toFixed(1)}s`}
          </Text>
          {onCancel && !isCompleting ? (
            <Pressable
              accessibilityLabel="Cancel coach reference generation"
              accessibilityRole="button"
              onPress={handleCancelPress}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.cancelBtnPressed]}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.48)',
    justifyContent: 'center',
    padding: 24,
    zIndex: 25
  },
  card: {
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    maxWidth: '100%',
    overflow: 'hidden',
    paddingBottom: 15,
    paddingHorizontal: 18,
    paddingTop: 20,
    width: 274
  },
  iosObsidianTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 12, 15, 0.72)'
  },
  androidObsidianTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 12, 15, 0.92)'
  },
  tick: {
    height: 9,
    opacity: 0.78,
    position: 'absolute',
    width: 9
  },
  tickTL: {
    borderLeftWidth: 1.5,
    borderTopLeftRadius: 3,
    borderTopWidth: 1.5,
    left: 9,
    top: 9
  },
  tickTR: {
    borderRightWidth: 1.5,
    borderTopRightRadius: 3,
    borderTopWidth: 1.5,
    right: 9,
    top: 9
  },
  tickBL: {
    borderBottomLeftRadius: 3,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1.5,
    bottom: 9,
    left: 9
  },
  tickBR: {
    borderBottomRightRadius: 3,
    borderBottomWidth: 1.5,
    borderRightWidth: 1.5,
    bottom: 9,
    right: 9
  },
  apertureWrap: {
    alignItems: 'center',
    height: 58,
    justifyContent: 'center',
    marginBottom: 12,
    width: 58
  },
  outerRingWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center'
  },
  focalDot: {
    borderRadius: 999,
    height: 7,
    position: 'absolute',
    width: 7
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center'
  },
  stepper: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    marginTop: 13,
    paddingHorizontal: 11,
    paddingVertical: 9,
    width: '100%'
  },
  stepRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  stepLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7
  },
  stepInd: {
    alignItems: 'center',
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 999,
    borderWidth: 1,
    height: 16,
    justifyContent: 'center',
    width: 16
  },
  stepIndDone: {
    backgroundColor: 'rgba(34, 197, 94, 0.18)',
    borderColor: '#22C55E'
  },
  stepIndNum: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontFamily: monoFont,
    fontSize: 8.5,
    fontWeight: '800'
  },
  stepIndNumActive: {
    color: '#FFFFFF'
  },
  stepLabel: {
    color: 'rgba(255, 255, 255, 0.44)',
    fontSize: 11,
    fontWeight: '600'
  },
  stepLabelDone: {
    color: 'rgba(255, 255, 255, 0.85)'
  },
  stepLabelActive: {
    color: '#FFFFFF',
    fontWeight: '700'
  },
  stepTag: {
    color: 'rgba(255, 255, 255, 0.42)',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '700'
  },
  stepTagDone: {
    color: '#4ADE80'
  },
  progressTrack: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderRadius: 999,
    height: 2.5,
    marginTop: 12,
    overflow: 'hidden',
    width: '100%'
  },
  progressFill: {
    borderRadius: 999,
    height: '100%'
  },
  footer: {
    alignItems: 'center',
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 11,
    paddingTop: 9,
    width: '100%'
  },
  timerText: {
    color: 'rgba(255, 255, 255, 0.58)',
    fontFamily: monoFont,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    fontWeight: '600'
  },
  cancelBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  cancelBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    transform: [{ scale: 0.96 }]
  },
  cancelBtnText: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontSize: 10.5,
    fontWeight: '700'
  }
});
