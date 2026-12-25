import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  ListRenderItem,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BookmarkSimple,
  Camera,
  Check,
  Funnel,
  MagnifyingGlass,
  Rows,
  SquaresFour,
  UserFocus,
  X
} from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { Pose, PoseFraming } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { type UserAccessState, UserManager } from '../../services/user/UserManager';
import { CollectionCard } from './components/CollectionCard';
import {
  CollectionKindFilter,
  FramingFilter,
  KindFilterOption,
  PoseCatalogFiltersSheet
} from './components/PoseCatalogFiltersSheet';
import { PoseSearchResultCard } from './components/PoseSearchResultCard';
import {
  getCollectionSceneLabel,
  getCollectionTitle,
  searchGlobalPoses
} from './poseLibrary';
import {
  formatPoseKindLabel,
  getPoseIndexInCollection,
  type HydratedPoseCollection,
  usePoseCatalog
} from './poseCollectionCatalog';
import { usePoseSavedStore } from './poseSavedStore';

interface Props {
  onBack?: () => void;
  hasBottomDock?: boolean;
  onOpenCollection: (collectionId: string) => void;
  onOpenPose: (pose: Pose) => void;
  onOpenPoseReferenceCamera?: () => void;
}

const PREFERRED_KIND_ORDER = ['travel', 'cafe', 'night', 'indoor', 'men', 'seasonal', 'girl', 'couple'];

const FRAMING_LABELS: Record<PoseFraming, string> = {
  close_up: 'Close Up',
  half_body: 'Half Body',
  three_quarter: '3/4 Frame',
  full_body: 'Full Body'
};

const ANGLE_LABELS: Record<string, string> = {
  eye_level: 'Eye Level',
  low_angle: 'Low Angle',
  high_angle: 'High Angle',
  side_angle: 'Side Angle',
  over_shoulder: 'Over Shoulder'
};

function formatHumanToken(raw: string): string {
  return raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
}

function formatCollectionFramingMeta(collection: HydratedPoseCollection): string {
  const firstPose = collection.poses[0];
  if (!firstPose) return '';
  const framing = FRAMING_LABELS[firstPose.framing] ?? formatHumanToken(firstPose.framing);
  const angle = ANGLE_LABELS[firstPose.cameraAngle] ?? formatHumanToken(firstPose.cameraAngle);
  return `${framing} · ${angle}`;
}

