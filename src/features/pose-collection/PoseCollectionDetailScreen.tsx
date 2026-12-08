import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Funnel, MagnifyingGlass } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { SubHeader } from '../../components/v3/SubHeader';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose, PoseLocationTab } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import {
  countActivePoseFilters,
  PoseCollectionFiltersSheet,
  PoseQuickFilterId
} from './components/PoseCollectionFiltersSheet';
import { PoseCard } from './components/PoseCard';
import { formatCollectionSubtitle, getCollectionById } from './poseCollectionCatalog';
import { usePoseFavorites } from './usePoseFavorites';

interface Props {
  collectionId: string;
  initialPoseId?: string | null;
  onInitialPoseHandled?: () => void;
  onBack: () => void;
  onOpenPose: (pose: Pose) => void;
  onReposePose?: (pose: Pose) => void;
}

function matchesSearch(pose: Pose, searchText: string): boolean {
  const normalizedSearch = searchText.trim().toLowerCase();
  if (!normalizedSearch) return true;
  const haystack = [
    pose.title,
    pose.subtitle,
    pose.howToPose,
    pose.primaryLocation,
    pose.sceneCategory,
    pose.difficulty,
    ...(pose.mood ?? []),
    ...pose.searchTerms
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(normalizedSearch);
}

export function PoseCollectionDetailScreen({
  collectionId,
  initialPoseId,
  onInitialPoseHandled,
  onBack,
  onOpenPose,
  onReposePose
}: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();
  const { isFavorite, toggleFavorite } = usePoseFavorites();
  const [_accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const collection = getCollectionById(collectionId);
  const listRef = useRef<FlatList<Pose>>(null);

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const [searchText, setSearchText] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<PoseLocationTab>('all');
  const [activeQuickFilters, setActiveQuickFilters] = useState<PoseQuickFilterId[]>([]);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [showOutlines, setShowOutlines] = useState(true);
  const [highlightedPoseId, setHighlightedPoseId] = useState<string | null>(
    initialPoseId ?? null
  );

  const locationTabs = useMemo<PoseLocationTab[]>(() => {
    if (!collection) return ['all'];
    const tabs: PoseLocationTab[] = ['all'];
    const locations: PoseLocationTab[] = ['cafe', 'beach', 'street', 'nature', 'stores'];
    locations.forEach(location => {
      if (collection.poses.some(pose => pose.primaryLocation === location)) {
        tabs.push(location);
      }
    });
    return tabs;
  }, [collection]);

  const poses = useMemo(() => {
    if (!collection) return [];
    return collection.poses.filter(pose => {
      if (selectedLocation !== 'all' && pose.primaryLocation !== selectedLocation) return false;
      if (!matchesSearch(pose, searchText)) return false;
      if (activeQuickFilters.includes('full_body') && pose.framing !== 'full_body') return false;
      if (activeQuickFilters.includes('sitting') && pose.bodyPosition !== 'sitting') return false;
      if (activeQuickFilters.includes('standing') && pose.bodyPosition !== 'standing') return false;
      if (activeQuickFilters.includes('easy') && pose.difficulty !== 'easy') return false;
      return true;
    });
  }, [activeQuickFilters, collection, searchText, selectedLocation]);

  const activeFilterCount = countActivePoseFilters(selectedLocation, activeQuickFilters);

  const toggleQuickFilter = (filterId: PoseQuickFilterId) => {
    setActiveQuickFilters(current => {
      const next = current.includes(filterId)
        ? current.filter(id => id !== filterId)
        : [...current, filterId];
      void TrackingManager.studio.poseFilter('quick_filter', filterId);
      return next;
    });
  };

  const clearAllFilters = () => {
    setSelectedLocation('all');
    setActiveQuickFilters([]);
  };

  useEffect(() => {
    if (!initialPoseId || poses.length === 0) return;

    const targetIndex = poses.findIndex(pose => pose.id === initialPoseId);
    if (targetIndex < 0) {
      onInitialPoseHandled?.();
      return;
    }

    const scrollTimer = setTimeout(() => {
      listRef.current?.scrollToIndex({
        animated: true,
        index: targetIndex,
        viewPosition: 0.25
      });
      onInitialPoseHandled?.();
    }, 120);

    return () => clearTimeout(scrollTimer);
  }, [initialPoseId, onInitialPoseHandled, poses]);

  if (!collection) {
    return (
      <Screen scroll={false}>
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          <SubHeader title="Collection" onBack={onBack} />
          <Text style={[styles.empty, { color: tokens.muted }]}>Collection not found.</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title={collection.title}
          subtitle={formatCollectionSubtitle(poses.length, collection.subtitle).toUpperCase()}
          onBack={onBack}
          rightSlot={
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                setShowOutlines(prev => {
                  const next = !prev;
                  void TrackingManager.studio.poseFilter('outlines', next ? 'on' : 'off');
                  return next;
                })
              }
              style={({ pressed }) => [
                styles.outlineTogglePill,
                showOutlines
                  ? {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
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
                  styles.outlineToggleText,
                  {
                    color: showOutlines ? tokens.accentText : tokens.muted,
                    fontWeight: showOutlines ? '800' : '600'
                  }
                ]}
              >
                Outlines {showOutlines ? 'ON' : 'OFF'}
              </Text>
            </Pressable>
          }
        />

        {/* Search + Filter Toolbar */}
        <View style={styles.toolbar}>
          <View
            style={[
              styles.searchWrap,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              cardShadow
            ]}
          >
            <MagnifyingGlass size={16} color={tokens.muted} weight="bold" />
            <TextInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search poses in collection..."
              placeholderTextColor={tokens.tertiary}
              style={[styles.searchInput, { color: tokens.text }]}
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="while-editing"
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open filters"
            onPress={() => setFiltersVisible(true)}
            style={({ pressed }) => [
              styles.filterButton,
              activeFilterCount > 0
                ? {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accentBorder
                  }
                : {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  },
              cardShadow,
              pressed && styles.pressed
            ]}
          >
            <Funnel
              size={15}
              color={activeFilterCount > 0 ? tokens.accentText : tokens.muted}
              weight="bold"
            />
            <Text
              style={[
                styles.filterButtonText,
                { color: activeFilterCount > 0 ? tokens.accentText : tokens.text }
              ]}
            >
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.helperCaption, { color: tokens.muted }]}>
          Tap a pose for Live Camera silhouette, or tap AI Repose on any card to re-pose a photo.
        </Text>

        <FlatList
          ref={listRef}
          data={poses}
          keyExtractor={item => item.id}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[
            styles.grid,
            { paddingBottom: Math.max(insets.bottom, 24) + 12 }
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            listRef.current?.scrollToOffset({
              animated: true,
              offset: averageItemLength * Math.floor(index / 2)
            });
          }}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: tokens.muted }]}>
              No poses match these filters.
            </Text>
          }
          renderItem={({ item }) => (
            <PoseCard
              pose={item}
              showOutline={showOutlines}
              isHighlighted={item.id === highlightedPoseId}
              isFavorite={isFavorite(item.id)}
              onToggleFavorite={() => {
                void toggleFavorite(item.id).then(nextFav => {
                  void TrackingManager.studio.poseFavoriteToggle(
                    item.id,
                    nextFav,
                    'pose_collection_detail'
                  );
                });
              }}
              isLocked={!UserManager.canUsePose(item.id)}
              onRepose={onReposePose ? () => onReposePose(item) : undefined}
              isReposeLocked={!UserManager.canUseAiRepose()}
              onPress={() => {
                setHighlightedPoseId(null);
                onOpenPose(item);
              }}
              style={styles.gridItem}
            />
          )}
        />
      </View>

      <PoseCollectionFiltersSheet
        visible={filtersVisible}
        locationTabs={locationTabs}
        selectedLocation={selectedLocation}
        activeQuickFilters={activeQuickFilters}
        onClose={() => setFiltersVisible(false)}
        onSelectLocation={location => {
          setSelectedLocation(location);
          void TrackingManager.studio.poseFilter('location', location);
        }}
        onToggleQuickFilter={toggleQuickFilter}
        onClearAll={clearAllFilters}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  outlineTogglePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  outlineToggleText: {
    fontSize: 12
  },
  toolbar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 4
  },
  searchWrap: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 12
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600'
  },
  filterButton: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 12
  },
  filterButtonText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  helperCaption: {
    fontSize: 12,
    paddingHorizontal: 16,
    paddingTop: 10
  },
  grid: {
    paddingHorizontal: 16,
    paddingTop: 10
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
  empty: {
    fontSize: 14,
    fontWeight: '600',
    paddingTop: 40,
    textAlign: 'center'
  },
  pressed: {
    opacity: 0.75
  }
});
