import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { ImageSquare } from 'phosphor-react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { IslandButton } from '../../components/v3/IslandButton';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n, type SupportedLocale, type TranslateFn } from '../../i18n';
import { useReduceMotion } from '../../utils/useReduceMotion';
import { triggerControlHaptic } from '../camera/cameraHaptics';
import { getLocalizedCoachHeroScenarios } from './homeLocalizedContent';

const AUTO_CYCLE_MS = 4800;

export interface HomeCoachHeroCardProps {
  onStartCoach: () => void;
  onImportCoach: () => void;
}

/**
 * Version 4 Frameless Viewfinder Hero:
 * Full-bleed edge-to-edge photo with corner reticle marks,
 * 60fps GPU opacity crossfade (`useNativeDriver: true`),
 * interactive After/Before pill + press-and-hold compare, and 4 scene pills.
 */
export function HomeCoachHeroCard({
  onStartCoach,
  onImportCoach
}: HomeCoachHeroCardProps) {
  const { t, locale } = useI18n();
  const scenarios = useMemo(() => getLocalizedCoachHeroScenarios(locale), [locale]);
  const { width: windowWidth } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { tokens, prefHaptic } = useV3Theme();
  const reduceMotion = useReduceMotion() ?? false;

  const isLargeScreen = Platform.OS === 'ios' ? windowWidth >= 768 : windowWidth >= 600;
  const stageHeight = isLargeScreen ? 286 : 244;

  const [sceneIdx, setSceneIdx] = useState(0);
  const [showAfter, setShowAfter] = useState(true);
  const [userInteracted, setUserInteracted] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [isAppActive, setIsAppActive] = useState(
    () => AppState.currentState === 'active'
  );

  const afterOpacity = useRef(new Animated.Value(1)).current;
  const holdActiveRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevShowAfterBeforeHoldRef = useRef(true);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setIsAppActive(nextState === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    };
  }, []);

  useEffect(() => {
    Animated.timing(afterOpacity, {
      toValue: showAfter ? 1 : 0,
      duration: reduceMotion ? 0 : 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    }).start();
  }, [afterOpacity, reduceMotion, showAfter]);

  useEffect(() => {
    if (!isFocused || !isAppActive || userInteracted || isHolding || reduceMotion) {
      return;
    }
    const timer = setInterval(() => {
      setSceneIdx(prev => (prev + 1) % scenarios.length);
      setShowAfter(true);
    }, AUTO_CYCLE_MS);
    return () => clearInterval(timer);
  }, [isAppActive, isFocused, isHolding, reduceMotion, scenarios.length, userInteracted]);

  const handleToggleProof = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    setUserInteracted(true);
    setShowAfter(prev => !prev);
  }, [prefHaptic]);

  const handleSelectScene = useCallback(
    (index: number) => {
      triggerControlHaptic(prefHaptic);
      setUserInteracted(true);
      setSceneIdx(index);
      setShowAfter(true);
    },
    [prefHaptic]
  );

  const handlePressIn = useCallback(() => {
    holdActiveRef.current = false;
    setIsHolding(true);
    holdTimerRef.current = setTimeout(() => {
      holdActiveRef.current = true;
      prevShowAfterBeforeHoldRef.current = showAfter;
      setUserInteracted(true);
      setShowAfter(false);
    }, 180);
  }, [showAfter]);

  const handlePressOut = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsHolding(false);
    if (holdActiveRef.current) {
      setShowAfter(prevShowAfterBeforeHoldRef.current);
    }
  }, []);

  const handleStagePress = useCallback(() => {
    if (holdActiveRef.current) {
      holdActiveRef.current = false;
      return;
    }
    onStartCoach();
  }, [onStartCoach]);

  const scenario = scenarios[sceneIdx] ?? scenarios[0];
  const scenarioShort = t(`home.hero.${scenario.id}.short` as const);
  const scenarioBadge = t(`home.hero.${scenario.id}.badge` as const);
  const scenarioBefore = t(`home.hero.${scenario.id}.before` as const);
  const scenarioAfter = t(`home.hero.${scenario.id}.after` as const);
  const transitionMs = reduceMotion ? 0 : 180;

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.stage,
          {
            height: stageHeight,
            borderColor: tokens.cardBorder
          }
        ]}
      >
        <Pressable
          accessibilityLabel={t('home.hero.a11yLabel', { scene: scenarioShort })}
          accessibilityHint={t('home.hero.a11yHint')}
          accessibilityRole="button"
          onPress={handleStagePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={StyleSheet.absoluteFill}
        >
          {/* Base Before Image */}
          <ExpoImage
            key={`before-${locale}-${scenario.id}`}
            recyclingKey={`before-${locale}-${scenario.id}`}
            source={scenario.before}
            contentFit="cover"
            contentPosition={{ top: scenario.contentPositionTop }}
            style={StyleSheet.absoluteFill}
            transition={transitionMs}
          />

          {/* GPU-Composited After Layer */}
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { opacity: afterOpacity }]}
          >
            <ExpoImage
              key={`after-${locale}-${scenario.id}`}
              recyclingKey={`after-${locale}-${scenario.id}`}
              source={scenario.after}
              contentFit="cover"
              contentPosition={{ top: scenario.contentPositionTop }}
              style={StyleSheet.absoluteFill}
              transition={transitionMs}
            />
            {scenario.id === 'cafe' ? (
              <CafeCompositionOverlay accentColor={tokens.accent} locale={locale} t={t} />
            ) : null}
          </Animated.View>

          <LinearGradient
            pointerEvents="none"
            colors={[
              'rgba(6,8,10,0.44)',
              'rgba(6,8,10,0)',
              'rgba(6,8,10,0)',
              'rgba(9,10,9,0.84)'
            ]}
            locations={[0, 0.3, 0.58, 1]}
            style={StyleSheet.absoluteFill}
          />
        </Pressable>

        {/* Subtle Viewfinder Corner Reticle Brackets */}
        <View pointerEvents="none" style={[styles.reticle, styles.reticleTL]} />
        <View pointerEvents="none" style={[styles.reticle, styles.reticleTR]} />
        <View pointerEvents="none" style={[styles.reticle, styles.reticleBL]} />
        <View pointerEvents="none" style={[styles.reticle, styles.reticleBR]} />

        {/* Top Row: Context Badge + Interactive After/Before Pill */}
        <View pointerEvents="box-none" style={styles.topRow}>
          <View pointerEvents="none" style={styles.badgePill}>
            <Text numberOfLines={1} style={styles.badgeText}>
              {showAfter ? scenarioBadge : t('home.hero.originalBadge')}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              showAfter ? t('home.hero.showOriginalA11y') : t('home.hero.showCoachedA11y')
            }
            hitSlop={8}
            onPress={handleToggleProof}
            style={({ pressed }) => [
              styles.proofPill,
              {
                borderColor: showAfter ? tokens.accent : 'rgba(255,255,255,0.32)'
              },
              pressed && styles.pressed
            ]}
          >
            <View
              style={[
                styles.proofDot,
                { backgroundColor: showAfter ? tokens.accent : '#94A3B8' }
              ]}
            />
            <Text style={styles.proofText}>
              {showAfter ? t('home.hero.afterPill') : t('home.hero.beforePill')}
            </Text>
          </Pressable>
        </View>

        {/* Bottom Overlay: Caption + 4 Scene Selector Pills */}
        <View pointerEvents="box-none" style={styles.bottomOverlay}>
          <Text pointerEvents="none" numberOfLines={2} style={styles.caption}>
            {showAfter ? scenarioAfter : scenarioBefore}
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sceneRow}
          >
            {scenarios.map((item, idx) => {
              const active = idx === sceneIdx;
              const itemShort = t(`home.hero.${item.id}.short` as const);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={t('home.hero.previewSceneA11y', { scene: itemShort })}
                  onPress={() => handleSelectScene(idx)}
                  style={({ pressed }) => [
                    styles.scenePill,
                    active
                      ? {
                          backgroundColor: tokens.accent,
                          borderColor: tokens.accent
                        }
                      : styles.scenePillInactive,
                    pressed && styles.pressed
                  ]}
                >
                  <Text
                    style={[
                      styles.scenePillText,
                      { color: active ? tokens.onAccent : 'rgba(255,255,255,0.9)' }
                    ]}
                  >
                    {itemShort}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* Split CTA Row: Shoot with Coach + Import */}
      <View style={styles.ctaRow}>
        <View style={styles.primaryCol}>
          <IslandButton compact title={t('home.hero.shootCta')} onPress={onStartCoach} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onImportCoach}
          style={({ pressed }) => [
            styles.importButton,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder
            },
            pressed && styles.pressed
          ]}
        >
          <ImageSquare size={16} color={tokens.text} weight="bold" />
          <Text style={[styles.importButtonText, { color: tokens.text }]}>
            {t('common.import')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

interface ArrowSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  head: string;
}

