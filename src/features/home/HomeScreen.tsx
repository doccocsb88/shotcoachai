import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  ImageBackground,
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
import Svg, { Line } from 'react-native-svg';
import { Crown, Sparkle } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { FloatingBottomDock, type V3DockTab } from '../../components/v3/FloatingBottomDock';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont } from '../../constants/theme';
import { CameraIntent } from '../../core/navigation/navigationTypes';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { getPhotoAiTool, PhotoAiToolId } from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
import { Pose } from '../../models/pose';
import { AdsManager } from '../../services/ads/AdsManager';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { RecipeCard } from '../photo-recipes/components/RecipeCard';
import { getFeaturedPoses, queryPoses } from '../pose-collection/poseLibrary';
import { HomeCoachHeroCard } from './HomeCoachHeroCard';

type HomePoseFilterId = 'all' | 'couple' | 'solo' | 'beach' | 'street';

const POSE_FILTER_PILLS: Array<{ id: HomePoseFilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'couple', label: 'Couple' },
  { id: 'solo', label: 'Solo' },
  { id: 'beach', label: 'Beach' },
  { id: 'street', label: 'Street' }
];

const RAIL_TOOL_IDS: PhotoAiToolId[] = [
  'light_color',
  'upscale',
  'background_boost',
  'replace_background',
  'expand_frame',
  'smooth_skin',
  'restore_color'
];

function formatPoseMeta(pose: Pose): string {
  const framing = pose.framing.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const angle = pose.cameraAngle.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return `${framing} · ${angle}`;
}

interface Props {
  onOpenCamera: (intent: CameraIntent) => void;
  onImportPhoto: (initialToolId?: PhotoAiToolId) => Promise<void>;
  onOpenMenu: () => void;
  onOpenHistory: () => void;
  onOpenPaywall: () => void;
  onOpenRecipeList: () => void;
  onOpenRecipeDetail: (recipe: PhotoRecipe) => void;
  onOpenPoseCollection: () => void;
  onOpenPose: (pose: Pose) => void;
  onSelectDockTab: (tab: V3DockTab) => void;
}

