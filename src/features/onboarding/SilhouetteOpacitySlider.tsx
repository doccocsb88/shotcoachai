import { useCallback, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from 'react-native';

import { monoFont, radius } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';

const MIN_OPACITY = 0.15;
const MAX_OPACITY = 1.0;
const THUMB_SIZE = 18;
const THUMB_RADIUS = THUMB_SIZE / 2;

interface Props {
  value: number;
  outlinesOn: boolean;
  onChange: (value: number) => void;
}

function clampOpacity(value: number): number {
  return Math.max(MIN_OPACITY, Math.min(MAX_OPACITY, value));
}

function ratioFromOpacity(value: number): number {
  return (clampOpacity(value) - MIN_OPACITY) / (MAX_OPACITY - MIN_OPACITY);
}

function opacityFromRatio(ratio: number): number {
  return clampOpacity(
    MIN_OPACITY + Math.max(0, Math.min(1, ratio)) * (MAX_OPACITY - MIN_OPACITY)
  );
}

export function SilhouetteOpacitySlider({ value, outlinesOn, onChange }: Props) {
  const { t } = useI18n();
  const { tokens } = useV3Theme();
  const trackWrapRef = useRef<View>(null);
  const trackMetricsRef = useRef({ pageX: 0, width: 0 });
  const onChangeRef = useRef(onChange);
  const [trackWidth, setTrackWidth] = useState(0);

  onChangeRef.current = onChange;

  const syncTrackMetrics = useCallback((onMeasured?: () => void) => {
    trackWrapRef.current?.measureInWindow((pageX, _pageY, width) => {
      if (width <= 0) return;
      trackMetricsRef.current = { pageX, width };
      setTrackWidth(prev => (prev === width ? prev : width));
      onMeasured?.();
    });
  }, []);

  const updateFromPageX = useCallback((pageX: number) => {
    const { pageX: trackPageX, width } = trackMetricsRef.current;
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
        const grantPageX = event.nativeEvent.pageX;
        syncTrackMetrics(() => {
          updateFromPageX(grantPageX);
        });
      },
      onPanResponderMove: event => {
        updateFromPageX(event.nativeEvent.pageX);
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
  const thumbOffset = Math.max(0, Math.min(trackWidth, fillRatio * trackWidth)) - THUMB_RADIUS;

  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: tokens.muted }]}>
        {t('onboarding.silhouetteLabel', {
          value: outlinesOn ? `${Math.round(clampOpacity(value) * 100)}%` : t('common.off')
        })}
      </Text>

      <View
        ref={trackWrapRef}
        collapsable={false}
        style={styles.trackWrap}
        onLayout={handleLayout}
        {...panResponder.panHandlers}
      >
        <View style={[styles.track, { backgroundColor: tokens.tray }]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: tokens.accent },
              trackWidth > 0
                ? { width: fillRatio * trackWidth }
                : { width: `${fillRatio * 100}%` }
            ]}
          />
        </View>
        <View
          style={[
            styles.thumb,
            {
              backgroundColor: tokens.accent,
              borderColor: tokens.core
            },
            trackWidth > 0
              ? { transform: [{ translateX: thumbOffset }] }
              : { left: `${fillRatio * 100}%`, marginLeft: -THUMB_RADIUS }
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 6,
    paddingTop: 6
  },
  label: {
    fontFamily: monoFont,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    minWidth: 94
  },
  trackWrap: {
    flex: 1,
    height: 28,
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
    borderRadius: THUMB_RADIUS,
    borderWidth: 2,
    height: THUMB_SIZE,
    left: 0,
    position: 'absolute',
    top: 5,
    width: THUMB_SIZE
  }
});