interface CafeGuideLayout {
  subjectCircle: { cx: number; cy: number; r: number };
  subjectArrow: ArrowSpec;
  leadingLine: { x1: number; y1: number; x2: number; y2: number };
  leadingArrow: ArrowSpec;
  windowArrow: ArrowSpec;
  windowTag: { left: `${number}%`; top: `${number}%` };
  leadingTag: { left: `${number}%`; top: `${number}%` };
  subjectTag: { right: `${number}%`; top: `${number}%` };
}

const CAFE_GUIDE_LAYOUT: Record<SupportedLocale, CafeGuideLayout> = {
  en: {
    subjectCircle: { cx: 246, cy: 98, r: 38 },
    subjectArrow: {
      x1: 300,
      y1: 72,
      x2: 277,
      y2: 81,
      head: 'M282 82.8 L277 81 L279.6 76.4'
    },
    leadingLine: { x1: 125, y1: 170, x2: 166, y2: 144 },
    leadingArrow: {
      x1: 160,
      y1: 128,
      x2: 148,
      y2: 150,
      head: 'M153.2 147.8 L148 150 L147.4 144.4'
    },
    windowArrow: {
      x1: 72,
      y1: 72,
      x2: 92,
      y2: 62,
      head: 'M86.5 61.1 L92 62 L89.5 66.8'
    },
    windowTag: { left: '3.8%', top: '21.5%' },
    leadingTag: { left: '37%', top: '42.8%' },
    subjectTag: { right: '3.5%', top: '20.2%' }
  },
  ja: {
    subjectCircle: { cx: 242, cy: 81, r: 39 },
    subjectArrow: {
      x1: 294,
      y1: 81,
      x2: 281,
      y2: 81,
      head: 'M286 78.2 L281 81 L286 83.8'
    },
    leadingLine: { x1: 136, y1: 170, x2: 158, y2: 159 },
    leadingArrow: {
      x1: 136,
      y1: 147,
      x2: 142,
      y2: 164,
      head: 'M144.6 158.6 L142 164 L137.4 161.2'
    },
    windowArrow: {
      x1: 76,
      y1: 68,
      x2: 103,
      y2: 70,
      head: 'M98.2 66.6 L103 70 L97.8 72.8'
    },
    windowTag: { left: '3.5%', top: '22.5%' },
    leadingTag: { left: '26.5%', top: '49%' },
    subjectTag: { right: '3.2%', top: '28%' }
  },
  ko: {
    subjectCircle: { cx: 248, cy: 83, r: 39 },
    subjectArrow: {
      x1: 296,
      y1: 83,
      x2: 287,
      y2: 83,
      head: 'M291.8 80.2 L287 83 L291.8 85.8'
    },
    leadingLine: { x1: 136, y1: 170, x2: 164, y2: 156 },
    leadingArrow: {
      x1: 136,
      y1: 147,
      x2: 142,
      y2: 164,
      head: 'M144.6 158.6 L142 164 L137.4 161.2'
    },
    windowArrow: {
      x1: 76,
      y1: 68,
      x2: 104,
      y2: 70,
      head: 'M99.2 66.6 L104 70 L98.8 72.8'
    },
    windowTag: { left: '3.5%', top: '22.5%' },
    leadingTag: { left: '25.5%', top: '49%' },
    subjectTag: { right: '3.2%', top: '28%' }
  }
};

