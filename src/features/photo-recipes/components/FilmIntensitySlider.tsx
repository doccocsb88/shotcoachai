import * as Haptics from 'expo-haptics';
import { useCallback, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { monoFont, radius } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';

const THUMB_SIZE = 20;
const THUMB_RADIUS = THUMB_SIZE / 2;
const VERTICAL_THUMB_SIZE = 16;
const VERTICAL_THUMB_RADIUS = VERTICAL_THUMB_SIZE / 2;

interface Props {
  value: number; // 0..1
  onChange: (value: number) => void;
  onSlidingComplete?: (value: number) => void;
  darkSurface?: boolean;
  orientation?: 'horizontal' | 'vertical';
}

function clampIntensity(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

/**
 * Horizontal PanResponder strength slider (0-100%) styled for both light and dark V3 themes.
 */
export function FilmIntensitySlider({
  value,
  onChange,
  onSlidingComplete,
  darkSurface = false,
  orientation = 'horizontal'
}: Props) {
  const { tokens } = useV3Theme();
  const cardBg = darkSurface ? 'rgba(18, 22, 32, 0.88)' : tokens.card;
  const cardBorder = darkSurface ? 'rgba(255, 255, 255, 0.16)' : tokens.cardBorder;
  const mutedColor = darkSurface ? 'rgba(255, 255, 255, 0.68)' : tokens.muted;
  const trackBg = darkSurface ? 'rgba(255, 255, 255, 0.22)' : tokens.chipBorder;
  const textColor = darkSurface ? '#FFFFFF' : tokens.text;
  const accentTextColor = darkSurface ? '#93C5FD' : tokens.accentText;
  const trackWrapRef = useRef<View>(null);
  const trackMetricsRef = useRef({ pageX: 0, pageY: 0, width: 0, height: 0 });
  const onChangeRef = useRef(onChange);
  const onCompleteRef = useRef(onSlidingComplete);
  const orientationRef = useRef(orientation);
  const latestValueRef = useRef(clampIntensity(value));
  const [trackLength, setTrackLength] = useState(0);

  onChangeRef.current = onChange;
  onCompleteRef.current = onSlidingComplete;
  orientationRef.current = orientation;
  latestValueRef.current = clampIntensity(value);

  const syncTrackMetrics = useCallback(() => {
    trackWrapRef.current?.measureInWindow((pageX, pageY, width, height) => {
      const length = orientationRef.current === 'vertical' ? height : width;
      if (length <= 0) return;
      trackMetricsRef.current = { pageX, pageY, width, height };
      setTrackLength(length);
    });
  }, []);

  const computeFromPoint = useCallback((pageX: number, pageY: number): number | null => {
    const { pageX: trackPageX, pageY: trackPageY, width, height } = trackMetricsRef.current;
    if (orientationRef.current === 'vertical') {
      if (height <= 0) return null;
      const offsetFromBottom = trackPageY + height - pageY;
      const clampedOffset = Math.max(0, Math.min(height, offsetFromBottom));
      return clampIntensity(clampedOffset / height);
    }
    if (width <= 0) return null;
    const clampedOffset = Math.max(0, Math.min(width, pageX - trackPageX));
    return clampIntensity(clampedOffset / width);
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: event => {
        syncTrackMetrics();
        const next = computeFromPoint(event.nativeEvent.pageX, event.nativeEvent.pageY);
        if (next !== null) {
          latestValueRef.current = next;
          onChangeRef.current(next);
        }
      },
      onPanResponderMove: event => {
        const next = computeFromPoint(event.nativeEvent.pageX, event.nativeEvent.pageY);
        if (next !== null) {
          latestValueRef.current = next;
          onChangeRef.current(next);
        }
      },
      onPanResponderRelease: event => {
        const next =
          computeFromPoint(event.nativeEvent.pageX, event.nativeEvent.pageY) ??
          latestValueRef.current;
        latestValueRef.current = next;
        onCompleteRef.current?.(next);
      },
      onPanResponderTerminate: () => {
        onCompleteRef.current?.(latestValueRef.current);
      }
    })
  ).current;

  const handleLayout = useCallback(
    (_event: LayoutChangeEvent) => {
      syncTrackMetrics();
    },
    [syncTrackMetrics]
  );

  const handleReset = () => {
    if (latestValueRef.current >= 0.995) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    latestValueRef.current = 1;
    onChange(1);
    onSlidingComplete?.(1);
  };

  const clampedValue = clampIntensity(value);

  if (orientation === 'vertical') {
    const fillHeight = trackLength > 0 ? clampedValue * trackLength : undefined;
    const thumbTop =
      trackLength > 0
        ? Math.max(0, Math.min(trackLength, (1 - clampedValue) * trackLength)) -
          VERTICAL_THUMB_RADIUS
        : 0;

    return (
      <View
        style={[
          styles.verticalContainer,
          {
            backgroundColor: darkSurface ? 'rgba(10, 14, 22, 0.76)' : cardBg,
            borderColor: cardBorder
          }
        ]}
      >
        <Text style={[styles.verticalLabel, { color: mutedColor }]}>STR</Text>

        <View
          ref={trackWrapRef}
          collapsable={false}
          style={styles.verticalTrackWrap}
          onLayout={handleLayout}
          accessibilityRole="adjustable"
          accessibilityLabel="Film strength"
          {...panResponder.panHandlers}
        >
          <View style={[styles.verticalTrack, { backgroundColor: trackBg }]}>
            <View
              style={[
                styles.verticalFill,
                { backgroundColor: tokens.accent },
                fillHeight !== undefined
                  ? { height: fillHeight }
                  : { height: `${clampedValue * 100}%` }
              ]}
            />
          </View>
          <View
            style={[
              styles.verticalThumb,
              { borderColor: tokens.accent },
              trackLength > 0
                ? { transform: [{ translateY: thumbTop }] }
                : { top: `${(1 - clampedValue) * 100}%`, marginTop: -VERTICAL_THUMB_RADIUS }
            ]}
          />
        </View>

        <Pressable
          accessibilityLabel="Reset film strength to 100%"
          accessibilityRole="button"
          hitSlop={8}
          onPress={handleReset}
          style={({ pressed }) => [styles.verticalValuePill, pressed && styles.pressed]}
        >
          <Text
            style={[
              styles.verticalValueText,
              { color: clampedValue < 0.995 ? accentTextColor : textColor }
            ]}
          >
            {Math.round(clampedValue * 100)}%
          </Text>
        </Pressable>
      </View>
    );
  }

  const thumbOffset =
    Math.max(0, Math.min(trackLength, clampedValue * trackLength)) - THUMB_RADIUS;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: cardBg,
          borderColor: cardBorder
        }
      ]}
    >
      <Text style={[styles.label, { color: mutedColor }]}>STRENGTH</Text>

      <View
        ref={trackWrapRef}
        collapsable={false}
        style={styles.trackWrap}
        onLayout={handleLayout}
        {...panResponder.panHandlers}
      >
        <View style={[styles.track, { backgroundColor: trackBg }]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: tokens.accent },
              trackLength > 0
                ? { width: clampedValue * trackLength }
                : { width: `${clampedValue * 100}%` }
            ]}
          />
        </View>
        <View
          style={[
            styles.thumb,
            { borderColor: tokens.accent },
            trackLength > 0
              ? { transform: [{ translateX: thumbOffset }] }
              : { left: `${clampedValue * 100}%`, marginLeft: -THUMB_RADIUS }
          ]}
        />
      </View>

      <Pressable
        accessibilityLabel="Reset film strength to 100%"
        accessibilityRole="button"
        hitSlop={8}
        onPress={handleReset}
        style={({ pressed }) => [styles.valuePill, pressed && styles.pressed]}
      >
        <Text
          style={[
            styles.valueText,
            { color: clampedValue < 0.995 ? accentTextColor : textColor }
          ]}
        >
          {Math.round(clampedValue * 100)}%
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 5
  },
  label: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  trackWrap: {
    flex: 1,
    height: 30,
    justifyContent: 'center'
  },
  track: {
    borderRadius: radius.pill,
    height: 4,
    overflow: 'hidden'
  },
  fill: {
    height: '100%'
  },
  thumb: {
    backgroundColor: '#FFFFFF',
    borderRadius: THUMB_RADIUS,
    borderWidth: 2,
    elevation: 3,
    height: THUMB_SIZE,
    left: 0,
    position: 'absolute',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    top: 5,
    width: THUMB_SIZE
  },
  valuePill: {
    alignItems: 'flex-end',
    minWidth: 38
  },
  valueText: {
    fontFamily: monoFont,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.7
  },
  verticalContainer: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 10,
    width: 40
  },
  verticalLabel: {
    fontFamily: monoFont,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.6
  },
  verticalTrackWrap: {
    alignItems: 'center',
    height: 132,
    justifyContent: 'center',
    width: 28
  },
  verticalTrack: {
    borderRadius: radius.pill,
    height: '100%',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    width: 4
  },
  verticalFill: {
    width: '100%'
  },
  verticalThumb: {
    backgroundColor: '#FFFFFF',
    borderRadius: VERTICAL_THUMB_RADIUS,
    borderWidth: 2,
    elevation: 3,
    height: VERTICAL_THUMB_SIZE,
    left: 6,
    position: 'absolute',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.28,
    shadowRadius: 4,
    top: 0,
    width: VERTICAL_THUMB_SIZE
  },
  verticalValuePill: {
    alignItems: 'center',
    minWidth: 32
  },
  verticalValueText: {
    fontFamily: monoFont,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  }
});
