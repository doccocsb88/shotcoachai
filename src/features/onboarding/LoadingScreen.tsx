import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';

interface Props {
  /** Invoked after the first layout + animation frame so the native splash can hide cleanly. */
  onReady?: () => void;
  /** Triggers smooth cross-dissolve + slight scale exit over the next screen. */
  exiting?: boolean;
  /** Invoked once the exit transition finishes so the parent can unmount the overlay. */
  onExitComplete?: () => void;
}

const DIAL_TICK_COUNT = 19;
const DIAL_CENTER_INDEX = 9;
const DIAL_TICKS = Array.from({ length: DIAL_TICK_COUNT }, (_, idx) => idx);

/**
 * Option 3 — Minimalist Monolith & Horizon Dial (Swiss Hardware Instant).
 * Zero-flicker handoff from static native splash (`98×98` centered Monolith)
 * followed by AI sparkle pop, typographic lockup, and mechanical 0.0° horizon dial.
 */
export function LoadingScreen({ onReady, exiting = false, onExitComplete }: Props) {
  const { t } = useI18n();
  const { tokens, isDark, cardShadow } = useV3Theme();
  const insets = useSafeAreaInsets();
  const [horizonLocked, setHorizonLocked] = useState(false);

  const didNotifyReadyRef = useRef(false);
  const handleLayout = useCallback(() => {
    if (didNotifyReadyRef.current) return;
    didNotifyReadyRef.current = true;
    requestAnimationFrame(() => {
      onReady?.();
    });
  }, [onReady]);

  // Overlay exit animation
  const exitOpacity = useRef(new Animated.Value(1)).current;
  const exitScale = useRef(new Animated.Value(1)).current;
  const didStartExitRef = useRef(false);

  // Intro choreography values
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const sparkleScale = useRef(new Animated.Value(0.4)).current;
  const sparkleRotate = useRef(new Animated.Value(-20)).current;
  const sparkleOpacity = useRef(new Animated.Value(0)).current;
  const lockupOpacity = useRef(new Animated.Value(0)).current;
  const lockupTranslateY = useRef(new Animated.Value(8)).current;
  const dialOpacity = useRef(new Animated.Value(0)).current;
  const dialTranslateX = useRef(new Animated.Value(36)).current;
  const readyDotOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const introAnim = Animated.parallel([
      Animated.timing(glowOpacity, {
        toValue: 1,
        duration: 650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.sequence([
        Animated.delay(180),
        Animated.parallel([
          Animated.timing(lockupOpacity, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(lockupTranslateY, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          })
        ])
      ]),
      Animated.sequence([
        Animated.delay(220),
        Animated.parallel([
          Animated.timing(sparkleOpacity, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(sparkleScale, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: true
          }),
          Animated.timing(sparkleRotate, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          })
        ])
      ]),
      Animated.sequence([
        Animated.delay(260),
        Animated.timing(dialOpacity, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        })
      ]),
      Animated.sequence([
        Animated.delay(280),
        Animated.timing(dialTranslateX, {
          toValue: 0,
          duration: 720,
          easing: Easing.out(Easing.back(1.15)),
          useNativeDriver: true
        })
      ]),
      Animated.sequence([
        Animated.delay(880),
        Animated.timing(readyDotOpacity, {
          toValue: 1,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        })
      ])
    ]);

    introAnim.start();

    const lockTimer = setTimeout(() => {
      setHorizonLocked(true);
    }, 860);

    return () => {
      introAnim.stop();
      clearTimeout(lockTimer);
    };
  }, [
    dialOpacity,
    dialTranslateX,
    glowOpacity,
    lockupOpacity,
    lockupTranslateY,
    readyDotOpacity,
    sparkleOpacity,
    sparkleRotate,
    sparkleScale
  ]);

  useEffect(() => {
    if (!exiting || didStartExitRef.current) return;
    didStartExitRef.current = true;

    const exitAnim = Animated.parallel([
      Animated.timing(exitOpacity, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.timing(exitScale, {
        toValue: 1.03,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      })
    ]);

    exitAnim.start(({ finished }) => {
      if (finished) {
        onExitComplete?.();
      }
    });

    return () => {
      exitAnim.stop();
    };
  }, [exiting, exitOpacity, exitScale, onExitComplete]);

  const sparkleSpin = sparkleRotate.interpolate({
    inputRange: [-20, 0],
    outputRange: ['-20deg', '0deg']
  });

  const bottomInset = Math.max(insets.bottom, 16);

  return (
    <Animated.View
      onLayout={handleLayout}
      pointerEvents={exiting ? 'none' : 'auto'}
      style={[
        styles.container,
        {
          backgroundColor: tokens.bg,
          opacity: exitOpacity,
          transform: [{ scale: exitScale }]
        }
      ]}
    >
      {/* Top spacer keeps 98×98 Monolith at exact 50% vertical center */}
      <View style={styles.topSpacer} />

      {/* Center Monolith Anchor */}
      <View style={styles.centerStage}>
        <Animated.View
          pointerEvents="none"
          style={[styles.glowWrap, { opacity: glowOpacity }]}
        >
          <Svg width={280} height={280} viewBox="0 0 280 280">
            <Defs>
              <RadialGradient id="studioGlow" cx="50%" cy="50%" r="50%">
                <Stop
                  offset="0%"
                  stopColor={tokens.accent}
                  stopOpacity={isDark ? 0.16 : 0.11}
                />
                <Stop offset="70%" stopColor={tokens.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={140} cy={140} r={140} fill="url(#studioGlow)" />
          </Svg>
        </Animated.View>

        <View
          style={[
            styles.monolithTray,
            {
              backgroundColor: tokens.tray,
              borderColor: tokens.trayBorder
            },
            cardShadow
          ]}
        >
          <View
            style={[
              styles.monolithCore,
              {
                backgroundColor: tokens.core,
                borderColor: tokens.cardBorder
              }
            ]}
          >
            <View style={styles.emblemBox}>
              <Svg width={48} height={48} viewBox="0 0 64 64" fill="none">
                <Path
                  d="M31 11C23.6 11 18.4 15.6 16.9 22.1L30.5 22.1L35.8 12.8C34.3 11.6 32.7 11 31 11Z"
                  fill={tokens.accent}
                  fillOpacity={0.95}
                />
                <Path
                  d="M50.6 22.4C46.8 16 40.9 13.2 34.7 15.1L41.4 26.8L52 26.8C52 25.3 51.5 23.8 50.6 22.4Z"
                  fill={tokens.accent}
                  fillOpacity={0.82}
                />
                <Path
                  d="M50.6 45C54.3 38.6 53.3 32.1 48.8 27.6L42 39.4L47.3 48.8C48.8 47.8 49.8 46.5 50.6 45Z"
                  fill={tokens.accent}
                  fillOpacity={0.95}
                />
                <Path
                  d="M31 56.4C38.4 56.4 43.6 51.8 45.1 45.3L31.5 45.3L26.2 54.6C27.7 55.8 29.3 56.4 31 56.4Z"
                  fill={tokens.accent}
                  fillOpacity={0.82}
                />
                <Path
                  d="M11.4 45C15.2 51.4 21.1 54.2 27.3 52.3L20.6 40.6L10 40.6C10 42.1 10.5 43.6 11.4 45Z"
                  fill={tokens.accent}
                  fillOpacity={0.95}
                />
                <Path
                  d="M11.4 22.4C7.7 28.8 8.7 35.3 13.2 39.8L20 28L14.7 18.6C13.2 19.6 12.2 20.9 11.4 22.4Z"
                  fill={tokens.accent}
                  fillOpacity={0.82}
                />
              </Svg>

              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    opacity: sparkleOpacity,
                    transform: [
                      { scale: sparkleScale },
                      { rotate: sparkleSpin }
                    ]
                  }
                ]}
              >
                <Svg width={48} height={48} viewBox="0 0 64 64" fill="none">
                  <Path
                    d="M51 6L52.4 10.6L57 12L52.4 13.4L51 18L49.6 13.4L45 12L49.6 10.6L51 6Z"
                    fill={tokens.accent}
                  />
                  <Path
                    d="M57 18L57.8 20.2L60 21L57.8 21.8L57 24L56.2 21.8L54 21L56.2 20.2L57 18Z"
                    fill={tokens.accent}
                    fillOpacity={0.85}
                  />
                </Svg>
              </Animated.View>
            </View>
          </View>
        </View>
      </View>

      {/* Bottom Area: Typographic Lockup */}
      <View style={styles.bottomArea}>
        <Animated.View
          style={[
            styles.lockupWrap,
            {
              opacity: lockupOpacity,
              transform: [{ translateY: lockupTranslateY }]
            }
          ]}
        >
          <View style={styles.wordmarkRow}>
            <Text style={[styles.wordmark, { color: tokens.text }]}>ShotCoach</Text>
            <Text style={[styles.wordmarkDot, { color: tokens.accent }]}>.</Text>
          </View>
          <Text style={[styles.subtitle, { color: tokens.tertiary }]}>
            {t('onboarding.aiPhotoCoachCaps')}
          </Text>
        </Animated.View>
      </View>

      {/* Lower-Third Mechanical Horizon Dial */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.dialWrap,
          {
            bottom: bottomInset + 46,
            opacity: dialOpacity
          }
        ]}
      >
        <View style={[styles.dialNeedle, { backgroundColor: tokens.accent }]} />

        <View style={styles.dialWindow}>
          <Animated.View
            style={[
              styles.dialTrack,
              { transform: [{ translateX: dialTranslateX }] }
            ]}
          >
            {DIAL_TICKS.map(idx => {
              const isZero = idx === DIAL_CENTER_INDEX;
              const isTall = idx % 3 === 0;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dialTick,
                    isZero
                      ? {
                          height: 16,
                          width: 2,
                          backgroundColor: tokens.accent,
                          opacity: 1
                        }
                      : isTall
                        ? {
                            height: 13,
                            backgroundColor: tokens.tertiary,
                            opacity: 0.78
                          }
                        : {
                            height: 7,
                            backgroundColor: tokens.tertiary,
                            opacity: 0.45
                          }
                  ]}
                />
              );
            })}
          </Animated.View>

          <LinearGradient
            pointerEvents="none"
            colors={[tokens.fadeFrom, tokens.fadeTransparent]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.dialFade, styles.dialFadeLeft]}
          />
          <LinearGradient
            pointerEvents="none"
            colors={[tokens.fadeTransparent, tokens.fadeFrom]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.dialFade, styles.dialFadeRight]}
          />
        </View>

        <View style={styles.readoutRow}>
          <Animated.View
            style={[
              styles.readyDot,
              {
                backgroundColor: tokens.success,
                opacity: readyDotOpacity
              }
            ]}
          />
          <Text style={[styles.readoutText, { color: tokens.muted }]}>
            {horizonLocked ? t('onboarding.loadingHorizon') : t('onboarding.loadingAligning')}
          </Text>
        </View>
      </Animated.View>

      {/* Footer Version Engraving */}
      <Text
        style={[
          styles.footerVersion,
          {
            bottom: Math.max(insets.bottom, 12) + 8,
            color: tokens.tertiary
          }
        ]}
      >
        OPTICAL AI
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    zIndex: 99
  },
  topSpacer: {
    flex: 1
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative'
  },
  glowWrap: {
    height: 280,
    position: 'absolute',
    width: 280
  },
  monolithTray: {
    borderCurve: 'continuous',
    borderRadius: 28,
    borderWidth: 1,
    height: 98,
    padding: 6,
    width: 98
  },
  monolithCore: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    overflow: 'hidden'
  },
  emblemBox: {
    height: 48,
    position: 'relative',
    width: 48
  },
  bottomArea: {
    alignItems: 'center',
    flex: 1
  },
  lockupWrap: {
    alignItems: 'center',
    marginTop: 22
  },
  wordmarkRow: {
    alignItems: 'baseline',
    flexDirection: 'row'
  },
  wordmark: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -1.1
  },
  wordmarkDot: {
    fontSize: 30,
    fontWeight: '800',
    marginLeft: 1
  },
  subtitle: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginTop: 5
  },
  dialWrap: {
    alignItems: 'center',
    position: 'absolute',
    width: 210
  },
  dialNeedle: {
    borderRadius: 999,
    height: 9,
    marginBottom: 4,
    width: 2
  },
  dialWindow: {
    alignItems: 'center',
    height: 22,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    position: 'relative',
    width: 210
  },
  dialTrack: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 9,
    height: 18,
    justifyContent: 'center'
  },
  dialTick: {
    borderRadius: 999,
    width: 1.5
  },
  dialFade: {
    bottom: 0,
    position: 'absolute',
    top: 0,
    width: 44
  },
  dialFadeLeft: {
    left: 0
  },
  dialFadeRight: {
    right: 0
  },
  readoutRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginTop: 7
  },
  readyDot: {
    borderRadius: 3,
    height: 5.5,
    width: 5.5
  },
  readoutText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9
  },
  footerVersion: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.0,
    position: 'absolute'
  }
});
