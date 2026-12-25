import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useScrollToTop } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Aperture,
  ArrowsOutSimple,
  Crown,
  Eraser,
  Eye,
  EyeSlash,
  FrameCorners,
  GearSix,
  type Icon as PhosphorIcon,
  Lightning,
  Palette,
  Sparkle,
  Stack,
  Sun
} from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont } from '../../constants/theme';
import { CameraIntent } from '../../core/navigation/navigationTypes';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { type TranslateFn, useI18n } from '../../i18n';
import {
  getLocalizedPhotoAiToolShortTitle,
  getLocalizedPhotoAiToolSubtitle,
  getLocalizedPhotoAiToolTitle,
  PhotoAiToolId
} from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
import { Pose } from '../../models/pose';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { RecipeCard } from '../photo-recipes/components/RecipeCard';
import { useRecipeSavedStore } from '../photo-recipes/recipeSavedStore';
import { PoseAssetImage } from '../pose-collection/components/PoseAssetImage';
import { getPoseIndexInCollection } from '../pose-collection/poseCollectionCatalog';
import { usePoseSavedStore } from '../pose-collection/poseSavedStore';
import { HomeCoachHeroCard } from './HomeCoachHeroCard';
import {
  getLocalizedDarkroomMedia,
  getLocalizedFeaturedRecipes,
  getLocalizedHomePoses,
  HomePoseFilterId
} from './homeLocalizedContent';

const RAIL_TOOL_ICONS: Partial<Record<PhotoAiToolId, PhosphorIcon>> = {
  light_color: Sun,
  upscale: ArrowsOutSimple,
  background_boost: Aperture,
  replace_background: Stack,
  expand_frame: FrameCorners,
  smooth_skin: Sparkle,
  restore_color: Palette
};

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

