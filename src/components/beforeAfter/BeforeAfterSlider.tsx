import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View
} from 'react-native';

import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import {
  OpticalApertureLoadingHud,
  type OpticalApertureStepSpec
} from '../../features/camera/OpticalApertureLoadingHud';

const SPLIT_MIN = 0.05;
const SPLIT_MAX = 0.95;

export interface BeforeAfterSliderProps {
  beforeUri: string;
  afterUri: string | null;
  isLoadingAfter: boolean;
  preserveSplitOnAfterChange?: boolean;
}

export function BeforeAfterSlider({
  beforeUri,
  afterUri,
  isLoadingAfter,
  preserveSplitOnAfterChange = false
}: BeforeAfterSliderProps) {
  const { t } = useI18n();
  const { tokens } = useV3Theme();
  const loadingSteps = useMemo<readonly OpticalApertureStepSpec[]>(
    () => [
      { id: 1, label: t('slider.stepIdentity'), activeTag: 'LOCK' },
      { id: 2, label: t('slider.stepTone'), activeTag: 'GRADE' },
      { id: 3, label: t('slider.stepComposite'), activeTag: 'RENDER' }
    ],
    [t]
  );
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [splitRatio, setSplitRatio] = useState(0.54);

  useEffect(() => {
    if (!preserveSplitOnAfterChange && afterUri && !isLoadingAfter) {
      setSplitRatio(0.54);
    }
  }, [afterUri, isLoadingAfter, preserveSplitOnAfterChange]);

  const clampSplit = useCallback((ratio: number) => {
    return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, ratio));
  }, []);

  const splitPercent = Math.round(splitRatio * 100);
  const handleAccessibilityAction = useCallback(
    (event: { nativeEvent: { actionName: string } }) => {
      const delta = event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1;
      setSplitRatio(prev => clampSplit(prev + delta));
    },
    [clampSplit]
  );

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
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('slider.a11yLabel')}
      accessibilityValue={{
        min: 5,
        max: 95,
        now: splitPercent,
        text: t('slider.a11yValue', { percent: splitPercent })
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={handleAccessibilityAction}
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
            <Text style={styles.badgeBeforeText}>{t('common.before')}</Text>
          </View>
          <View
            style={[
              styles.badgePill,
              styles.badgeAfter,
              { backgroundColor: tokens.accent }
            ]}
            pointerEvents="none"
          >
            <Text style={[styles.badgeAfterText, { color: tokens.onAccent }]}>
              {t('common.after')}
            </Text>
          </View>

          <OpticalApertureLoadingHud
            visible={isLoadingAfter}
            isAnalyzing={false}
            isGeneratingImage={isLoadingAfter}
            autoAdvanceAllSteps
            stepThresholdsMs={[1000, 2400]}
            accentColor={tokens.accent}
            accentSoft={tokens.accentSoft}
            accentBorder={tokens.accentBorder}
            successColor={tokens.success}
            steps={loadingSteps}
            analyzingHeadline={t('slider.preparing')}
            generatingHeadline={t('slider.rendering')}
            readyHeadline={t('slider.ready')}
            footerLabel={t('slider.footer')}
          />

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
