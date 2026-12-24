import { useCallback, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { monoFont, radius } from '../../../constants/theme';
import { useStudioThemeStore, useV3Theme } from '../../../core/store/studioThemeStore';
import { useI18n } from '../../../i18n';
import { triggerControlHaptic } from '../../camera/cameraHaptics';

const THUMB_SIZE = 20;
const THUMB_RADIUS = THUMB_SIZE / 2;

interface Props {
  value: number; // 0..1
  onChange: (value: number) => void;
  onSlidingComplete?: (value: number) => void;
  darkSurface?: boolean;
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
  darkSurface = false
}: Props) {
  const { t } = useI18n();
  const { tokens } = useV3Theme();
  const cardBg = darkSurface ? 'rgba(18, 22, 32, 0.88)' : tokens.card;
  const cardBorder = darkSurface ? 'rgba(255, 255, 255, 0.16)' : tokens.cardBorder;
  const mutedColor = darkSurface ? 'rgba(255, 255, 255, 0.68)' : tokens.muted;
  const trackBg = darkSurface ? 'rgba(255, 255, 255, 0.22)' : tokens.chipBorder;
  const textColor = darkSurface ? '#FFFFFF' : tokens.text;
  const accentTextColor = darkSurface ? tokens.accent : tokens.accentText;
  const trackWrapRef = useRef<View>(null);
  const trackMetricsRef = useRef({ pageX: 0, width: 0 });
  const onChangeRef = useRef(onChange);
  const onCompleteRef = useRef(onSlidingComplete);
  const latestValueRef = useRef(clampIntensity(value));
  const [trackLength, setTrackLength] = useState(0);

  onChangeRef.current = onChange;
  onCompleteRef.current = onSlidingComplete;
  latestValueRef.current = clampIntensity(value);

  const syncTrackMetrics = useCallback(() => {
    trackWrapRef.current?.measureInWindow((pageX, _pageY, width) => {
      if (width <= 0) return;
      trackMetricsRef.current = { pageX, width };
      setTrackLength(width);
    });
  }, []);

  const computeFromPoint = useCallback((pageX: number): number | null => {
    const { pageX: trackPageX, width } = trackMetricsRef.current;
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
        const next = computeFromPoint(event.nativeEvent.pageX);
        if (next !== null) {
          latestValueRef.current = next;
          onChangeRef.current(next);
        }
      },
      onPanResponderMove: event => {
        const next = computeFromPoint(event.nativeEvent.pageX);
        if (next !== null) {
          latestValueRef.current = next;
          onChangeRef.current(next);
        }
      },
      onPanResponderRelease: event => {
        const next =
          computeFromPoint(event.nativeEvent.pageX) ??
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
    triggerControlHaptic(useStudioThemeStore.getState().prefHaptic);
    latestValueRef.current = 1;
    onChange(1);
    onSlidingComplete?.(1);
  };

  const clampedValue = clampIntensity(value);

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
      <Text style={[styles.label, { color: mutedColor }]}>{t('films.strengthCaps')}</Text>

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
  }
});