function titleCaseEnum(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function formatPoseMeta(pose: Pose, t: TranslateFn): string {
  let framing: string;
  switch (pose.framing) {
    case 'close_up':
      framing = t('poses.frameCloseUp');
      break;
    case 'half_body':
      framing = t('poses.frameHalfBody');
      break;
    case 'three_quarter':
      framing = t('poses.frameThreeQuarter');
      break;
    case 'full_body':
      framing = t('poses.frameFullBody');
      break;
    default:
      framing = titleCaseEnum(pose.framing);
  }

  let angle: string;
  switch (pose.cameraAngle) {
    case 'eye_level':
      angle = t('poses.angleEyeLevel');
      break;
    case 'low_angle':
      angle = t('poses.angleLowAngle');
      break;
    case 'high_angle':
      angle = t('poses.angleHighAngle');
      break;
    default:
      angle = titleCaseEnum(pose.cameraAngle);
  }

  return `${framing} · ${angle}`;
}

interface Props {
  onOpenCamera: (intent: CameraIntent) => void;
  onImportPhoto: (initialToolId?: PhotoAiToolId) => Promise<void>;
  onOpenMenu: () => void;
  onOpenPaywall: () => void;
  onOpenRecipeList: () => void;
  onOpenRecipeDetail: (recipe: PhotoRecipe) => void;
  onOpenPoseCollection: () => void;
  onOpenPose: (pose: Pose) => void;
}

export function HomeScreen({
  onOpenCamera,
  onImportPhoto,
  onOpenMenu,
  onOpenPaywall,
  onOpenRecipeList,
  onOpenRecipeDetail,
  onOpenPoseCollection,
  onOpenPose
}: Props) {
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const navBarTopInset = useNavBarTopInset();
  const { t, locale } = useI18n();
  const { tokens } = useV3Theme();

  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const [homePoseFilter, setHomePoseFilter] = useState<HomePoseFilterId>('all');

  const savedRecipeIds = useRecipeSavedStore(state => state.savedIds);
  const hydrateSavedRecipes = useRecipeSavedStore(state => state.hydrate);
  const toggleSavedRecipe = useRecipeSavedStore(state => state.toggleSaved);
  const savedRecipeIdSet = useMemo(() => new Set(savedRecipeIds), [savedRecipeIds]);

  const showGuides = usePoseSavedStore(state => state.showGuides);
  const hydratePoseSaved = usePoseSavedStore(state => state.hydrate);
  const toggleShowGuides = usePoseSavedStore(state => state.toggleShowGuides);

  useEffect(() => {
    void hydrateSavedRecipes();
    void hydratePoseSaved();
  }, [hydratePoseSaved, hydrateSavedRecipes]);

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    return unsubscribe;
  }, []);

  const isLargeScreen = Platform.OS === 'ios' ? width >= 768 : width >= 600;
  const darkroomMedia = useMemo(() => getLocalizedDarkroomMedia(locale), [locale]);
  const featuredRecipes = useMemo(
    () => getLocalizedFeaturedRecipes(locale, isLargeScreen ? 6 : 5),
    [isLargeScreen, locale]
  );

  const filteredHomePoses = useMemo(
    () => getLocalizedHomePoses(locale, homePoseFilter, isLargeScreen ? 6 : 4),
    [homePoseFilter, isLargeScreen, locale]
  );

  const leftColumnPoses = useMemo(
    () => filteredHomePoses.filter((_, idx) => idx % 2 === 0),
    [filteredHomePoses]
  );
  const rightColumnPoses = useMemo(
    () => filteredHomePoses.filter((_, idx) => idx % 2 === 1),
    [filteredHomePoses]
  );

  const remainingAi = Math.max(0, accessState.aiCreditsLimit - accessState.aiCreditsUsed);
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
          <View style={styles.brandRow}>
            <Text style={[styles.brandTitle, { color: tokens.text }]}>ShotCoach</Text>
            <View style={[styles.brandDot, { backgroundColor: tokens.accent }]} />
          </View>

          <View style={styles.topRight}>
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
              {accessState.isPremium ? (
                <Crown size={13} color={tokens.accentText} weight="fill" />
              ) : (
                <Lightning size={13} color={tokens.accentText} weight="fill" />
              )}
              <Text style={[styles.proPillText, { color: tokens.accentText }]}>
                {accessState.isPremium ? 'PRO' : `${remainingAi} AI`}
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel={t('home.settingsA11y')}
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.home.click('menu');
                onOpenMenu();
              }}
              style={({ pressed }) => [
                styles.settingsButton,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                pressed && styles.pressed
              ]}
            >
              <GearSix size={18} color={tokens.text} weight="bold" />
            </Pressable>
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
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
              onOpenCamera({ type: 'coach' });
            }}
            onImportCoach={() => {
              void TrackingManager.home.click('coach_import');
              void onImportPhoto('ai_coach');
            }}
          />

          {/* Visual AI Darkroom Bento */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.text }]}>
                {t('home.section.darkroom')}
              </Text>
              <Pressable
                hitSlop={8}
                onPress={() => openDarkroomTool('enhance_photo')}
              >
                <Text style={[styles.sectionLink, { color: tokens.accentText }]}>
                  {`${t('home.seeAll')} →`}
                </Text>
              </Pressable>
            </View>

            <View style={styles.bentoRow}>
              {/* 7-col Photo-Backed Enhance Pro Split Card */}
              <Pressable
                accessibilityRole="button"
                onPress={() => openDarkroomTool('enhance_photo')}
                style={({ pressed }) => [
                  styles.bentoMainCard,
                  { borderColor: tokens.cardBorder },
                  pressed && styles.pressedCard
                ]}
              >
                <ExpoImage
                  key={`darkroom-${locale}-enhance`}
                  recyclingKey={`darkroom-${locale}-enhance`}
                  source={darkroomMedia.enhance}
                  contentFit="cover"
                  contentPosition={{ top: '20%' }}
                  style={StyleSheet.absoluteFill}
                />
                <View pointerEvents="none" style={styles.enhanceSplitVeil} />
                <View pointerEvents="none" style={styles.enhanceSplitDivider} />
                <LinearGradient
                  colors={['rgba(0,0,0,0.16)', 'rgba(0,0,0,0.88)']}
                  locations={[0.25, 1]}
                  pointerEvents="none"
                  style={StyleSheet.absoluteFill}
                />

                <View
                  style={[
                    styles.oneTapPill,
                    { backgroundColor: tokens.accent }
                  ]}
                >
                  <Text style={[styles.oneTapPillText, { color: tokens.onAccent }]}>
                    {t('home.oneTapBadge')}
                  </Text>
                </View>

                <View style={styles.bentoOverlayText}>
                  <Text style={styles.bentoMainTitle}>
                    {getLocalizedPhotoAiToolTitle('enhance_photo', t)}
                  </Text>
                  <Text numberOfLines={1} style={styles.bentoMainSub}>
                    {getLocalizedPhotoAiToolSubtitle('enhance_photo', t)}
                  </Text>
                </View>
              </Pressable>

              {/* 5-col Photo-Backed Compose + Clean Up Stack */}
              <View style={styles.bentoSideCol}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => openDarkroomTool('better_composition')}
                  style={({ pressed }) => [
                    styles.bentoSmallCard,
                    { borderColor: tokens.cardBorder },
                    pressed && styles.pressedCard
                  ]}
                >
                  <ExpoImage
                    key={`darkroom-${locale}-compose`}
                    recyclingKey={`darkroom-${locale}-compose`}
                    source={darkroomMedia.compose}
                    contentFit="cover"
                    contentPosition={{ top: '28%' }}
                    style={styles.bentoSmallBg}
                  />
                  <View pointerEvents="none" style={styles.miniGridOverlay}>
                    <View style={[styles.miniGridV, { left: '33.33%' }]} />
                    <View style={[styles.miniGridV, { left: '66.66%' }]} />
                    <View style={[styles.miniGridH, { top: '33.33%' }]} />
                    <View style={[styles.miniGridH, { top: '66.66%' }]} />
                  </View>
                  <LinearGradient
                    colors={['rgba(0,0,0,0.12)', 'rgba(0,0,0,0.86)']}
                    locations={[0.2, 1]}
                    pointerEvents="none"
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.bentoSmallText}>
                    <Text style={styles.bentoSmallTitle}>
                      {getLocalizedPhotoAiToolShortTitle('better_composition', t)}
                    </Text>
                    <Text numberOfLines={1} style={styles.bentoSmallKicker}>
                      {getLocalizedPhotoAiToolSubtitle('better_composition', t)}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => openDarkroomTool('remove_object')}
                  style={({ pressed }) => [
                    styles.bentoSmallCard,
                    { borderColor: tokens.cardBorder },
                    pressed && styles.pressedCard
                  ]}
                >
                  <ExpoImage
                    key={`darkroom-${locale}-cleanup`}
                    recyclingKey={`darkroom-${locale}-cleanup`}
                    source={darkroomMedia.cleanup}
                    contentFit="cover"
                    contentPosition={{ top: '24%' }}
                    style={styles.bentoSmallBg}
                  />
                  <LinearGradient
                    colors={['rgba(0,0,0,0.12)', 'rgba(0,0,0,0.86)']}
                    locations={[0.2, 1]}
                    pointerEvents="none"
                    style={StyleSheet.absoluteFill}
                  />
                  <View pointerEvents="none" style={styles.cleanupBadge}>
                    <Eraser size={11} color="#FFFFFF" weight="bold" />
                  </View>
                  <View style={styles.bentoSmallText}>
                    <Text style={styles.bentoSmallTitle}>
                      {getLocalizedPhotoAiToolShortTitle('remove_object', t)}
                    </Text>
                    <Text numberOfLines={1} style={styles.bentoSmallKicker}>
                      {getLocalizedPhotoAiToolSubtitle('remove_object', t)}
                    </Text>
                  </View>
                </Pressable>
              </View>
            </View>

            {/* Iconized 7-Tool Horizontal Chip Rail */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.toolRail}
            >
              {RAIL_TOOL_IDS.map(id => {
                const ToolIcon = RAIL_TOOL_ICONS[id] ?? Sparkle;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    onPress={() => openDarkroomTool(id)}
                    style={({ pressed }) => [
                      styles.toolRailChip,
                      {
                        backgroundColor: tokens.card,
                        borderColor: tokens.cardBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <ToolIcon size={14} color={tokens.accentText} weight="bold" />
                    <Text style={[styles.toolRailChipText, { color: tokens.text }]}>
                      {getLocalizedPhotoAiToolShortTitle(id, t)}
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
                {t('home.section.films')}
              </Text>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  void TrackingManager.home.click('recipe_see_all');
                  onOpenRecipeList();
                }}
              >
                <Text style={[styles.sectionLink, { color: tokens.accentText }]}>
                  {`${t('home.seeAll')} (${PHOTO_RECIPES.length}) →`}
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
                  isLocked={UserManager.shouldShowRecipeProBadge(item.id, shouldUseLocalFilmEngine())}
                  isSaved={savedRecipeIdSet.has(item.id)}
                  onPress={() => {
                    void TrackingManager.home.click('recipe_card', { item_id: item.id });
                    onOpenRecipeDetail(item);
                  }}
                  onToggleSave={toggleSavedRecipe}
                  style={styles.filmStripCard}
                />
              )}
            />
          </View>

          {/* Live Pose Guides (Filter Pills + Staggered 2-Column Grid) */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.text }]}>
                {t('home.section.poses')}
              </Text>
              <View style={styles.poseHeaderRight}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showGuides ? t('onboarding.demo.hideGuide') : t('onboarding.demo.showGuide')}
                  onPress={toggleShowGuides}
                  style={({ pressed }) => [
                    styles.guidesTogglePill,
                    showGuides
                      ? {
                          backgroundColor: tokens.accentSoft,
                          borderColor: tokens.accentBorder
                        }
                      : {
                          backgroundColor: tokens.card,
                          borderColor: tokens.cardBorder
                        },
                    pressed && styles.pressed
                  ]}
                >
                  {showGuides ? (
                    <Eye size={12} color={tokens.accentText} weight="bold" />
                  ) : (
                    <EyeSlash size={12} color={tokens.muted} weight="bold" />
                  )}
                  <Text
                    style={[
                      styles.guidesToggleText,
                      { color: showGuides ? tokens.accentText : tokens.muted }
                    ]}
                  >
                    {showGuides ? t('onboarding.demo.guideOn') : t('onboarding.demo.guideOff')}
                  </Text>
                </Pressable>

                <Pressable
                  hitSlop={8}
                  onPress={() => {
                    void TrackingManager.home.click('pose_see_all');
                    onOpenPoseCollection();
                  }}
                >
                  <Text style={[styles.sectionLink, { color: tokens.accentText }]}>
                    {`${t('home.seeAll')} →`}
                  </Text>
                </Pressable>
              </View>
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
                      {t(`home.poseFilter.${pill.id}` as const)}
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
                    height={224}
                    showGuides={showGuides}
                    isLocked={UserManager.shouldShowPoseProBadge(getPoseIndexInCollection(pose))}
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
                    height={224}
                    showGuides={showGuides}
                    isLocked={UserManager.shouldShowPoseProBadge(getPoseIndexInCollection(pose))}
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
      </View>
    </Screen>
  );
}

