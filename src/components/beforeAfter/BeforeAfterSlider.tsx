import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { BlurView } from 'expo-blur';
import { CaretLeft, CaretRight } from 'phosphor-react-native';

import { colors, radius, shadows } from '../../constants/theme';

const SPLIT_MIN = 0.06;
const SPLIT_MAX = 0.94;
const glassBlue = '#2F6BFF';
const glassBorder = 'rgba(255, 255, 255, 0.72)';

export interface BeforeAfterSliderProps {
  beforeUri: string;
  afterUri: string | null;
  isLoadingAfter: boolean;
}

export function BeforeAfterSlider({ beforeUri, afterUri, isLoadingAfter }: BeforeAfterSliderProps) {
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [splitRatio, setSplitRatio] = useState(0.5);

  useEffect(() => {
    if (afterUri && !isLoadingAfter) {
      setSplitRatio(0.5);
    }
  }, [afterUri, isLoadingAfter]);

  const clampSplit = useCallback((ratio: number) => {
    return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, ratio));
  }, []);

  const updateSplitFromLocation = useCallback(
    (locationX: number) => {
      const w = layout.width;
      if (w <= 0) return;
      setSplitRatio(clampSplit(locationX / w));
    },
    [clampSplit, layout.width]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: evt => {
          updateSplitFromLocation(evt.nativeEvent.locationX);
        },
        onPanResponderMove: evt => {
          updateSplitFromLocation(evt.nativeEvent.locationX);
        }
      }),
    [updateSplitFromLocation]
  );

  const splitPx = layout.width > 0 ? splitRatio * layout.width : 0;

  return (
    <View
      style={styles.comparisonRoot}
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        setLayout({ width, height });
      }}
      {...panResponder.panHandlers}
    >
      {layout.width > 0 ? (
        <>
          <View style={[StyleSheet.absoluteFill, styles.comparisonImageClip]}>
            {afterUri && !isLoadingAfter ? (
              <Image
                source={{ uri: afterUri }}
                style={{ width: layout.width, height: layout.height }}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.afterLoadingFill, { width: layout.width, height: layout.height }]} />
            )}
          </View>

          <View
            style={[
              styles.beforeClip,
              {
                width: splitPx,
                height: layout.height
              }
            ]}
            pointerEvents="none"
          >
            <Image
              source={{ uri: beforeUri }}
              style={{ width: layout.width, height: layout.height }}
              resizeMode="cover"
            />
          </View>

          <View style={[styles.badgePill, styles.badgeBefore]} pointerEvents="none">
            <Text style={styles.badgeBeforeText}>Before</Text>
          </View>
          <View style={[styles.badgePill, styles.badgeAfterPill]} pointerEvents="none">
            <Text style={styles.badgeAfterText}>After</Text>
          </View>

          {isLoadingAfter ? (
            <View
              pointerEvents="none"
              style={[styles.loadingOverlay, { width: layout.width, height: layout.height }]}
            >
              <BlurView intensity={72} tint="light" style={styles.loadingCard}>
                <View style={styles.loadingCardContent}>
                  <ActivityIndicator size="large" color={glassBlue} />
                  <Text style={styles.afterLoadingCaption}>Making your photo look better…</Text>
                  <Text style={styles.afterLoadingCode}>This usually takes a moment</Text>
                </View>
              </BlurView>
            </View>
          ) : null}

          {layout.width > 0 ? (
            <>
              <View
                pointerEvents="none"
                style={[
                  styles.dividerLine,
                  {
                    left: splitPx - 1.5,
                    height: layout.height
                  }
                ]}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.dividerHandle,
                  {
                    left: splitPx - 24,
                    top: layout.height / 2 - 24
                  }
                ]}
              >
                <View style={styles.dividerHandleLine} />
                <View style={styles.dividerHandleArrows}>
                  <CaretLeft size={13} color={glassBlue} weight="bold" />
                  <CaretRight size={13} color={glassBlue} weight="bold" />
                </View>
              </View>
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  comparisonRoot: {
    flex: 1,
    height: '100%',
    width: '100%'
  },
  comparisonImageClip: {
    overflow: 'hidden'
  },
  beforeClip: {
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    top: 0
  },
  afterLoadingFill: {
    backgroundColor: '#EEF5FF',
    borderLeftColor: 'rgba(255,255,255,0.7)',
    borderLeftWidth: 1
  },
  loadingOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 5,
    transform: [{ translateY: -52 }]
  },
  loadingCard: {
    backgroundColor: 'rgba(255,255,255,0.68)',
    borderColor: glassBorder,
    borderRadius: radius.lg,
    borderWidth: 1,
    maxWidth: 300,
    overflow: 'hidden',
    ...shadows.soft
  },
  loadingCardContent: {
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 24
  },
  afterLoadingCaption: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 12,
    textAlign: 'center'
  },
  afterLoadingCode: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center'
  },
  badgePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    position: 'absolute',
    top: 12,
    zIndex: 4
  },
  badgeBefore: {
    backgroundColor: 'rgba(255,255,255,0.78)',
    borderColor: glassBorder,
    left: 12
  },
  badgeAfterPill: {
    backgroundColor: colors.primary,
    borderColor: 'rgba(47, 107, 255, 0.35)',
    right: 12
  },
  badgeBeforeText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase'
  },
  badgeAfterText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase'
  },
  dividerLine: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    position: 'absolute',
    top: 0,
    width: 3,
    zIndex: 3
  },
  dividerHandle: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderColor: glassBorder,
    borderRadius: 24,
    borderWidth: 1,
    height: 46,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'absolute',
    width: 46,
    zIndex: 4
  },
  dividerHandleLine: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    bottom: 0,
    left: 21.5,
    position: 'absolute',
    top: 0,
    width: 3
  },
  dividerHandleArrows: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4
  },
  dividerHandleArrow: {
    color: glassBlue,
    fontSize: 12,
    fontWeight: '900'
  }
});
