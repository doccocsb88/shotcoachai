import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View
} from 'react-native';

import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';

const SPLIT_MIN = 0.05;
const SPLIT_MAX = 0.95;

export interface BeforeAfterSliderProps {
  beforeUri: string;
  afterUri: string | null;
  isLoadingAfter: boolean;
}

export function BeforeAfterSlider({
  beforeUri,
  afterUri,
  isLoadingAfter
}: BeforeAfterSliderProps) {
  const { tokens, cardShadow } = useV3Theme();
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [splitRatio, setSplitRatio] = useState(0.54);

  useEffect(() => {
    if (afterUri && !isLoadingAfter) {
      setSplitRatio(0.54);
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
          {/* AFTER Image (Full Enhanced/Graded) */}
          <View style={[StyleSheet.absoluteFill, styles.comparisonImageClip]}>
            {afterUri && !isLoadingAfter ? (
              <Image
                source={{ uri: afterUri }}
                style={{ width: layout.width, height: layout.height }}
                resizeMode="cover"
              />
            ) : (
              <View
                style={[
                  styles.afterLoadingFill,
                  {
                    backgroundColor: tokens.chipBg,
                    width: layout.width,
                    height: layout.height
                  }
                ]}
              />
            )}
          </View>

          {/* BEFORE Image (Clipped to left splitRatio) */}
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

          {/* BEFORE / AFTER Monospace Pills */}
          <View style={[styles.badgePill, styles.badgeBefore]} pointerEvents="none">
            <Text style={styles.badgeBeforeText}>BEFORE</Text>
          </View>
          <View
            style={[
              styles.badgePill,
              styles.badgeAfter,
              { backgroundColor: tokens.accent }
            ]}
            pointerEvents="none"
          >
            <Text style={[styles.badgeAfterText, { color: tokens.onAccent }]}>AFTER</Text>
          </View>

          {isLoadingAfter ? (
            <View
              pointerEvents="none"
              style={[
                styles.loadingOverlay,
                { width: layout.width, height: layout.height }
              ]}
            >
              <View
                style={[
                  styles.loadingCard,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  },
                  cardShadow
                ]}
              >
                <ActivityIndicator size="large" color={tokens.accent} />
                <Text style={[styles.afterLoadingCaption, { color: tokens.text }]}>
                  Rendering studio grade…
                </Text>
                <Text style={[styles.afterLoadingCode, { color: tokens.accentText }]}>
                  IDENTITY LOCKED · RAW PIPELINE
                </Text>
              </View>
            </View>
          ) : null}

          {/* Vertical Divider Line + Handle */}
          <View
            pointerEvents="none"
            style={[
              styles.dividerLine,
              {
                left: splitPx - 1,
                height: layout.height
              }
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.dividerHandle,
              {
                left: splitPx - 17,
                top: layout.height / 2 - 17
              }
            ]}
          >
            <Text style={styles.dividerHandleSymbol}>↔</Text>
          </View>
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
    borderLeftColor: 'rgba(255,255,255,0.4)',
    borderLeftWidth: 1
  },
  loadingOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    left: 0,
    padding: 20,
    position: 'absolute',
    top: 0,
    zIndex: 5
  },
  loadingCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    gap: 8,
    maxWidth: 280,
    paddingHorizontal: 22,
    paddingVertical: 20
  },
  afterLoadingCaption: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 4,
    textAlign: 'center'
  },
  afterLoadingCode: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center'
  },
  badgePill: {
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 4,
    position: 'absolute',
    top: 12,
    zIndex: 4
  },
  badgeBefore: {
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
    left: 12
  },
  badgeAfter: {
    right: 12
  },
  badgeBeforeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700'
  },
  badgeAfterText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800'
  },
  dividerLine: {
    backgroundColor: '#FFFFFF',
    position: 'absolute',
    top: 0,
    width: 2,
    zIndex: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 6
  },
  dividerHandle: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    height: 34,
    justifyContent: 'center',
    position: 'absolute',
    width: 34,
    zIndex: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6
  },
  dividerHandleSymbol: {
    color: '#0F172A',
    fontFamily: monoFont,
    fontSize: 13,
    fontWeight: '900'
  }
});
