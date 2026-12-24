import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  ImageSourcePropType,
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

import { IslandButton } from '../../components/v3/IslandButton';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { useReduceMotion } from '../../utils/useReduceMotion';
import { triggerControlHaptic } from '../camera/cameraHaptics';

const AUTO_CYCLE_MS = 4800;

interface CoachHeroScenario {
  id: 'hoian' | 'cafe' | 'street' | 'couple';
  short: string;
  badge: string;
  beforeNote: string;
  afterNote: string;
  contentPositionTop: string;
  before: ImageSourcePropType;
  after: ImageSourcePropType;
}

const COACH_HERO_SCENARIOS: CoachHeroScenario[] = [
  {
    id: 'hoian',
    short: 'Hoi An',
    badge: 'POSE + 3/4 ANGLE',
    beforeNote: 'Stiff straight posture · flat angle',
    afterNote: 'Same spot — 3/4 shoulder turn & natural framing',
    contentPositionTop: '22%',
    before: require('../../../assets/onboarding/coach-test.jpg'),
    after: require('../../../assets/onboarding/coach-result.jpg')
  },
  {
    id: 'cafe',
    short: 'Cafe',
    badge: 'WINDOW LIGHT',
    beforeNote: 'Dead-center stiff sit · empty table',
    afterNote: 'Closer rule-of-thirds & warm window pose',
    contentPositionTop: '25%',
    before: require('../../../assets/home/coach-cafe-before.webp'),
    after: require('../../../assets/home/coach-cafe-after.webp')
  },
  {
    id: 'street',
    short: 'Street',
    badge: 'CANDID STRIDE',
    beforeNote: 'Flat tourist stance · arms down',
    afterNote: 'Natural candid stride · lower camera angle',
    contentPositionTop: '28%',
    before: require('../../../assets/home/coach-street-before.webp'),
    after: require('../../../assets/home/coach-street-after.webp')
  },
  {
    id: 'couple',
    short: 'Couple',
    badge: 'INTERACTION',
    beforeNote: 'Stiff front stare · arms at sides',
    afterNote: 'Candid laughter & natural interaction',
    contentPositionTop: '14%',
    before: require('../../../assets/home/coach-couple-before.webp'),
    after: require('../../../assets/home/coach-couple-after.webp')
  }
];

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
  const { t } = useI18n();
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
      setSceneIdx(prev => (prev + 1) % COACH_HERO_SCENARIOS.length);
      setShowAfter(true);
    }, AUTO_CYCLE_MS);
    return () => clearInterval(timer);
  }, [isAppActive, isFocused, isHolding, reduceMotion, userInteracted]);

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

  const scenario = COACH_HERO_SCENARIOS[sceneIdx] ?? COACH_HERO_SCENARIOS[0];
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
            key={`before-${scenario.id}`}
            recyclingKey={`before-${scenario.id}`}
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
              key={`after-${scenario.id}`}
              recyclingKey={`after-${scenario.id}`}
              source={scenario.after}
              contentFit="cover"
              contentPosition={{ top: scenario.contentPositionTop }}
              style={StyleSheet.absoluteFill}
              transition={transitionMs}
            />
          </Animated.View>

          <LinearGradient
            pointerEvents="none"
            colors={[
              'rgba(6,8,10,0.48)',
              'rgba(6,8,10,0)',
              'rgba(6,8,10,0)',
              'rgba(9,10,9,0.92)'
            ]}
            locations={[0, 0.32, 0.5, 1]}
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
            {COACH_HERO_SCENARIOS.map((item, idx) => {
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
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }]
  }
});
