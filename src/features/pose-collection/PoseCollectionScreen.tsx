import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MagnifyingGlass } from 'phosphor-react-native';

import { CrownLockIcon } from '../../components/icons/CrownLockIcon';
import { Screen } from '../../components/common/Screen';
import { FloatingBottomDock, type V3DockTab } from '../../components/v3/FloatingBottomDock';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { getFreePoseLimit } from '../../services/user/usageLimits';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { CollectionCard } from './components/CollectionCard';
import { PoseSearchResultCard } from './components/PoseSearchResultCard';
import { getAllPoses } from './poseCollectionCatalog';
import {
  getAllCollections,
  getCollectionTitle,
  PoseBrowseFilterKind,
  searchGlobalPoses
} from './poseLibrary';
import { usePoseFavorites } from './usePoseFavorites';

interface Props {
  onBack: () => void;
  onOpenCollection: (collectionId: string) => void;
  onOpenPose: (pose: Pose) => void;
  onReposePose?: (pose: Pose) => void;
  onOpenCoachCamera?: () => void;
  onOpenPaywall?: () => void;
  onSelectDockTab?: (tab: V3DockTab) => void;
}

const BASE_KIND_FILTERS: Array<{ id: PoseBrowseFilterKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Saved' },
  { id: 'girl', label: 'Solo' },
  { id: 'male', label: 'Male' },
  { id: 'couple', label: 'Couple' },
  { id: 'group', label: 'Group' },
  { id: 'selfie', label: 'Selfie' }
];

function kindLabel(kind: string): string {
  if (kind === 'couple') return 'Couple';
  if (kind === 'girl') return 'Solo';
  if (kind === 'male') return 'Male';
  if (kind === 'group') return 'Group';
  if (kind === 'selfie') return 'Selfie';
  return 'Mixed';
}