export function PoseCollectionScreen({
  onBack,
  hasBottomDock = false,
  onOpenCollection,
  onOpenPose,
  onOpenPoseReferenceCamera
}: Props) {
  const poseGridRef = useRef<FlatList<Pose>>(null);
  const collectionListRef = useRef<FlatList<HydratedPoseCollection>>(null);
  const searchInputRef = useRef<TextInput>(null);
  useScrollToTop(poseGridRef);
  useScrollToTop(collectionListRef);
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, cardShadow, controlShadow } = useV3Theme();

  const [searchText, setSearchText] = useState('');
  const [selectedKind, setSelectedKind] = useState<CollectionKindFilter>('all');
  const [selectedScene, setSelectedScene] = useState<string>('all');
  const [selectedFraming, setSelectedFraming] = useState<FramingFilter>('all');
  const [savedOnly, setSavedOnly] = useState(false);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [, setAccessState] = useState<UserAccessState>(() => UserManager.getState());

  useEffect(() => UserManager.subscribe(setAccessState), []);

  const { collections, kindLabels, isRefreshing, refresh } = usePoseCatalog();
  const savedIds = usePoseSavedStore(state => state.savedIds);
  const layoutMode = usePoseSavedStore(state => state.layoutMode);
  const showGuides = usePoseSavedStore(state => state.showGuides);
  const hydrateSavedStore = usePoseSavedStore(state => state.hydrate);
  const toggleSaved = usePoseSavedStore(state => state.toggleSaved);
  const setLayoutMode = usePoseSavedStore(state => state.setLayoutMode);
  const toggleShowGuides = usePoseSavedStore(state => state.toggleShowGuides);

  const savedIdSet = useMemo(() => new Set(savedIds), [savedIds]);
  const isGlobalSearch = searchText.trim().length > 0;
  const sheetFilterCount = (selectedScene !== 'all' ? 1 : 0) + (selectedFraming !== 'all' ? 1 : 0);

  useEffect(() => {
    void hydrateSavedStore();
    void refresh(false);
  }, [hydrateSavedStore, refresh]);

  const localizedKindLabel = useCallback(
    (kind?: string): string => {
      switch (kind) {
        case 'travel':
          return t('poses.catTravel');
        case 'cafe':
          return t('poses.catCafe');
        case 'night':
          return t('poses.catNight');
        case 'indoor':
          return t('poses.catIndoor');
        case 'men':
          return t('poses.catMen');
        case 'seasonal':
          return t('poses.catSeasonal');
        case 'girl':
        case 'solo':
          return t('poses.catSolo');
        case 'couple':
          return t('poses.catCouple');
        case 'group':
          return t('poses.catGroup');
        case 'other':
          return t('poses.catOther');
        default:
          return kind ? formatPoseKindLabel(kind, kindLabels) : t('poses.catOther');
      }
    },
    [kindLabels, t]
  );

  const kindFilters = useMemo<KindFilterOption[]>(() => {
    const presentKinds = new Set<string>();
    for (const collection of collections) {
      if (collection.kind) {
        presentKinds.add(collection.kind);
      }
    }

    const ordered: KindFilterOption[] = [{ id: 'all', label: t('common.all') }];
    for (const kind of PREFERRED_KIND_ORDER) {
      if (presentKinds.has(kind)) {
        ordered.push({ id: kind, label: localizedKindLabel(kind) });
        presentKinds.delete(kind);
      }
    }

    const hasOther = presentKinds.delete('other');
    const customKinds = Array.from(presentKinds).sort((a, b) => a.localeCompare(b));
    for (const kind of customKinds) {
      ordered.push({ id: kind, label: localizedKindLabel(kind) });
    }
    if (hasOther) {
      ordered.push({ id: 'other', label: localizedKindLabel('other') });
    }
    return ordered;
  }, [collections, localizedKindLabel, t]);

  useEffect(() => {
    if (selectedKind === 'all') return;
    const stillExists = kindFilters.some(filter => filter.id === selectedKind);
    if (!stillExists) {
      setSelectedKind('all');
    }
  }, [kindFilters, selectedKind]);

  const clearAllFilters = useCallback(() => {
    setSelectedKind('all');
    setSelectedScene('all');
    setSelectedFraming('all');
    setSavedOnly(false);
    setSearchText('');
  }, []);

  const clearSheetFilters = useCallback(() => {
    setSelectedKind('all');
    setSelectedScene('all');
    setSelectedFraming('all');
  }, []);

  const sceneFilters = useMemo(() => {
    const counts = new Map<string, { label: string; collectionCount: number; poseCount: number }>();
    for (const collection of collections) {
      if (selectedKind !== 'all' && collection.kind !== selectedKind) continue;
      const label = getCollectionSceneLabel(collection.subtitle);
      if (!label) continue;
      const id = label.toLowerCase();
      const existing = counts.get(id);
      if (existing) {
        existing.collectionCount += 1;
        existing.poseCount += collection.poseCount;
      } else {
        counts.set(id, {
          label,
          collectionCount: 1,
          poseCount: collection.poseCount
        });
      }
    }

    const sorted = Array.from(counts.entries())
      .sort(([, a], [, b]) => {
        if (b.collectionCount !== a.collectionCount) return b.collectionCount - a.collectionCount;
        if (b.poseCount !== a.poseCount) return b.poseCount - a.poseCount;
        return a.label.localeCompare(b.label);
      })
      .map(([id, entry]) => ({ id, label: entry.label }));

    return [{ id: 'all', label: t('poses.allScenes') }, ...sorted];
  }, [collections, selectedKind, t]);

  useEffect(() => {
    if (selectedScene === 'all') return;
    const stillExists = sceneFilters.some(scene => scene.id === selectedScene);
    if (!stillExists) {
      setSelectedScene('all');
    }
  }, [sceneFilters, selectedScene]);

  const globalPoseResults = useMemo(() => {
    let results = searchGlobalPoses(searchText, selectedKind, selectedScene);
    if (selectedFraming !== 'all') {
      results = results.filter(pose => pose.framing === selectedFraming);
    }
    if (savedOnly) {
      results = results.filter(pose => pose.collectionId != null && savedIdSet.has(pose.collectionId));
    }
    return results;
  }, [collections, savedIdSet, savedOnly, searchText, selectedFraming, selectedKind, selectedScene]);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const trimmed = searchText.trim();
    if (!trimmed) return;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      void TrackingManager.studio.poseSearch(globalPoseResults.length);
    }, 600);
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [globalPoseResults.length, searchText]);

  const filteredCollections = useMemo(() => {
    const normalizedSearch = searchText.trim().toLowerCase();
    return collections.filter(collection => {
      if (savedOnly && !savedIdSet.has(collection.id)) return false;
      if (selectedKind !== 'all' && collection.kind !== selectedKind) return false;
      if (
        selectedScene !== 'all' &&
        getCollectionSceneLabel(collection.subtitle).toLowerCase() !== selectedScene
      ) {
        return false;
      }
      if (
        selectedFraming !== 'all' &&
        !collection.poses.some(pose => pose.framing === selectedFraming)
      ) {
        return false;
      }
      if (!normalizedSearch) return true;
      const haystack = [
        collection.title,
        collection.subtitle,
        collection.kind,
        collection.id,
        ...collection.poses.map(pose => `${pose.title} ${pose.howToPose}`)
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [collections, savedIdSet, savedOnly, searchText, selectedFraming, selectedKind, selectedScene]);

  const totalPoses = useMemo(
    () => filteredCollections.reduce((sum, collection) => sum + collection.poseCount, 0),
    [filteredCollections]
  );

  const hasAnyFilter =
    selectedKind !== 'all' ||
    selectedScene !== 'all' ||
    selectedFraming !== 'all' ||
    savedOnly ||
    searchText.trim().length > 0;

  const bottomPad = hasBottomDock
    ? Math.max(insets.bottom, 12) + 96
    : Math.max(insets.bottom, 16) + 24;

  const handleClearSearch = useCallback(() => {
    setSearchText('');
    searchInputRef.current?.focus();
  }, []);

  const handleToggleSavedOnly = useCallback(() => {
    setSavedOnly(prev => !prev);
  }, []);

  const handleToggleLayout = useCallback(() => {
    setLayoutMode(layoutMode === 'grid' ? 'list' : 'grid');
  }, [layoutMode, setLayoutMode]);

  const handleToggleGuides = useCallback(() => {
    const next = !showGuides;
    toggleShowGuides();
    void TrackingManager.studio.poseFilter('outlines', next ? 'on' : 'off');
  }, [showGuides, toggleShowGuides]);

  const handleQuickShoot = useCallback(
    (collectionId: string) => {
      const target = filteredCollections.find(item => item.id === collectionId);
      const firstPose = target?.poses[0];
      if (firstPose) {
        onOpenPose(firstPose);
      } else {
        onOpenCollection(collectionId);
      }
    },
    [filteredCollections, onOpenCollection, onOpenPose]
  );

  const renderCollectionItem = useCallback<ListRenderItem<HydratedPoseCollection>>(
    ({ item }) => {
      const firstPose = item.poses[0];
      const secondPose = item.poses[1];
      const firstOutline = item.poses.find(p => p.overlayImage)?.overlayImage;
      const difficulty = firstPose?.difficulty ? formatHumanToken(firstPose.difficulty) : undefined;

      return (
        <CollectionCard
          id={item.id}
          title={item.title}
          subtitle={item.subtitle}
          poseCount={item.poseCount}
          coverImage={item.coverImage}
          outlineImage={firstOutline}
          secondPoseImage={secondPose?.browsingImage}
          secondOutlineImage={secondPose?.overlayImage}
          kindLabel={localizedKindLabel(item.kind)}
          framingMeta={formatCollectionFramingMeta(item)}
          difficultyLabel={difficulty}
          howToPose={firstPose?.howToPose}
          layout={layoutMode}
          showGuides={showGuides}
          isSaved={savedIdSet.has(item.id)}
          onPress={onOpenCollection}
          onToggleSave={toggleSaved}
          onQuickShoot={handleQuickShoot}
          style={layoutMode === 'grid' ? styles.gridItem : undefined}
        />
      );
    },
    [
      handleQuickShoot,
      localizedKindLabel,
      layoutMode,
      onOpenCollection,
      savedIdSet,
      showGuides,
      toggleSaved
    ]
  );

  const renderEmptyState = useCallback(
    (emptyTitle: string, emptyBody: string) => (
      <View
        style={[
          styles.emptyCard,
          {
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder
          },
          cardShadow
        ]}
      >
        <MagnifyingGlass size={28} color={tokens.muted} weight="bold" />
        <Text style={[styles.emptyTitle, { color: tokens.text }]}>{emptyTitle}</Text>
        <Text style={[styles.emptyBody, { color: tokens.muted }]}>{emptyBody}</Text>
        {hasAnyFilter ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset filters and search"
            onPress={clearAllFilters}
            style={({ pressed }) => [
              styles.emptyResetButton,
              { backgroundColor: tokens.accent },
              pressed && styles.pressed
            ]}
          >
            <Text style={[styles.emptyResetText, { color: tokens.onAccent }]}>
              {t('poses.resetAll')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    ),
    [cardShadow, clearAllFilters, hasAnyFilter, t, tokens]
  );

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        {/* Sticky Chrome Header */}
        <View
          style={[
            styles.stickyChrome,
            {
              backgroundColor: tokens.bg,
              borderBottomColor: tokens.cardBorder
            }
          ]}
        >
          <SubHeader
            title={t('poses.title')}
            subtitle={
              isGlobalSearch
                ? t('poses.posesCount', { count: globalPoseResults.length })
                : t('poses.subtitleCount', { count: totalPoses })
            }
            onBack={onBack}
            rightSlot={
              <View style={styles.headerActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    savedOnly ? 'Show all collections' : `Filter saved collections (${savedIds.length})`
                  }
                  accessibilityState={{ selected: savedOnly }}
                  onPress={handleToggleSavedOnly}
                  style={({ pressed }) => [
                    styles.iconSquare44,
                    savedOnly
                      ? {
                          backgroundColor: tokens.accentSoft,
                          borderColor: tokens.accentBorder
                        }
                      : {
                          backgroundColor: tokens.card,
                          borderColor: tokens.cardBorder
                        },
                    !savedOnly && controlShadow,
                    pressed && styles.pressed
                  ]}
                >
                  <BookmarkSimple
                    size={17}
                    color={savedOnly ? tokens.accentText : tokens.text}
                    weight={savedOnly || savedIds.length > 0 ? 'fill' : 'bold'}
                  />
                  {savedIds.length > 0 ? (
                    <View
                      style={[
                        styles.savedCountBadge,
                        { backgroundColor: tokens.accent }
                      ]}
                    >
                      <Text style={[styles.savedCountText, { color: tokens.onAccent }]}>
                        {savedIds.length}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>

                {onOpenPoseReferenceCamera ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Match poses to your scene with AI camera"
                    onPress={onOpenPoseReferenceCamera}
                    style={({ pressed }) => [
                      styles.aiMatchPill,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accentBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Camera size={15} color={tokens.accentText} weight="bold" />
                    <Text style={[styles.aiMatchText, { color: tokens.accentText }]}>
                      {t('poses.aiMatch')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            }
          />

          {/* Search + Filter + Layout Toolbar (All >= 44pt) */}
          <View style={styles.toolbar}>
            <View
              style={[
                styles.searchWrap,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                controlShadow
              ]}
            >
              <MagnifyingGlass size={16} color={tokens.muted} weight="bold" />
              <TextInput
                ref={searchInputRef}
                value={searchText}
                onChangeText={setSearchText}
                placeholder={t('poses.searchPlaceholder')}
                placeholderTextColor={tokens.tertiary}
                accessibilityLabel="Search pose collections"
                style={[styles.searchInput, { color: tokens.text }]}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {searchText.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search text"
                  onPress={handleClearSearch}
                  style={({ pressed }) => [styles.clearSearchBtn, pressed && styles.pressed]}
                >
                  <X size={15} color={tokens.muted} weight="bold" />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open framing and scene filters"
              onPress={() => setFiltersVisible(true)}
              style={({ pressed }) => [
                styles.filterButton,
                sheetFilterCount > 0
                  ? {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  : {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                sheetFilterCount === 0 && controlShadow,
                pressed && styles.pressed
              ]}
            >
              <Funnel
                size={15}
                color={sheetFilterCount > 0 ? tokens.accentText : tokens.muted}
                weight="bold"
              />
              <Text
                style={[
                  styles.filterButtonText,
                  { color: sheetFilterCount > 0 ? tokens.accentText : tokens.text }
                ]}
              >
                {sheetFilterCount > 0
                  ? `${t('poses.filterTitle')} (${sheetFilterCount})`
                  : t('poses.filterTitle')}
              </Text>
            </Pressable>

            {!isGlobalSearch ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  layoutMode === 'grid'
                    ? 'Switch to dual-preview list'
                    : 'Switch to 2-column grid'
                }
                onPress={handleToggleLayout}
                style={({ pressed }) => [
                  styles.iconSquare44,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  },
                  controlShadow,
                  pressed && styles.pressed
                ]}
              >
                {layoutMode === 'grid' ? (
                  <Rows size={17} color={tokens.text} weight="bold" />
                ) : (
                  <SquaresFour size={17} color={tokens.text} weight="bold" />
                )}
              </Pressable>
            ) : null}
          </View>

          {/* 1-Tap Category Chips (44px hit height) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {kindFilters.map(filter => {
              const selected = filter.id === selectedKind;
              return (
                <Pressable
                  key={filter.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter by ${filter.label}`}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setSelectedKind(filter.id);
                    void TrackingManager.studio.poseFilter('kind', filter.id);
                  }}
                  style={styles.chipHit}
                >
                  <View
                    style={[
                      styles.chipPill,
                      selected
                        ? {
                            backgroundColor: tokens.accent,
                            borderColor: tokens.accent
                          }
                        : {
                            backgroundColor: tokens.card,
                            borderColor: tokens.cardBorder
                          }
                    ]}
                  >
                    {selected ? (
                      <Check size={13} color={tokens.onAccent} weight="bold" />
                    ) : null}
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? tokens.onAccent : tokens.muted }
                      ]}
                    >
                      {filter.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Live Status + Outline Guides Toggle Strip */}
          <View style={styles.statusStrip}>
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.liveCountText, { color: tokens.muted }]}
            >
              {isGlobalSearch
                ? t('poses.posesCount', { count: globalPoseResults.length })
                : t('poses.summaryCount', {
                    collections: filteredCollections.length,
                    poses: totalPoses
                  })}
            </Text>

            <View style={styles.statusActions}>
              {hasAnyFilter ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reset active filters"
                  hitSlop={6}
                  onPress={clearAllFilters}
                  style={({ pressed }) => [
                    styles.miniPillBtn,
                    {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.miniPillText, { color: tokens.text }]}>
                    {t('common.reset')}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showGuides ? 'Hide silhouette guides' : 'Preview silhouette guides'
                }
                accessibilityState={{ selected: showGuides }}
                hitSlop={6}
                onPress={handleToggleGuides}
                style={({ pressed }) => [
                  styles.miniPillBtn,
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
                <UserFocus
                  size={13}
                  color={showGuides ? tokens.accentText : tokens.text}
                  weight="bold"
                />
                <Text
                  style={[
                    styles.miniPillText,
                    { color: showGuides ? tokens.accentText : tokens.text }
                  ]}
                >
                  {showGuides ? t('onboarding.demo.guideOn') : t('onboarding.demo.guideOff')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {isGlobalSearch ? (
          <FlatList
            ref={poseGridRef}
            key="global-pose-grid"
            data={globalPoseResults}
            keyExtractor={item => item.id}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={[styles.gridContent, { paddingBottom: bottomPad }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            windowSize={7}
            maxToRenderPerBatch={8}
            initialNumToRender={8}
            ListEmptyComponent={renderEmptyState(
              'No matching poses',
              'Try clearing your search or active framing filters.'
            )}
            renderItem={({ item, index }) => (
              <PoseSearchResultCard
                pose={item}
                collectionTitle={getCollectionTitle(item.collectionId ?? '')}
                isLocked={UserManager.shouldShowPoseProBadge(getPoseIndexInCollection(item))}
                onPress={() => onOpenPose(item)}
                showOutline={showGuides}
                style={[styles.gridItem, index % 2 === 1 && styles.staggerOffset]}
              />
            )}
          />
        ) : (
          <FlatList
            ref={collectionListRef}
            key={layoutMode === 'grid' ? 'collection-bento-grid' : 'collection-dual-list'}
            data={filteredCollections}
            keyExtractor={item => item.id}
            numColumns={layoutMode === 'grid' ? 2 : 1}
            columnWrapperStyle={layoutMode === 'grid' ? styles.gridRow : undefined}
            contentContainerStyle={[
              layoutMode === 'grid' ? styles.gridContent : styles.dualListContent,
              { paddingBottom: bottomPad }
            ]}
            showsVerticalScrollIndicator={false}
            windowSize={7}
            maxToRenderPerBatch={8}
            initialNumToRender={8}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => {
                  void refresh(true);
                }}
                tintColor={tokens.accent}
              />
            }
            ListEmptyComponent={renderEmptyState(
              'No matching pose collections',
              savedOnly
                ? 'You have no saved collections matching these filters.'
                : 'Try clearing your active category, framing, or scene filters.'
            )}
            renderItem={renderCollectionItem}
          />
        )}
      </View>

      <PoseCatalogFiltersSheet
        visible={filtersVisible}
        kindFilters={kindFilters}
        selectedKind={selectedKind}
        sceneFilters={sceneFilters}
        selectedScene={selectedScene}
        selectedFraming={selectedFraming}
        onClose={() => setFiltersVisible(false)}
        onSelectKind={kind => {
          setSelectedKind(kind);
          void TrackingManager.studio.poseFilter('kind', kind);
        }}
        onSelectScene={sceneId => {
          setSelectedScene(sceneId);
          void TrackingManager.studio.poseFilter('location', sceneId);
        }}
        onSelectFraming={framing => {
          setSelectedFraming(framing);
          void TrackingManager.studio.poseFilter('quick_filter', framing);
        }}
        onClearAll={clearSheetFilters}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  stickyChrome: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
    zIndex: 10
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  iconSquare44: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 13,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    position: 'relative',
    width: 44
  },
  savedCountBadge: {
    alignItems: 'center',
    borderRadius: 9,
    height: 16,
    justifyContent: 'center',
    minWidth: 16,
    paddingHorizontal: 4,
    position: 'absolute',
    right: -4,
    top: -4
  },
  savedCountText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  aiMatchPill: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 11
  },
  aiMatchText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  toolbar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16
  },
  searchWrap: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 13,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    minHeight: 44,
    paddingLeft: 12,
    paddingRight: 4
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    minHeight: 42
  },
  clearSearchBtn: {
    alignItems: 'center',
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36
  },
  filterButton: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12
  },
  filterButtonText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  chipsScroll: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 2
  },
  chipHit: {
    justifyContent: 'center',
    minHeight: 44
  },
  chipPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    height: 34,
    paddingHorizontal: 13
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  statusStrip: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 2
  },
  liveCountText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '700'
  },
  statusActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  miniPillBtn: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 10
  },
  miniPillText: {
    fontSize: 12,
    fontWeight: '700'
  },
  gridContent: {
    paddingHorizontal: 16,
    paddingTop: 12
  },
  dualListContent: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  gridRow: {
    gap: 10,
    justifyContent: 'space-between',
    marginBottom: 10
  },
  gridItem: {
    flex: 1,
    maxWidth: '48.6%'
  },
  staggerOffset: {
    marginTop: 10
  },
  emptyCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 28
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800'
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center'
  },
  emptyResetButton: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 18
  },
  emptyResetText: {
    fontSize: 13.5,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }]
  }
});
