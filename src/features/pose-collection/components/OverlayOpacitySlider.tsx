import { useCallback, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from 'react-native';

import { monoFont, radius } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';

const MIN_OPACITY = 0.15;
const MAX_OPACITY = 1.0;
const THUMB_SIZE = 20;
const THUMB_RADIUS = THUMB_SIZE / 2;
const VERTICAL_THUMB_SIZE = 16;
const VERTICAL_THUMB_RADIUS = VERTICAL_THUMB_SIZE / 2;

interface Props {
  value: number;
  onChange: (value: number) => void;
  orientation?: 'horizontal' | 'vertical';
}

function clampOpacity(value: number): number {
  return Math.max(MIN_OPACITY, Math.min(MAX_OPACITY, value));
}

function ratioFromOpacity(value: number): number {
  return (clampOpacity(value) - MIN_OPACITY) / (MAX_OPACITY - MIN_OPACITY);
}

function opacityFromRatio(ratio: number): number {
  return clampOpacity(MIN_OPACITY + Math.max(0, Math.min(1, ratio)) * (MAX_OPACITY - MIN_OPACITY));
}

export function OverlayOpacitySlider({ value, onChange, orientation = 'horizontal' }: Props) {
  const { tokens } = useV3Theme();
  const trackWrapRef = useRef<View>(null);
  const trackMetricsRef = useRef({ pageX: 0, pageY: 0, width: 0, height: 0 });
  const onChangeRef = useRef(onChange);
  const orientationRef = useRef(orientation);
  const [trackLength, setTrackLength] = useState(0);

  onChangeRef.current = onChange;
  orientationRef.current = orientation;

  const syncTrackMetrics = useCallback(() => {
    trackWrapRef.current?.measureInWindow((pageX, pageY, width, height) => {
      const length = orientationRef.current === 'vertical' ? height : width;
      if (length <= 0) return;
      trackMetricsRef.current = { pageX, pageY, width, height };
      setTrackLength(length);
    });
  }, []);

  const updateFromTouch = useCallback((pageX: number, pageY: number) => {
    const { pageX: trackPageX, pageY: trackPageY, width, height } = trackMetricsRef.current;
    if (orientationRef.current === 'vertical') {
      if (height <= 0) return;
      const touchOffsetFromBottom = trackPageY + height - pageY;
      const clampedOffset = Math.max(0, Math.min(height, touchOffsetFromBottom));
      onChangeRef.current(opacityFromRatio(clampedOffset / height));
      return;
    }

    if (width <= 0) return;
    const touchOffset = pageX - trackPageX;
    const clampedOffset = Math.max(0, Math.min(width, touchOffset));
    onChangeRef.current(opacityFromRatio(clampedOffset / width));
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: event => {
        syncTrackMetrics();
        updateFromTouch(event.nativeEvent.pageX, event.nativeEvent.pageY);
      },
      onPanResponderMove: event => {
        updateFromTouch(event.nativeEvent.pageX, event.nativeEvent.pageY);
      }
    })
  ).current;

  const handleLayout = useCallback(
    (_event: LayoutChangeEvent) => {
      syncTrackMetrics();
    },
    [syncTrackMetrics]
  );

  const fillRatio = ratioFromOpacity(value);

  if (orientation === 'vertical') {
    const fillHeight = trackLength > 0 ? fillRatio * trackLength : undefined;
    const thumbTop =
      trackLength > 0
        ? Math.max(0, Math.min(trackLength, (1 - fillRatio) * trackLength)) - VERTICAL_THUMB_RADIUS
        : 0;

    return (
      <View style={styles.verticalCol}>
        <View
          ref={trackWrapRef}
          collapsable={false}
          style={styles.verticalTrackWrap}
          onLayout={handleLayout}
          accessibilityRole="adjustable"
          accessibilityLabel="Pose guide opacity"
          {...panResponder.panHandlers}
        >
          <View style={styles.verticalTrack}>
            <View
              style={[
                styles.verticalFill,
                { backgroundColor: tokens.accent },
                fillHeight !== undefined
                  ? { height: fillHeight }
                  : { height: `${fillRatio * 100}%` }
              ]}
            />
          </View>
          <View
            style={[
              styles.verticalThumb,
              { borderColor: tokens.accent },
              trackLength > 0
                ? { transform: [{ translateY: thumbTop }] }
                : { top: `${(1 - fillRatio) * 100}%`, marginTop: -VERTICAL_THUMB_RADIUS }
            ]}
          />
        </View>
        <Text style={styles.verticalValue}>{Math.round(clampOpacity(value) * 100)}%</Text>
      </View>
    );
  }

  const thumbOffset = Math.max(0, Math.min(trackLength, fillRatio * trackLength)) - THUMB_RADIUS;

  return (
    <View style={styles.row}>
      <View
        ref={trackWrapRef}
        collapsable={false}
        style={styles.trackWrap}
        onLayout={handleLayout}
        {...panResponder.panHandlers}
      >
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              { backgroundColor: tokens.accent },
              trackLength > 0
                ? { width: fillRatio * trackLength }
                : { width: `${fillRatio * 100}%` }
            ]}
          />
        </View>
        <View
          style={[
            styles.thumb,
            trackLength > 0
              ? { transform: [{ translateX: thumbOffset }] }
              : { left: `${fillRatio * 100}%`, marginLeft: -THUMB_RADIUS }
          ]}
        />
      </View>
      <Text style={styles.value}>{Math.round(clampOpacity(value) * 100)}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minWidth: 0
  },
  trackWrap: {
    flex: 1,
    height: 32,
    justifyContent: 'center'
  },
  track: {
    backgroundColor: 'rgba(255,255,255,0.22)',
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
    height: THUMB_SIZE,
    left: 0,
    position: 'absolute',
    top: 6,
    width: THUMB_SIZE
  },
  value: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    textAlign: 'right',
    width: 36
  },
  verticalCol: {
    alignItems: 'center',
    gap: 6
  },
  verticalTrackWrap: {
    alignItems: 'center',
    height: 110,
    justifyContent: 'center',
    width: 28
  },
  verticalTrack: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: radius.pill,
    height: '100%',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    width: 4
  },
  verticalFill: {
    borderRadius: radius.pill,
    width: '100%'
  },
  verticalThumb: {
    backgroundColor: '#FFFFFF',
    borderRadius: VERTICAL_THUMB_RADIUS,
    borderWidth: 2,
    height: VERTICAL_THUMB_SIZE,
    left: (28 - VERTICAL_THUMB_SIZE) / 2,
    position: 'absolute',
    top: 0,
    width: VERTICAL_THUMB_SIZE
  },
  verticalValue: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    textAlign: 'center',
    width: 30
  }
});