function HomePoseGuideCard({
  pose,
  borderColor,
  height,
  showGuides,
  isLocked = false,
  onPress
}: {
  pose: Pose;
  borderColor: string;
  height: number;
  showGuides: boolean;
  isLocked?: boolean;
  onPress: () => void;
}) {
  const { t, locale } = useI18n();
  const kindBadge =
    pose.subjectCount === 1
      ? t('home.poseFilter.solo')
      : pose.subjectCount === 2
        ? t('home.poseFilter.couple')
        : t('poses.catGroup');

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.poseGuideCard,
        { borderColor, height },
        pressed && styles.pressedCard
      ]}
    >
      <View style={styles.poseGuideMedia}>
        <PoseAssetImage
          asset={pose.browsingImage}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          recyclingKey={pose.id}
        />
        {showGuides && pose.overlayImage ? (
          <PoseAssetImage
            asset={pose.overlayImage}
            contentFit="cover"
            transition={80}
            recyclingKey={`${pose.id}__outline`}
            style={styles.poseGuideOutline}
          />
        ) : null}

        <LinearGradient
          colors={['rgba(0,0,0,0.22)', 'transparent', 'rgba(0,0,0,0.88)']}
          locations={[0, 0.42, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.poseTopRow}>
          <View style={styles.poseKindPill}>
            <Text style={styles.poseKindPillText}>{kindBadge}</Text>
          </View>
          {isLocked ? (
            <View style={styles.poseProBadge}>
              <Text style={styles.poseProBadgeText}>PRO</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.poseBottomMeta}>
          <Text numberOfLines={1} style={styles.poseGuideTitle}>
            {pose.title}
          </Text>
          <Text numberOfLines={1} style={styles.poseGuideSub}>
            {formatPoseMeta(pose, t)}
          </Text>
        </View>
      </View>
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
  topRight: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  settingsButton: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
  },
  brandRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3
  },
  brandTitle: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.6
  },
  brandDot: {
    borderRadius: 3,
    height: 6,
    marginTop: 7,
    width: 6
  },
  proPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  proPillText: {
    fontFamily: monoFont,
    fontSize: 11,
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
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.35
  },
  sectionLink: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 10
  },
  bentoMainCard: {
    backgroundColor: '#111211',
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    flex: 7,
    height: 142,
    justifyContent: 'space-between',
    overflow: 'hidden',
    padding: 12,
    position: 'relative'
  },
  enhanceSplitVeil: {
    backgroundColor: 'rgba(10, 14, 18, 0.44)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: '52%',
    top: 0
  },
  enhanceSplitDivider: {
    backgroundColor: 'rgba(255,255,255,0.85)',
    bottom: 0,
    left: '48%',
    position: 'absolute',
    top: 0,
    width: 1.5
  },
  oneTapPill: {
    alignSelf: 'flex-end',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    zIndex: 2
  },
  oneTapPillText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800'
  },
  bentoOverlayText: {
    gap: 1,
    zIndex: 2
  },
  bentoMainTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  bentoMainSub: {
    color: 'rgba(255,255,255,0.80)',
    fontSize: 11.5
  },
  bentoSideCol: {
    flex: 5,
    gap: 10
  },
  bentoSmallCard: {
    backgroundColor: '#111211',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: 10,
    position: 'relative'
  },
  bentoSmallBg: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.78
  },
  miniGridOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.65
  },
  miniGridV: {
    backgroundColor: 'rgba(255,255,255,0.34)',
    bottom: 0,
    position: 'absolute',
    top: 0,
    width: StyleSheet.hairlineWidth
  },
  miniGridH: {
    backgroundColor: 'rgba(255,255,255,0.34)',
    height: StyleSheet.hairlineWidth,
    left: 0,
    position: 'absolute',
    right: 0
  },
  cleanupBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderColor: 'rgba(255,255,255,0.85)',
    borderRadius: 12,
    borderStyle: 'dashed',
    borderWidth: 1.2,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: 8,
    top: 8,
    width: 24,
    zIndex: 2
  },
  bentoSmallText: {
    zIndex: 2
  },
  bentoSmallKicker: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '600'
  },
  bentoSmallTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800'
  },
  toolRail: {
    gap: 8,
    paddingTop: 2
  },
  toolRailChip: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 38,
    paddingHorizontal: 13,
    paddingVertical: 6
  },
  toolRailChipText: {
    fontSize: 12,
    fontWeight: '700'
  },
  filmStripList: {
    gap: 10,
    paddingBottom: 4
  },
  filmStripCard: {
    width: 142
  },
  poseHeaderRight: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10
  },
  guidesTogglePill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4
  },
  guidesToggleText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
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
  poseTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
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
  poseProBadge: {
    backgroundColor: 'rgba(6, 8, 12, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.26)',
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1.5
  },
  poseProBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3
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
