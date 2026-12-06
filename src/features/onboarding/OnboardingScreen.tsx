import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { prepareAdsTrackingForOnboarding } from '../../services/ads/mobileAds';
import { TrackingManager } from '../../services/tracking/TrackingManager';

const HERO_PAGE_1 = require('../../../assets/onboarding/page1.jpg');
const HERO_PAGE_2 = require('../../../assets/onboarding/page2.png');
const HERO_PAGE_3 = require('../../../assets/onboarding/page3.png');

interface Props {
  onDone: () => void;
}

interface OnboardingPage {
  step: string;
  title: string;
  subtitle: string;
  hero: ReturnType<typeof require>;
}

const ONBOARDING_PAGES: OnboardingPage[] = [
  {
    step: '01 / 03',
    title: 'Live camera coaching while you shoot',
    subtitle:
      'Real-time horizon, framing, and angle cues right inside your optical viewfinder.',
    hero: HERO_PAGE_1
  },
  {
    step: '02 / 03',
    title: 'Match 120+ solo & couple silhouettes',
    subtitle:
      'Overlay clean pose guides onto your live camera so nobody ever feels awkward.',
    hero: HERO_PAGE_2
  },
  {
    step: '03 / 03',
    title: `${PHOTO_RECIPES.length} optical film stocks, identity locked`,
    subtitle:
      'Apply authentic Classic Neg & Kodachrome tones without altering faces or poses.',
    hero: HERO_PAGE_3
  }
];

export function OnboardingScreen({ onDone }: Props) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens } = useV3Theme();

  const scrollRef = useRef<ScrollView>(null);
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    void prepareAdsTrackingForOnboarding();
    void TrackingManager.onboarding.started();
    void TrackingManager.onboarding.pageViewed(0, ONBOARDING_PAGES.length);
  }, []);

  useEffect(() => {
    void TrackingManager.onboarding.pageViewed(pageIndex, ONBOARDING_PAGES.length);
  }, [pageIndex]);

  const isIpad = Platform.OS === 'ios' && windowWidth >= 768;
  const horizontalPadding = isIpad ? 140 : 16;
  const stageWidth = Math.max(240, windowWidth - horizontalPadding * 2 - 28);
  const stageHeight = Math.min(Math.max(windowHeight * 0.46, 300), 460);

  const goToPage = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(ONBOARDING_PAGES.length - 1, index));
      scrollRef.current?.scrollTo({ x: clamped * stageWidth, animated: true });
      setPageIndex(clamped);
    },
    [stageWidth]
  );

  const onScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x;
      const next = Math.round(x / stageWidth);
      setPageIndex(Math.max(0, Math.min(ONBOARDING_PAGES.length - 1, next)));
    },
    [stageWidth]
  );

  const handleContinue = useCallback(() => {
    if (pageIndex >= ONBOARDING_PAGES.length - 1) {
      onDone();
      return;
    }
    goToPage(pageIndex + 1);
  }, [goToPage, onDone, pageIndex]);

  const activePage = ONBOARDING_PAGES[pageIndex] ?? ONBOARDING_PAGES[0];

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: tokens.bg,
          paddingBottom: Math.max(insets.bottom, 20),
          paddingHorizontal: horizontalPadding,
          paddingTop: topInset + 8
        }
      ]}
    >
      {/* Top Row: Step Pill + Skip */}
      <View style={styles.topRow}>
        <View
          style={[
            styles.stepPill,
            {
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accentBorder
            }
          ]}
        >
          <Text style={[styles.stepPillText, { color: tokens.accentText }]}>
            {activePage.step}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onDone}
          style={({ pressed }) => [
            styles.skipPill,
            {
              backgroundColor: tokens.chipBg,
              borderColor: tokens.chipBorder
            },
            pressed && styles.pressed
          ]}
        >
          <Text style={[styles.skipText, { color: tokens.text }]}>Skip</Text>
        </Pressable>
      </View>

      {/* Double-Bezel Hero Pager */}
      <DoubleBezel coreStyle={styles.bezelCore}>
        <View style={[styles.stageClip, { height: stageHeight }]}>
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScrollEnd}
          >
            {ONBOARDING_PAGES.map(page => (
              <View
                key={page.step}
                style={{ width: stageWidth, height: stageHeight }}
              >
                <Image
                  source={page.hero}
                  style={styles.heroImage}
                  resizeMode="cover"
                />
                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.68)']}
                  locations={[0.45, 1]}
                  pointerEvents="none"
                  style={StyleSheet.absoluteFill}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      </DoubleBezel>

      {/* Copy & Thumb-Zone Footer */}
      <View style={styles.bottomBlock}>
        <View style={styles.copyBlock}>
          <Text style={[styles.title, { color: tokens.text }]}>
            {activePage.title}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.muted }]}>
            {activePage.subtitle}
          </Text>
        </View>

        <View style={styles.footerRow}>
          <View style={styles.dotsRow}>
            {ONBOARDING_PAGES.map((_, idx) => {
              const active = idx === pageIndex;
              return (
                <Pressable
                  key={idx}
                  accessibilityLabel={`Slide ${idx + 1}`}
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => goToPage(idx)}
                  style={[
                    styles.dot,
                    active
                      ? {
                          backgroundColor: tokens.accent,
                          width: 24
                        }
                      : {
                          backgroundColor: tokens.chipBorder,
                          width: 8
                        }
                  ]}
                />
              );
            })}
          </View>

          <IslandButton
            title={pageIndex < ONBOARDING_PAGES.length - 1 ? 'Continue' : 'Enter Studio'}
            onPress={handleContinue}
            style={styles.ctaButton}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'space-between'
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  stepPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5
  },
  stepPillText: {
    fontFamily: monoFont,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  skipPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 5
  },
  skipText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  bezelCore: {
    padding: 8
  },
  stageClip: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 17,
    overflow: 'hidden'
  },
  heroImage: {
    height: '100%',
    width: '100%'
  },
  bottomBlock: {
    gap: 18
  },
  copyBlock: {
    gap: 8
  },
  title: {
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 27
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19.5
  },
  footerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    justifyContent: 'space-between'
  },
  dotsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  dot: {
    borderRadius: 999,
    height: 8
  },
  ctaButton: {
    minWidth: 168
  },
  pressed: {
    opacity: 0.72
  }
});