function CafeCompositionOverlay({
  accentColor,
  locale,
  t
}: {
  accentColor: string;
  locale: SupportedLocale;
  t: TranslateFn;
}) {
  const layout = CAFE_GUIDE_LAYOUT[locale] ?? CAFE_GUIDE_LAYOUT.en;
  const isCjk = locale === 'ja' || locale === 'ko';
  const titleStyle = isCjk ? [styles.guideTagTitle, styles.guideTagTitleCjk] : styles.guideTagTitle;
  const subStyle = isCjk ? [styles.guideTagSub, styles.guideTagSubCjk] : styles.guideTagSub;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 358 244"
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        {/* Rule-of-Thirds Hairline Grid */}
        <Line x1="119.3" y1="0" x2="119.3" y2="244" stroke="rgba(255,255,255,0.28)" strokeWidth={0.8} />
        <Line x1="238.7" y1="0" x2="238.7" y2="244" stroke="rgba(255,255,255,0.28)" strokeWidth={0.8} />
        <Line x1="0" y1="81.3" x2="358" y2="81.3" stroke="rgba(255,255,255,0.28)" strokeWidth={0.8} />
        <Line x1="0" y1="162.7" x2="358" y2="162.7" stroke="rgba(255,255,255,0.28)" strokeWidth={0.8} />

        {/* Subject Focus Circle on Right-Third Power Point */}
        <Circle
          cx={layout.subjectCircle.cx}
          cy={layout.subjectCircle.cy}
          r={layout.subjectCircle.r}
          fill="none"
          stroke="rgba(255,255,255,0.9)"
          strokeWidth={1.3}
        />

        {/* Subject Callout Arrow */}
        <Line
          x1={layout.subjectArrow.x1}
          y1={layout.subjectArrow.y1}
          x2={layout.subjectArrow.x2}
          y2={layout.subjectArrow.y2}
          stroke="rgba(255,255,255,0.92)"
          strokeWidth={1.25}
        />
        <Path
          d={layout.subjectArrow.head}
          fill="none"
          stroke="rgba(255,255,255,0.92)"
          strokeWidth={1.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Diagonal Leading Line Highlight */}
        <Line
          x1={layout.leadingLine.x1}
          y1={layout.leadingLine.y1}
          x2={layout.leadingLine.x2}
          y2={layout.leadingLine.y2}
          stroke={accentColor}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <Line
          x1={layout.leadingArrow.x1}
          y1={layout.leadingArrow.y1}
          x2={layout.leadingArrow.x2}
          y2={layout.leadingArrow.y2}
          stroke={accentColor}
          strokeWidth={1.25}
        />
        <Path
          d={layout.leadingArrow.head}
          fill="none"
          stroke={accentColor}
          strokeWidth={1.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Window Side-Light Callout Arrow */}
        <Line
          x1={layout.windowArrow.x1}
          y1={layout.windowArrow.y1}
          x2={layout.windowArrow.x2}
          y2={layout.windowArrow.y2}
          stroke="rgba(255,255,255,0.88)"
          strokeWidth={1.25}
        />
        <Path
          d={layout.windowArrow.head}
          fill="none"
          stroke="rgba(255,255,255,0.88)"
          strokeWidth={1.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>

      {/* Crisp Native Vector Text Labels */}
      <View style={[styles.guideTag, layout.windowTag]}>
        <Text style={titleStyle}>{t('home.hero.cafe.guide.windowTitle')}</Text>
        <Text style={subStyle}>{t('home.hero.cafe.guide.windowSub')}</Text>
      </View>

      <View style={[styles.guideTag, layout.leadingTag]}>
        <Text style={titleStyle}>{t('home.hero.cafe.guide.leadingTitle')}</Text>
        <Text style={subStyle}>{t('home.hero.cafe.guide.leadingSub')}</Text>
      </View>

      <View style={[styles.guideTag, layout.subjectTag]}>
        <Text style={titleStyle}>{t('home.hero.cafe.guide.subjectTitle')}</Text>
        <Text style={[subStyle, { color: accentColor }]}>
          {t('home.hero.cafe.guide.subjectSub')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 10
  },
  stage: {
    backgroundColor: '#06080C',
    borderCurve: 'continuous',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    width: '100%'
  },
  reticle: {
    borderColor: 'rgba(255, 255, 255, 0.68)',
    height: 12,
    position: 'absolute',
    width: 12,
    zIndex: 4
  },
  reticleTL: {
    borderLeftWidth: 1.5,
    borderTopLeftRadius: 3,
    borderTopWidth: 1.5,
    left: 10,
    top: 10
  },
  reticleTR: {
    borderRightWidth: 1.5,
    borderTopRightRadius: 3,
    borderTopWidth: 1.5,
    right: 10,
    top: 10
  },
  reticleBL: {
    borderBottomLeftRadius: 3,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1.5,
    bottom: 10,
    left: 10
  },
  reticleBR: {
    borderBottomRightRadius: 3,
    borderBottomWidth: 1.5,
    borderRightWidth: 1.5,
    bottom: 10,
    right: 10
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 14,
    position: 'absolute',
    right: 14,
    top: 14,
    zIndex: 10
  },
  badgePill: {
    backgroundColor: 'rgba(9, 10, 9, 0.58)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.35
  },
  proofPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(9, 10, 9, 0.72)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  proofDot: {
    borderRadius: 4,
    height: 7,
    width: 7
  },
  proofText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800'
  },
  bottomOverlay: {
    bottom: 14,
    gap: 9,
    left: 14,
    position: 'absolute',
    right: 14,
    zIndex: 10
  },
  caption: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 19
  },
  sceneRow: {
    gap: 6
  },
  scenePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5
  },
  scenePillInactive: {
    backgroundColor: 'rgba(9, 10, 9, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.22)'
  },
  scenePillText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700'
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 8
  },
  primaryCol: {
    flex: 7
  },
  importButton: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flex: 4,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12
  },
  importButtonText: {
    fontSize: 13.5,
    fontWeight: '700'
  },
  guideTag: {
    backgroundColor: 'rgba(6, 8, 10, 0.62)',
    borderRadius: 5,
    paddingHorizontal: 5.5,
    paddingVertical: 2.5,
    position: 'absolute'
  },
  guideTagTitle: {
    color: 'rgba(255, 255, 255, 0.96)',
    fontFamily: monoFont,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.3,
    lineHeight: 10
  },
  guideTagTitleCjk: {
    fontFamily: undefined,
    fontSize: 9,
    letterSpacing: 0.1,
    lineHeight: 11
  },
  guideTagSub: {
    color: 'rgba(255, 255, 255, 0.80)',
    fontFamily: monoFont,
    fontSize: 7.5,
    fontWeight: '600',
    lineHeight: 9.5
  },
  guideTagSubCjk: {
    fontFamily: undefined,
    fontSize: 7.8,
    letterSpacing: 0.1,
    lineHeight: 10
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }]
  }
});
