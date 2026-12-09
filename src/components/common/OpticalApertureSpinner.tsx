import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useV3Theme } from '../../core/store/studioThemeStore';

export type OpticalApertureSpinnerTone = 'auto' | 'dark' | 'onAccent';

export interface OpticalApertureSpinnerProps {
  /** Overall diameter in logical pixels (defaults to `58` from the Coach HUD). */
  size?: number;
  /** Color for the 6 aperture blades and pulsing focal dot (defaults to theme accent). */
  color?: string;
  /** Optional explicit stroke color for the outer dashed reticle ring. */
  outerRingColor?: string;
  /** Optional explicit stroke color for the inner aperture bezel circle. */
  innerRingColor?: string;
  /** Surface contrast preset for subtle bezel rings (defaults to `'auto'`). */
  tone?: OpticalApertureSpinnerTone;
  /** Whether to render the rotating dashed outer ring (defaults to `size >= 28`). */
  showOuterRing?: boolean;
  /** Whether mechanical rotation and breathing loops are active (defaults to `true`). */
  animated?: boolean;
  /** Optional container style overrides. */
  style?: StyleProp<ViewStyle>;
}

const APERTURE_BLADES_PATH =
  'M24 4L33 19M41.3 14L27 21M41.3 34L27 27M24 44L15 29M6.7 34L21 27M6.7 14L21 21';

/**
 * Reusable 6-blade mechanical camera aperture spinner extracted from
 * `OpticalApertureLoadingHud`. Adapts ring contrast and stroke weight across
 * full-card overlays and compact inline buttons.
 */
export function OpticalApertureSpinner({
  size = 58,
  color,
  outerRingColor,
  innerRingColor,
  tone = 'auto',
  showOuterRing,
  animated = true,
  style
}: OpticalApertureSpinnerProps) {
  const { tokens, isDark } = useV3Theme();
  const resolvedColor = color ?? tokens.accent;

  const hasOuterRing = showOuterRing ?? size >= 28;
  const innerSize = hasOuterRing ? Math.round(size * (44 / 58)) : size;
  const dotSize = Math.max(3.5, Math.round(innerSize * (7 / 44)));

  const innerRingStrokeWidth = innerSize <= 24 ? 2.2 : 1.3;
  const bladesStrokeWidth = innerSize <= 24 ? 3 : 2;
  const outerRingStrokeWidth = size < 40 ? 1.4 : 1;

  const isDarkSurface = tone === 'dark' || (tone === 'auto' && isDark);
  const resolvedOuterRingColor =
    outerRingColor ??
    (tone === 'onAccent'
      ? resolvedColor
      : isDarkSurface
        ? 'rgba(255, 255, 255, 0.20)'
        : 'rgba(15, 23, 42, 0.18)');
  const resolvedInnerRingColor =
    innerRingColor ??
    (tone === 'onAccent'
      ? resolvedColor
      : isDarkSurface
        ? 'rgba(255, 255, 255, 0.22)'
        : 'rgba(15, 23, 42, 0.20)');

  const outerRingOpacity = tone === 'onAccent' && !outerRingColor ? 0.3 : 1;
  const innerRingOpacity = tone === 'onAccent' && !innerRingColor ? 0.36 : 1;

  const outerRingSpin = useRef(new Animated.Value(0)).current;
  const apertureSpin = useRef(new Animated.Value(0)).current;
  const apertureBreath = useRef(new Animated.Value(0)).current;
  const dotPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    outerRingSpin.setValue(0);
    apertureSpin.setValue(0);
    apertureBreath.setValue(0);
    dotPulse.setValue(0);

    if (!animated) {
      return;
    }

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

    const outerLoop = hasOuterRing
      ? Animated.loop(
          Animated.timing(outerRingSpin, {
            toValue: 1,
            duration: 10000,
            easing: Easing.linear,
            useNativeDriver: true
          })
        )
      : null;

    outerLoop?.start();
    innerSpinLoop.start();
    breathLoop.start();
    dotLoop.start();

    return () => {
      outerLoop?.stop();
      innerSpinLoop.stop();
      breathLoop.stop();
      dotLoop.stop();
    };
  }, [animated, hasOuterRing, outerRingSpin, apertureSpin, apertureBreath, dotPulse]);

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

  return (
    <View
      pointerEvents="none"
      style={[styles.container, { width: size, height: size }, style]}
    >
      {hasOuterRing ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.outerRingWrap, { transform: [{ rotate: outerRotate }] }]}
        >
          <Svg width={size} height={size} viewBox="0 0 58 58" fill="none">
            <Circle
              cx={29}
              cy={29}
              r={27.5}
              stroke={resolvedOuterRingColor}
              strokeOpacity={outerRingOpacity}
              strokeWidth={outerRingStrokeWidth}
              strokeDasharray="3 4"
            />
          </Svg>
        </Animated.View>
      ) : null}

      <Animated.View
        pointerEvents="none"
        style={{
          transform: [{ rotate: innerRotate }, { scale: innerScale }]
        }}
      >
        <Svg width={innerSize} height={innerSize} viewBox="0 0 48 48" fill="none">
          <Circle
            cx={24}
            cy={24}
            r={20}
            stroke={resolvedInnerRingColor}
            strokeOpacity={innerRingOpacity}
            strokeWidth={innerRingStrokeWidth}
          />
          <Path
            d={APERTURE_BLADES_PATH}
            stroke={resolvedColor}
            strokeWidth={bladesStrokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.focalDot,
          {
            width: dotSize,
            height: dotSize,
            backgroundColor: resolvedColor,
            opacity: dotOpacity,
            transform: [{ scale: dotScale }]
          }
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  outerRingWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center'
  },
  focalDot: {
    borderRadius: 999,
    position: 'absolute'
  }
});