export function HomeScreen({
  onOpenCamera,
  onImportPhoto,
  onOpenMenu,
  onOpenPaywall,
  onOpenRecipeList,
  onOpenRecipeDetail,
  onOpenPoseCollection,
  onOpenPose,
  onSelectDockTab
}: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const navBarTopInset = useNavBarTopInset();
  const { tokens, cardShadow } = useV3Theme();

  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const [homePoseFilter, setHomePoseFilter] = useState<HomePoseFilterId>('all');

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const handleNavigation = async (action: () => void) => {
    await AdsManager.showInterstitialIfAppropriate('home_nav');
    action();
  };

  const isLargeScreen = Platform.OS === 'ios' ? width >= 768 : width >= 600;
  const featuredRecipes = useMemo(
    () => PHOTO_RECIPES.slice(0, isLargeScreen ? 6 : 5),
    [isLargeScreen]
  );
  const baseFeaturedPoses = useMemo(() => getFeaturedPoses(8), []);

  const filteredHomePoses = useMemo(() => {
    const allPoses = queryPoses({});
    let filtered = allPoses;
    if (homePoseFilter === 'couple') {
      filtered = allPoses.filter(p => p.subjectCount === 2);
    } else if (homePoseFilter === 'solo') {
      filtered = allPoses.filter(p => p.subjectCount === 1);
    } else if (homePoseFilter === 'beach') {
      filtered = allPoses.filter(p => p.primaryLocation === 'beach');
    } else if (homePoseFilter === 'street') {
      filtered = allPoses.filter(p => p.primaryLocation === 'street');
    }
    const sourceList = filtered.length >= 4 ? filtered : baseFeaturedPoses;
    return sourceList.slice(0, isLargeScreen ? 6 : 4);
  }, [baseFeaturedPoses, homePoseFilter, isLargeScreen]);

  const leftColumnPoses = useMemo(
    () => filteredHomePoses.filter((_, idx) => idx % 2 === 0),
    [filteredHomePoses]
  );
  const rightColumnPoses = useMemo(
    () => filteredHomePoses.filter((_, idx) => idx % 2 === 1),
    [filteredHomePoses]
  );

  const remainingFree = Math.max(0, accessState.freeCaptureLimit - accessState.freeCaptureCount);
  const dockBottomOffset = Math.max(insets.bottom, 12);

  const openDarkroomTool = (toolId: PhotoAiToolId) => {
    void TrackingManager.home.click('darkroom_tool', { item_id: toolId });
    void onImportPhoto(toolId);
  };

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        {/* Top Studio Bar */}
        <View style={[styles.topBar, { paddingTop: navBarTopInset + 4 }]}>
          <View style={styles.topLeft}>
            <Pressable
              accessibilityLabel="Open Studio Settings"
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.home.click('menu');
                onOpenMenu();
              }}
              style={({ pressed }) => [
                styles.menuButton,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow,
                pressed && styles.pressed
              ]}
            >
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Line
                  x1="4"
                  y1="8"
                  x2="20"
                  y2="8"
                  stroke={tokens.text}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <Line
                  x1="4"
                  y1="16"
                  x2="14.5"
                  y2="16"
                  stroke={tokens.text}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            </Pressable>

            <View>
              <View style={styles.brandRow}>
                <Text style={[styles.brandTitle, { color: tokens.text }]}>ShotCoach</Text>
                <View style={[styles.brandDot, { backgroundColor: tokens.accent }]} />
              </View>
              <Text style={[styles.brandSubtitle, { color: tokens.muted }]}>
                OPTICAL AI · v3.0
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void TrackingManager.home.click('pro_pill');
              onOpenPaywall();
            }}
            style={({ pressed }) => [
              styles.proPill,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              },
              pressed && styles.pressed
            ]}
          >
            <Crown size={13} color={tokens.accentText} weight="fill" />
            <Text style={[styles.proPillText, { color: tokens.accentText }]}>
              {accessState.isPremium ? 'PRO OPTICS' : `${remainingFree} FREE`}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: dockBottomOffset + 102 }
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Option A Auto-Reveal AI Coach Hero */}
          <HomeCoachHeroCard
            onStartCoach={() => {
              void TrackingManager.home.click('coach_hero');
              void handleNavigation(() => onOpenCamera({ type: 'coach' }));
            }}
            onImportCoach={() => {
              void TrackingManager.home.click('coach_import');
              void onImportPhoto('ai_coach');
            }}
          />

          {/* Bento AI Darkroom */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.text }]}>AI Darkroom</Text>
              <Pressable
                hitSlop={8}
                onPress={() => openDarkroomTool('enhance_photo')}
              >
                <Text style={[styles.sectionLinkMono, { color: tokens.accentText }]}>
                  Open Editor →
                </Text>
              </Pressable>
            </View>

            <View style={styles.bentoRow}>
              {/* 7-col Enhance Pro Card */}
              <Pressable
                accessibilityRole="button"
                onPress={() => openDarkroomTool('enhance_photo')}
                style={({ pressed }) => [
                  styles.bentoMainCard,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  },
                  cardShadow,
                  pressed && styles.pressedCard
                ]}
              >
                <View style={styles.bentoMainTop}>
                  <View
                    style={[
                      styles.bentoSparkleBox,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accentBorder
                      }
                    ]}
                  >
                    <Sparkle size={18} color={tokens.accentText} weight="fill" />
                  </View>

                  <View
                    style={[
                      styles.oneTapPill,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accentBorder
                      }
                    ]}
                  >
                    <Text style={[styles.oneTapPillText, { color: tokens.accentText }]}>
                      1-TAP
                    </Text>
                  </View>
                </View>

                <View>
                  <Text style={[styles.bentoMainTitle, { color: tokens.text }]}>
                    Enhance Pro
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={[styles.bentoMainSub, { color: tokens.muted }]}
                  >
                    Natural clarity &amp; exposure recovery.
                  </Text>
                </View>
              </Pressable>

              {/* 5-col Compose + Clean Up Stack */}
              <View style={styles.bentoSideCol}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => openDarkroomTool('better_composition')}
                  style={({ pressed }) => [
                    styles.bentoSmallCard,
                    {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                    cardShadow,
                    pressed && styles.pressedCard
                  ]}
                >
                  <Text style={[styles.bentoSmallKicker, { color: tokens.accentText }]}>
                    Reframe ↗
                  </Text>
                  <Text style={[styles.bentoSmallTitle, { color: tokens.text }]}>
                    Compose
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => openDarkroomTool('remove_object')}
                  style={({ pressed }) => [
                    styles.bentoSmallCard,
                    {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                    cardShadow,
                    pressed && styles.pressedCard
                  ]}
                >
                  <Text style={[styles.bentoSmallKicker, { color: tokens.muted }]}>
                    Erase ↗
                  </Text>
                  <Text style={[styles.bentoSmallTitle, { color: tokens.text }]}>
                    Clean Up
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* 7-Tool Horizontal Chip Rail */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.toolRail}
            >
              {RAIL_TOOL_IDS.map(id => {
                const tool = getPhotoAiTool(id);
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    onPress={() => openDarkroomTool(id)}
                    style={({ pressed }) => [
                      styles.toolRailChip,
                      {
                        backgroundColor: tokens.chipBg,
                        borderColor: tokens.chipBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={[styles.toolRailChipText, { color: tokens.text }]}>
                      {tool.shortTitle}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* 35mm Film Simulations Strip */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.text }]}>
                Film Simulations
              </Text>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  void TrackingManager.home.click('recipe_see_all');
                  void handleNavigation(onOpenRecipeList);
                }}
              >
                <Text style={[styles.sectionLink, { color: tokens.accentText }]}>
                  All {PHOTO_RECIPES.length} →
                </Text>
              </Pressable>
            </View>

            <FlatList
              horizontal
              data={featuredRecipes}
              keyExtractor={item => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filmStripList}
              renderItem={({ item }) => (
                <RecipeCard
                  recipe={item}
                  isLocked={!UserManager.canUseRecipe(item.id)}
                  onPress={() => {
                    void TrackingManager.home.click('recipe_card', { item_id: item.id });
                    onOpenRecipeDetail(item);
                  }}
                  style={styles.filmStripCard}
                />
              )}
            />
          </View>

          {/* Live Pose Guides (Filter Pills + 2-Column Grid) */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.text }]}>
                Live Pose Guides
              </Text>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  void TrackingManager.home.click('pose_see_all');
                  void handleNavigation(onOpenPoseCollection);
                }}
              >
                <Text style={[styles.sectionLink, { color: tokens.accentText }]}>
                  Collections →
                </Text>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.poseFilterRow}
            >
              {POSE_FILTER_PILLS.map(pill => {
                const active = homePoseFilter === pill.id;
                return (
                  <Pressable
                    key={pill.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setHomePoseFilter(pill.id);
                      void TrackingManager.home.click('pose_filter', { filter: pill.id });
                    }}
                    style={({ pressed }) => [
                      styles.poseFilterPill,
                      active
                        ? {
                            backgroundColor: tokens.accent,
                            borderColor: tokens.accent
                          }
                        : {
                            backgroundColor: tokens.chipBg,
                            borderColor: tokens.chipBorder
                          },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text
                      style={[
                        styles.poseFilterPillText,
                        {
                          color: active ? tokens.onAccent : tokens.muted,
                          fontWeight: active ? '800' : '600'
                        }
                      ]}
                    >
                      {pill.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.staggeredGrid}>
              <View style={styles.staggerColumn}>
                {leftColumnPoses.map(pose => (
                  <HomePoseGuideCard
                    key={pose.id}
                    pose={pose}
                    borderColor={tokens.cardBorder}
                    onPress={() => {
                      void TrackingManager.home.click('pose_card', { item_id: pose.id });
                      onOpenPose(pose);
                    }}
                  />
                ))}
              </View>

              <View style={styles.staggerColumn}>
                {rightColumnPoses.map(pose => (
                  <HomePoseGuideCard
                    key={pose.id}
                    pose={pose}
                    borderColor={tokens.cardBorder}
                    onPress={() => {
                      void TrackingManager.home.click('pose_card', { item_id: pose.id });
                      onOpenPose(pose);
                    }}
                  />
                ))}
              </View>
            </View>
          </View>
        </ScrollView>

        <FloatingBottomDock
          activeTab="home"
          onSelectTab={tab => {
            void TrackingManager.home.click('dock_tab', { tab });
            void handleNavigation(() => onSelectDockTab(tab));
          }}
          onPressShutter={() => {
            void TrackingManager.home.click('dock_shutter');
            void handleNavigation(() => onOpenCamera({ type: 'coach' }));
          }}
        />
      </View>
    </Screen>
  );
}

function HomePoseGuideCard({
  pose,
  borderColor,
  onPress
}: {
  pose: Pose;
  borderColor: string;
  onPress: () => void;
}) {
  const kindBadge = pose.subjectCount === 2 ? 'Couple' : 'Solo';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.poseGuideCard,
        { borderColor },
        pressed && styles.pressedCard
      ]}
    >
      <ImageBackground
        source={pose.browsingImage.source}
        style={styles.poseGuideMedia}
        resizeMode="cover"
      >
        {pose.overlayImage ? (
          <Image
            source={pose.overlayImage.source}
            resizeMode="cover"
            style={styles.poseGuideOutline}
          />
        ) : null}

        <LinearGradient
          colors={['rgba(0,0,0,0.22)', 'transparent', 'rgba(0,0,0,0.88)']}
          locations={[0, 0.42, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.poseKindPill}>
          <Text style={styles.poseKindPillText}>{kindBadge}</Text>
        </View>

        <View style={styles.poseBottomMeta}>
          <Text numberOfLines={1} style={styles.poseGuideTitle}>
            {pose.title}
          </Text>
          <Text numberOfLines={1} style={styles.poseGuideSub}>
            {formatPoseMeta(pose)}
          </Text>
        </View>
      </ImageBackground>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 10,
    paddingHorizontal: 16,
    zIndex: 20
  },
  topLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10
  },
  menuButton: {
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  brandRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.45
  },
  brandDot: {
    borderRadius: 3,
    height: 6,
    width: 6
  },
  brandSubtitle: {
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    marginTop: 1
  },
  proPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  proPillText: {
    fontFamily: monoFont,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  scroll: {
    flex: 1
  },
  scrollContent: {
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  sectionBlock: {
    gap: 10
  },
  sectionHeader: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  sectionTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    letterSpacing: -0.4
  },
  sectionLink: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  sectionLinkMono: {
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '700'
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 10
  },
  bentoMainCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    flex: 7,
    justifyContent: 'space-between',
    minHeight: 138,
    padding: 14
  },
  bentoMainTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  bentoSparkleBox: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36
  },
  oneTapPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  oneTapPillText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
  },
  bentoMainTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  bentoMainSub: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 3
  },
  bentoSideCol: {
    flex: 5,
    gap: 10
  },
  bentoSmallCard: {
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'space-between',
    padding: 12
  },
  bentoSmallKicker: {
    fontSize: 11.5,
    fontWeight: '700'
  },
  bentoSmallTitle: {
    fontSize: 13.5,
    fontWeight: '800'
  },
  toolRail: {
    gap: 8,
    paddingTop: 2
  },
  toolRailChip: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  toolRailChipText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  filmStripList: {
    gap: 10,
    paddingBottom: 4
  },
  filmStripCard: {
    width: 160
  },
  poseFilterRow: {
    gap: 6
  },
  poseFilterPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: 13,
    paddingVertical: 5
  },
  poseFilterPillText: {
    fontSize: 12
  },
  staggeredGrid: {
    flexDirection: 'row',
    gap: 10
  },
  staggerColumn: {
    flex: 1,
    gap: 10
  },
  poseGuideCard: {
    backgroundColor: '#0F172A',
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    height: 186,
    overflow: 'hidden'
  },
  poseGuideMedia: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 10
  },
  poseGuideOutline: {
    ...StyleSheet.absoluteFillObject,
    height: '100%',
    opacity: 0.9,
    width: '100%'
  },
  poseKindPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.62)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  poseKindPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700'
  },
  poseBottomMeta: {
    gap: 2
  },
  poseGuideTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800'
  },
  poseGuideSub: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: monoFont,
    fontSize: 10.5
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.97 }]
  },
  pressedCard: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }]
  }
});
