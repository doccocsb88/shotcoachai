import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Funnel, MagnifyingGlass, Sparkle } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { CollectionCard } from './components/CollectionCard';
import {
  CollectionKindFilter,
  countActiveCollectionFilters,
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
  type HydratedPoseCollection,
  usePoseCatalog
} from './poseCollectionCatalog';

interface Props {
  onBack?: () => void;
  hasBottomDock?: boolean;
  onOpenCollection: (collectionId: string) => void;
  onOpenPose: (pose: Pose) => void;
  onOpenPoseReferenceCamera?: () => void;
}

const PREFERRED_KIND_ORDER = ['travel', 'cafe', 'night', 'indoor', 'men', 'seasonal', 'girl', 'couple'];

export function PoseCollectionScreen({
  onBack,
  hasBottomDock = false,
  onOpenCollection,
  onOpenPose,
  onOpenPoseReferenceCamera
}: Props) {
  const poseGridRef = useRef<FlatList<Pose>>(null);
  const collectionListRef = useRef<FlatList<HydratedPoseCollection>>(null);
  useScrollToTop(poseGridRef);
  useScrollToTop(collectionListRef);
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();

  const [searchText, setSearchText] = useState('');
  const [selectedKind, setSelectedKind] = useState<CollectionKindFilter>('all');
  const [selectedScene, setSelectedScene] = useState<string>('all');
  const [filtersVisible, setFiltersVisible] = useState(false);
  const { collections, kindLabels, isRefreshing, refresh } = usePoseCatalog();
  const isGlobalSearch = searchText.trim().length > 0;
  const activeFilterCount = countActiveCollectionFilters(selectedKind, selectedScene);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  const kindFilters = useMemo<KindFilterOption[]>(() => {
    const presentKinds = new Set<string>();
    for (const collection of collections) {
      if (collection.kind) {
        presentKinds.add(collection.kind);
      }
    }

    const ordered: KindFilterOption[] = [{ id: 'all', label: 'All Collections' }];
    for (const kind of PREFERRED_KIND_ORDER) {
      if (presentKinds.has(kind)) {
        ordered.push({ id: kind, label: formatPoseKindLabel(kind, kindLabels) });
        presentKinds.delete(kind);
      }
    }

    const hasOther = presentKinds.delete('other');
    const customKinds = Array.from(presentKinds).sort((a, b) => a.localeCompare(b));
    for (const kind of customKinds) {
      ordered.push({ id: kind, label: formatPoseKindLabel(kind, kindLabels) });
    }
    if (hasOther) {
      ordered.push({ id: 'other', label: formatPoseKindLabel('other', kindLabels) });
    }
    return ordered;
  }, [collections, kindLabels]);

  useEffect(() => {
    if (selectedKind === 'all') return;
    const stillExists = kindFilters.some(filter => filter.id === selectedKind);
    if (!stillExists) {
      setSelectedKind('all');
    }
  }, [kindFilters, selectedKind]);

  const clearAllFilters = () => {
    setSelectedKind('all');
    setSelectedScene('all');
  };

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

    return [{ id: 'all', label: 'All Scenes' }, ...sorted];
  }, [collections, selectedKind]);

  useEffect(() => {
    if (selectedScene === 'all') return;
    const stillExists = sceneFilters.some(scene => scene.id === selectedScene);
    if (!stillExists) {
      setSelectedScene('all');
    }
  }, [sceneFilters, selectedScene]);

  const globalPoseResults = useMemo(
    () => searchGlobalPoses(searchText, selectedKind, selectedScene),
    [collections, searchText, selectedKind, selectedScene]
  );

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
      if (selectedKind !== 'all' && collection.kind !== selectedKind) return false;
      if (
        selectedScene !== 'all' &&
        getCollectionSceneLabel(collection.subtitle).toLowerCase() !== selectedScene
      ) {
        return false;
      }
      if (!normalizedSearch) return true;
      const haystack = [collection.title, collection.subtitle, collection.kind, collection.id]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [collections, searchText, selectedKind, selectedScene]);

  const totalPoses = filteredCollections.reduce((sum, collection) => sum + collection.poseCount, 0);
  const bottomPad = hasBottomDock
    ? Math.max(insets.bottom, 12) + 96
    : Math.max(insets.bottom, 16) + 24;

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title="Pose Collections"
          subtitle={
            isGlobalSearch
              ? `${globalPoseResults.length} MATCHING SILHOUETTES`
              : `${totalPoses} SILHOUETTE GUIDES`
          }
          onBack={onBack}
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
              placeholder="Search café, night, men, christmas, park..."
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

        {isGlobalSearch ? (
          <FlatList
            ref={poseGridRef}
            key="global-pose-grid"
            data={globalPoseResults}
            keyExtractor={item => item.id}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={[styles.listContent, { paddingBottom: bottomPad }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              onOpenPoseReferenceCamera ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Match poses to your scene with AI camera"
                  onPress={onOpenPoseReferenceCamera}
                  style={({ pressed }) => [
                    styles.referenceBanner,
                    { backgroundColor: tokens.accent },
                    cardShadow,
                    pressed && styles.pressed
                  ]}
                >
                  <View style={styles.referenceBannerBody}>
                    <View style={styles.referenceBadge}>
                      <Sparkle size={12} color={tokens.onAccent} weight="fill" />
                      <Text style={[styles.referenceBadgeText, { color: tokens.onAccent }]}>
                        AI SCENE MATCH
                      </Text>
                    </View>
                    <Text style={[styles.referenceTitle, { color: tokens.onAccent }]}>
                      Match Poses to Your Scene
                    </Text>
                    <Text style={[styles.referenceSubtitle, { color: tokens.onAccent }]}>
                      Snap your spot to get the best silhouette guides
                    </Text>
                  </View>

                  <View style={[styles.referenceCtaCircle, { backgroundColor: tokens.onAccent }]}>
                    <Camera size={20} color={tokens.accent} weight="bold" />
                  </View>
                </Pressable>
              ) : null
            }
            ListEmptyComponent={
              <Text style={[styles.empty, { color: tokens.muted }]}>
                No poses match your search.
              </Text>
            }
            renderItem={({ item, index }) => (
              <PoseSearchResultCard
                pose={item}
                collectionTitle={getCollectionTitle(item.collectionId ?? '')}
                onPress={() => onOpenPose(item)}
                style={[styles.gridItem, index % 2 === 1 && styles.staggerOffset]}
              />
            )}
          />
        ) : (
          <FlatList
            ref={collectionListRef}
            key="collection-bezel-list"
            data={filteredCollections}
            keyExtractor={item => item.id}
            contentContainerStyle={[styles.collectionListContent, { paddingBottom: bottomPad }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => {
                  void refresh(true);
                }}
                tintColor={tokens.accent}
              />
            }
            ListHeaderComponent={
              onOpenPoseReferenceCamera ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Match poses to your scene with AI camera"
                  onPress={onOpenPoseReferenceCamera}
                  style={({ pressed }) => [
                    styles.referenceBanner,
                    { backgroundColor: tokens.accent },
                    cardShadow,
                    pressed && styles.pressed
                  ]}
                >
                  <View style={styles.referenceBannerBody}>
                    <View style={styles.referenceBadge}>
                      <Sparkle size={12} color={tokens.onAccent} weight="fill" />
                      <Text style={[styles.referenceBadgeText, { color: tokens.onAccent }]}>
                        AI SCENE MATCH
                      </Text>
                    </View>
                    <Text style={[styles.referenceTitle, { color: tokens.onAccent }]}>
                      Match Poses to Your Scene
                    </Text>
                    <Text style={[styles.referenceSubtitle, { color: tokens.onAccent }]}>
                      Snap your spot to get the best silhouette guides
                    </Text>
                  </View>

                  <View style={[styles.referenceCtaCircle, { backgroundColor: tokens.onAccent }]}>
                    <Camera size={20} color={tokens.accent} weight="bold" />
                  </View>
                </Pressable>
              ) : null
            }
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
                  kindLabel={formatPoseKindLabel(item.kind, kindLabels)}
                  onPress={() => onOpenCollection(item.id)}
                />
              );
            }}
          />
        )}
      </View>

      <PoseCatalogFiltersSheet
        visible={filtersVisible}
        kindFilters={kindFilters}
        selectedKind={selectedKind}
        sceneFilters={sceneFilters}
        selectedScene={selectedScene}
        onClose={() => setFiltersVisible(false)}
        onSelectKind={kind => {
          setSelectedKind(kind);
          void TrackingManager.studio.poseFilter('kind', kind);
        }}
        onSelectScene={sceneId => {
          setSelectedScene(sceneId);
          void TrackingManager.studio.poseFilter('location', sceneId);
        }}
        onClearAll={clearAllFilters}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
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
  collectionListContent: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  listContent: {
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
  referenceBanner: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 20,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    padding: 15
  },
  referenceBannerBody: {
    flex: 1,
    gap: 3,
    minWidth: 0
  },
  referenceBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.20)',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 4,
    marginBottom: 2,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  referenceBadgeText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  referenceTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  referenceSubtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    opacity: 0.9
  },
  referenceCtaCircle: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44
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