export function PoseCollectionScreen({
  onBack,
  onOpenCollection,
  onOpenPose,
  onReposePose,
  onOpenCoachCamera,
  onOpenPaywall,
  onSelectDockTab
}: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();
  const { favoriteSet, isFavorite, toggleFavorite, count: favoriteCount } = usePoseFavorites();
  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const [searchText, setSearchText] = useState('');
  const [selectedKind, setSelectedKind] = useState<PoseBrowseFilterKind>('all');
  const collections = getAllCollections();
  const isGlobalSearch = searchText.trim().length > 0;
  const isFavoritesView = selectedKind === 'favorites' && !isGlobalSearch;

  const visibleFilters = useMemo(() => {
    return BASE_KIND_FILTERS.filter(filter => {
      if (filter.id === 'all' || filter.id === 'favorites') return true;
      return collections.some(collection => collection.kind === filter.id);
    });
  }, [collections]);

  const globalPoseResults = useMemo(
    () => searchGlobalPoses(searchText, selectedKind, favoriteSet),
    [favoriteSet, searchText, selectedKind]
  );

  const favoritePoses = useMemo(() => {
    if (!isFavoritesView) return [];
    return getAllPoses().filter(
      pose => pose.status === 'published' && favoriteSet.has(pose.id)
    );
  }, [favoriteSet, isFavoritesView]);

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
      if (
        selectedKind !== 'all' &&
        selectedKind !== 'favorites' &&
        collection.kind !== selectedKind
      ) {
        return false;
      }
      if (!normalizedSearch) return true;
      const haystack = [collection.title, collection.subtitle, collection.kind, collection.id]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [collections, searchText, selectedKind]);

  const totalPoses = filteredCollections.reduce((sum, collection) => sum + collection.poseCount, 0);
  const bottomPad = Math.max(insets.bottom, 12) + 96;
  const freePoseLimit = getFreePoseLimit();
  const remainingFreePoses = Math.max(0, freePoseLimit - accessState.usedPoses.length);
  const subtitleText = isGlobalSearch
    ? `${globalPoseResults.length} MATCHING SILHOUETTES`
    : isFavoritesView
      ? `${favoritePoses.length} SAVED SILHOUETTES`
      : `${totalPoses} SILHOUETTE GUIDES`;

  const handleTogglePoseFavorite = (poseId: string) => {
    void toggleFavorite(poseId).then(nextFav => {
      void TrackingManager.studio.poseFavoriteToggle(poseId, nextFav, 'pose_collection');
    });
  };

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title="Pose Collections"
          subtitle={subtitleText}
          onBack={onBack}
        />

        {/* Machined Search Input */}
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
            placeholder="Search cafe, male, group, beach, couple..."
            placeholderTextColor={tokens.tertiary}
            style={[styles.searchInput, { color: tokens.text }]}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>

        {/* Horizontal Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterRow}
        >
          {visibleFilters.map(filter => {
            const selected = filter.id === selectedKind;
            const pillLabel =
              filter.id === 'favorites' && favoriteCount > 0
                ? `Saved (${favoriteCount})`
                : filter.label;
            return (
              <Pressable
                key={filter.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  setSelectedKind(filter.id);
                  void TrackingManager.studio.poseFilter(
                    filter.id === 'favorites' ? 'favorites' : 'kind',
                    filter.id
                  );
                }}
                style={({ pressed }) => [
                  styles.filterPill,
                  selected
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
                    styles.filterPillText,
                    {
                      color: selected ? tokens.onAccent : tokens.muted,
                      fontWeight: selected ? '800' : '600'
                    }
                  ]}
                >
                  {pillLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!accessState.isPremium ? (
          <Pressable
            accessibilityRole="button"
            disabled={!onOpenPaywall}
            onPress={() => onOpenPaywall?.()}
            style={({ pressed }) => [
              styles.allowanceBar,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              },
              pressed && styles.pressed
            ]}
          >
            <CrownLockIcon size={13} color={tokens.accentText} />
            <Text numberOfLines={1} style={[styles.allowanceText, { color: tokens.accentText }]}>
              {remainingFreePoses > 0
                ? `${remainingFreePoses} of ${freePoseLimit} free camera poses left · Browse all freely`
                : `Free camera pose limit reached · Unlock all ${totalPoses} poses`}
            </Text>
          </Pressable>
        ) : null}

        {isGlobalSearch || isFavoritesView ? (
          <FlatList
            key={isGlobalSearch ? 'global-pose-grid' : 'favorite-pose-grid'}
            data={isGlobalSearch ? globalPoseResults : favoritePoses}
            keyExtractor={item => item.id}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={[styles.listContent, { paddingBottom: bottomPad }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={[styles.empty, { color: tokens.muted }]}>
                {isFavoritesView
                  ? 'Tap the heart on any pose to save your go-to poses here.'
                  : 'No poses match your search.'}
              </Text>
            }
            renderItem={({ item, index }) => (
              <PoseSearchResultCard
                pose={item}
                collectionTitle={getCollectionTitle(item.collectionId ?? '')}
                isFavorite={isFavorite(item.id)}
                onToggleFavorite={() => handleTogglePoseFavorite(item.id)}
                isLocked={!UserManager.canUsePose(item.id)}
                onRepose={onReposePose ? () => onReposePose(item) : undefined}
                isReposeLocked={!UserManager.canUseAiRepose()}
                onPress={() => onOpenPose(item)}
                style={[styles.gridItem, index % 2 === 1 && styles.staggerOffset]}
              />
            )}
          />
        ) : (
          <FlatList
            key="collection-bezel-list"
            data={filteredCollections}
            keyExtractor={item => item.id}
            contentContainerStyle={[styles.collectionListContent, { paddingBottom: bottomPad }]}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: tokens.muted }]}>
                No collections match these filters.
              </Text>
            }
            renderItem={({ item }) => {
              const firstOutline = item.poses.find(p => p.overlayImage)?.overlayImage;
              return (
                <CollectionCard
                  title={item.title}
                  subtitle={item.subtitle}
                  poseCount={item.poseCount}
                  coverImage={item.coverImage}
                  outlineImage={firstOutline}
                  kindLabel={kindLabel(item.kind)}
                  onPress={() => onOpenCollection(item.id)}
                />
              );
            }}
          />
        )}

        {onSelectDockTab && onOpenCoachCamera ? (
          <FloatingBottomDock
            activeTab="poses"
            onSelectTab={onSelectDockTab}
            onPressShutter={onOpenCoachCamera}
          />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  searchWrap: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
    marginHorizontal: 16,
    marginTop: 4,
    paddingHorizontal: 14
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600'
  },
  filterScroll: {
    flexGrow: 0
  },
  filterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
    paddingBottom: 8,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  allowanceBar: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6,
    marginHorizontal: 16,
    paddingHorizontal: 11,
    paddingVertical: 7
  },
  allowanceText: {
    flex: 1,
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700'
  },
  filterPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  filterPillText: {
    fontSize: 12.5
  },
  collectionListContent: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 6
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 6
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
  empty: {
    fontSize: 14,
    fontWeight: '600',
    paddingTop: 40,
    textAlign: 'center'
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }]
  }
});
