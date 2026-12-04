import { useEffect, useState } from 'react';
import {
  FlatList,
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
import {
  Aperture,
  ArrowRight,
  Camera,
  ClockCounterClockwise,
  Crown,
  FilmStrip,
  House,
  List,
  UserFocus
} from 'phosphor-react-native';

import { CameraIntent } from '../../core/navigation/navigationTypes';
import { Screen } from '../../components/common/Screen';
import { CrownLockIcon } from '../../components/icons/CrownLockIcon';
import { getToolIconMeta, ToolImageIcon } from '../../components/icons/ToolImageIcon';
import { navBarBottomPadding, useNavBarTopInset } from '../../constants/layout';
import { colors, radius, shadows, spacing } from '../../constants/theme';
import { PHOTO_AI_TOOLS } from '../../models/photoAiTool';
import { Pose } from '../../models/pose';
import { AdsManager } from '../../services/ads/AdsManager';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { RecipeCard } from '../photo-recipes/components/RecipeCard';
import { PoseCard } from '../pose-collection/components/PoseCard';
import { getFeaturedPoses } from '../pose-collection/poseLibrary';

const heroCoachPhoto = require('../../../assets/onboarding/page1.jpg');

interface Props {
  onOpenCamera: (intent: CameraIntent) => void;
  onOpenMenu: () => void;
  onOpenHistory: () => void;
  onOpenPaywall: () => void;
  onOpenRecipeList: () => void;
  onOpenPoseCollection: () => void;
  onOpenPose: (pose: Pose) => void;
}

export function HomeScreen({
  onOpenCamera,
  onOpenMenu,
  onOpenHistory,
  onOpenPaywall,
  onOpenRecipeList,
  onOpenPoseCollection,
  onOpenPose
}: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const handleNavigation = async (action: () => void) => {
    await AdsManager.showInterstitialIfAppropriate();
    action();
  };

  const handleSelectRecipe = (recipeId: string) => {
    void TrackingManager.home.action('recipe_card', { recipe_id: recipeId });
    if (!UserManager.canUseRecipe(recipeId)) {
      onOpenPaywall();
      return;
    }
    void handleNavigation(() => onOpenCamera({ type: 'recipe', recipeId }));
  };

  const navBarTopInset = useNavBarTopInset();
  const isIpad = Platform.OS === 'ios' && width >= 768;
  const featuredRecipes = PHOTO_RECIPES.slice(0, isIpad ? 6 : 5);
  const featuredPoses = getFeaturedPoses(isIpad ? 6 : 4);
  const quickTools = PHOTO_AI_TOOLS.filter(t => t.id !== 'ai_coach');
  const remainingFree = Math.max(0, accessState.freeCaptureLimit - accessState.freeCaptureCount);
  const dockBottomOffset = Math.max(insets.bottom, 12);

  return (
    <Screen scroll={false}>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: navBarTopInset }]}>
          <View style={styles.headerLeft}>
            <Pressable
              accessibilityLabel="Open settings"
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.home.action('menu');
                onOpenMenu();
              }}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            >
              <List size={20} color={colors.text} weight="bold" />
            </Pressable>
            <Text style={styles.titleText}>ShotCoach</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onOpenPaywall}
            style={({ pressed }) => [styles.statusPill, pressed && styles.pressed]}
          >
            {accessState.isPremium ? (
              <Crown size={11} color={colors.accentDark} weight="fill" />
            ) : (
              <CrownLockIcon color={colors.accentDark} size={11} />
            )}
            <Text style={styles.statusPillText}>
              {accessState.isPremium ? 'PRO' : `${remainingFree} FREE`}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: dockBottomOffset + 104 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Photo-led AI Camera Coach Hero */}
          <View style={styles.heroContainer}>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.heroCard, pressed && styles.pressedCard]}
              onPress={() => {
                void TrackingManager.home.action('coach_hero');
                void handleNavigation(() => onOpenCamera({ type: 'coach' }));
              }}
            >
              <ImageBackground source={heroCoachPhoto} style={styles.heroMedia} imageStyle={styles.heroMediaInner}>
                <LinearGradient
                  colors={['rgba(11, 12, 16, 0.16)', 'rgba(11, 12, 16, 0.42)', 'rgba(11, 12, 16, 0.94)']}
                  locations={[0, 0.48, 1]}
                  style={styles.heroScrim}
                >
                  {/* Viewfinder corner reticles */}
                  <View style={[styles.vfCorner, styles.vfTopLeft]} pointerEvents="none" />
                  <View style={[styles.vfCorner, styles.vfTopRight]} pointerEvents="none" />
                  <View style={[styles.vfCorner, styles.vfBottomLeft]} pointerEvents="none" />
                  <View style={[styles.vfCorner, styles.vfBottomRight]} pointerEvents="none" />

                  <View style={styles.heroTopBadge}>
                    <Aperture size={12} color={colors.white} weight="bold" />
                    <Text style={styles.heroTopBadgeText}>AI CAMERA COACH</Text>
                  </View>

                  <View style={styles.heroBottom}>
                    <Text style={styles.heroTitle} numberOfLines={2}>
                      Frame every shot like a pro
                    </Text>
                    <View style={styles.heroBottomRow}>
                      <Text style={styles.heroSubtitle} numberOfLines={2}>
                        Real-time framing, angle &amp; pose cues while you shoot.
                      </Text>
                      <View style={styles.heroButton}>
                        <Text style={styles.heroButtonText}>Coach</Text>
                        <ArrowRight size={15} color={colors.white} weight="bold" />
                      </View>
                    </View>
                  </View>
                </LinearGradient>
              </ImageBackground>
            </Pressable>
          </View>

          {/* Quick Studio Tools */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Quick Studio</Text>
            <Text style={styles.sectionMeta}>10 AI tools</Text>
          </View>
          <Text style={styles.sectionSubtitle}>Enhance or retouch any photo in one tap.</Text>

          <View style={styles.toolGrid}>
            {quickTools.map(tool => {
              const { backgroundColor } = getToolIconMeta(tool.id);
              return (
                <Pressable
                  key={tool.id}
                  accessibilityRole="button"
                  onPress={() => {
                    void TrackingManager.home.action('quick_edit', { tool_id: tool.id });
                    void handleNavigation(() => onOpenCamera({ type: 'tool', toolId: tool.id }));
                  }}
                  style={({ pressed }) => [styles.toolCard, pressed && styles.pressed]}
                >
                  <View
                    style={[
                      styles.toolIconWrap,
                      { backgroundColor },
                      backgroundColor !== colors.surface && styles.toolIconWrapAccent
                    ]}
                  >
                    <ToolImageIcon id={tool.id} size={26} />
                  </View>
                  <Text style={styles.toolTitle} numberOfLines={1}>
                    {tool.shortTitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Pose Ideas */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Pose ideas</Text>
            <Pressable
              hitSlop={8}
              onPress={() => {
                void TrackingManager.home.action('pose_see_all');
                void handleNavigation(onOpenPoseCollection);
              }}
            >
              <Text style={styles.sectionLink}>See All</Text>
            </Pressable>
          </View>
          <Text style={styles.sectionSubtitle}>Match your shot to a live silhouette guide.</Text>

          <FlatList
            horizontal
            data={featuredPoses}
            keyExtractor={item => item.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recipesList}
            style={styles.poseList}
            renderItem={({ item }) => (
              <PoseCard
                pose={item}
                onPress={() => {
                  void TrackingManager.home.action('pose_card', { pose_id: item.id });
                  void onOpenPose(item);
                }}
                style={styles.poseCard}
              />
            )}
          />

          {/* Featured Recipes */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Photo Recipes</Text>
            <Pressable
              hitSlop={8}
              onPress={() => {
                void TrackingManager.home.action('recipe_see_all');
                void handleNavigation(onOpenRecipeList);
              }}
            >
              <Text style={styles.sectionLink}>See All</Text>
            </Pressable>
          </View>
          <Text style={styles.sectionSubtitle}>Try a curated look in one tap.</Text>

          <FlatList
            horizontal
            data={featuredRecipes}
            keyExtractor={item => item.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recipesList}
            renderItem={({ item }) => (
              <RecipeCard
                recipe={item}
                isLocked={!UserManager.canUseRecipe(item.id)}
                onPress={() => handleSelectRecipe(item.id)}
                style={styles.recipeCard}
              />
            )}
          />
        </ScrollView>

        {/* Floating Thumb-Zone Bottom Dock */}
        <LinearGradient
          colors={['rgba(246, 245, 241, 0)', 'rgba(246, 245, 241, 0.96)']}
          pointerEvents="none"
          style={[styles.dockFadeScrim, { height: dockBottomOffset + 96 }]}
        />
        <View style={[styles.bottomDockWrap, { bottom: dockBottomOffset }]} pointerEvents="box-none">
          <View style={styles.bottomDock}>
            <Pressable accessibilityRole="button" style={styles.dockItem}>
              <House size={20} color={colors.primary} weight="fill" />
              <Text style={[styles.dockLabel, styles.dockLabelActive]}>Studio</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.home.action('pose_see_all');
                void handleNavigation(onOpenPoseCollection);
              }}
              style={({ pressed }) => [styles.dockItem, pressed && styles.pressed]}
            >
              <UserFocus size={20} color={colors.textMuted} weight="duotone" />
              <Text style={styles.dockLabel}>Poses</Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Start AI Coach Camera"
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.home.action('coach_hero');
                void handleNavigation(() => onOpenCamera({ type: 'coach' }));
              }}
              style={({ pressed }) => [styles.dockShutter, pressed && styles.pressedCard]}
            >
              <Camera size={24} color={colors.white} weight="fill" />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.home.action('recipe_see_all');
                void handleNavigation(onOpenRecipeList);
              }}
              style={({ pressed }) => [styles.dockItem, pressed && styles.pressed]}
            >
              <FilmStrip size={20} color={colors.textMuted} weight="duotone" />
              <Text style={styles.dockLabel}>Recipes</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.home.action('history');
                void handleNavigation(onOpenHistory);
              }}
              style={({ pressed }) => [styles.dockItem, pressed && styles.pressed]}
            >
              <ClockCounterClockwise size={20} color={colors.textMuted} weight="duotone" />
              <Text style={styles.dockLabel}>Saved</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.background,
    flex: 1
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: navBarBottomPadding,
    paddingHorizontal: spacing.lg
  },
  iconButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
    ...shadows.soft
  },
  headerLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12
  },
  titleText: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5
  },
  statusPill: {
    alignItems: 'center',
    backgroundColor: colors.accentSoft,
    borderColor: 'rgba(217, 119, 6, 0.28)',
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  statusPillText: {
    color: colors.accentDark,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    letterSpacing: 0.4
  },
  scroll: {
    flex: 1
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm
  },
  heroContainer: {
    marginBottom: spacing.lg
  },
  heroCard: {
    aspectRatio: 1.24,
    backgroundColor: colors.darkCanvas,
    borderRadius: 26,
    overflow: 'hidden',
    width: '100%',
    ...shadows.card
  },
  heroMedia: {
    flex: 1
  },
  heroMediaInner: {
    borderRadius: 26
  },
  heroScrim: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 18,
    position: 'relative'
  },
  vfCorner: {
    borderColor: 'rgba(255, 255, 255, 0.58)',
    height: 15,
    position: 'absolute',
    width: 15
  },
  vfTopLeft: {
    borderLeftWidth: 2,
    borderTopLeftRadius: 4,
    borderTopWidth: 2,
    left: 14,
    top: 14
  },
  vfTopRight: {
    borderRightWidth: 2,
    borderTopRightRadius: 4,
    borderTopWidth: 2,
    right: 14,
    top: 14
  },
  vfBottomLeft: {
    borderBottomLeftRadius: 4,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    bottom: 14,
    left: 14,
    opacity: 0.35
  },
  vfBottomRight: {
    borderBottomRightRadius: 4,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    bottom: 14,
    opacity: 0.35,
    right: 14
  },
  heroTopBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(11, 12, 16, 0.56)',
    borderColor: 'rgba(255, 255, 255, 0.20)',
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginLeft: 6,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  heroTopBadgeText: {
    color: colors.white,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6
  },
  heroBottom: {
    gap: 6
  },
  heroTitle: {
    color: colors.white,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 28
  },
  heroBottomRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between'
  },
  heroSubtitle: {
    color: 'rgba(255, 255, 255, 0.82)',
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18
  },
  heroButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10
  },
  heroButtonText: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '800'
  },
  sectionHeader: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4
  },
  sectionMeta: {
    color: colors.textTertiary,
    fontSize: 12.5,
    fontWeight: '700'
  },
  sectionLink: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700'
  },
  sectionSubtitle: {
    color: colors.textMuted,
    fontSize: 13.5,
    fontWeight: '500',
    marginBottom: 14
  },
  toolGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: spacing.lg,
    rowGap: 14
  },
  toolCard: {
    alignItems: 'center',
    width: '20%'
  },
  toolIconWrap: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth * 2,
    height: 56,
    justifyContent: 'center',
    marginBottom: 8,
    width: 56
  },
  toolIconWrapAccent: {
    borderColor: 'rgba(37, 87, 255, 0.18)'
  },
  toolIconWrapSpotlight: {
    backgroundColor: colors.primaryLight,
    borderColor: 'rgba(37, 87, 255, 0.25)'
  },
  toolTitle: {
    color: colors.text,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: -0.1,
    textAlign: 'center'
  },
  poseList: {
    marginBottom: spacing.lg
  },
  recipesList: {
    paddingRight: spacing.lg
  },
  recipeCard: {
    marginRight: 12,
    width: 146
  },
  poseCard: {
    marginRight: 12,
    width: 138
  },
  dockFadeScrim: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0
  },
  bottomDockWrap: {
    left: spacing.md,
    position: 'absolute',
    right: spacing.md
  },
  bottomDock: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    height: 64,
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    ...shadows.card
  },
  dockItem: {
    alignItems: 'center',
    gap: 3,
    justifyContent: 'center',
    minWidth: 52,
    paddingVertical: 6
  },
  dockLabel: {
    color: colors.textMuted,
    fontSize: 10.5,
    fontWeight: '700'
  },
  dockLabelActive: {
    color: colors.primary
  },
  dockShutter: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.background,
    borderRadius: radius.pill,
    borderWidth: 3,
    height: 54,
    justifyContent: 'center',
    marginTop: -18,
    width: 54,
    ...shadows.button
  },
  pressed: {
    opacity: 0.72
  },
  pressedCard: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }]
  }
});
