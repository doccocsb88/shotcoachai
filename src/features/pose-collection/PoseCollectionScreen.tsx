import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MagnifyingGlass } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { FloatingBottomDock, type V3DockTab } from '../../components/v3/FloatingBottomDock';
import { SubHeader } from '../../components/v3/SubHeader';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { CollectionCard } from './components/CollectionCard';
import { PoseSearchResultCard } from './components/PoseSearchResultCard';
import {
  getAllCollections,
  getCollectionTitle,
  searchGlobalPoses
} from './poseLibrary';

interface Props {
  onBack: () => void;
  onOpenCollection: (collectionId: string) => void;
  onOpenPose: (pose: Pose) => void;
  onOpenCoachCamera?: () => void;
  onSelectDockTab?: (tab: V3DockTab) => void;
}

type CollectionKindFilter = 'all' | 'girl' | 'couple';

const KIND_FILTERS: Array<{ id: CollectionKindFilter; label: string }> = [
  { id: 'all', label: 'All Collections' },
  { id: 'girl', label: 'Solo' },
  { id: 'couple', label: 'Couple' }
];

function kindLabel(kind: string): string {
  if (kind === 'couple') return 'Couple';
  if (kind === 'girl') return 'Solo';
  return 'Mixed';
}

export function PoseCollectionScreen({
  onBack,
  onOpenCollection,
  onOpenPose,
  onOpenCoachCamera,
  onSelectDockTab
}: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();

  const [searchText, setSearchText] = useState('');
  const [selectedKind, setSelectedKind] = useState<CollectionKindFilter>('all');
  const collections = getAllCollections();
  const isGlobalSearch = searchText.trim().length > 0;

  const globalPoseResults = useMemo(
    () => searchGlobalPoses(searchText, selectedKind),
    [searchText, selectedKind]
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
      if (!normalizedSearch) return true;
      const haystack = [collection.title, collection.subtitle, collection.kind, collection.id]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [collections, searchText, selectedKind]);

  const totalPoses = filteredCollections.reduce((sum, collection) => sum + collection.poseCount, 0);
  const bottomPad = Math.max(insets.bottom, 12) + 96;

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
            placeholder="Search beach, street, couple, solo..."
            placeholderTextColor={tokens.tertiary}
            style={[styles.searchInput, { color: tokens.text }]}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>

        {/* Solo / Couple Filter Pills */}
        <View style={styles.filterRow}>
          {KIND_FILTERS.map(filter => {
            const selected = filter.id === selectedKind;
            return (
              <Pressable
                key={filter.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  setSelectedKind(filter.id);
                  void TrackingManager.studio.poseFilter('kind', filter.id);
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
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {isGlobalSearch ? (
          <FlatList
            key="global-pose-grid"
            data={globalPoseResults}
            keyExtractor={item => item.id}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={[styles.listContent, { paddingBottom: bottomPad }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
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
  filterRow: {
    flexDirection: 'row',
    gap: 7,
    paddingBottom: 8,
    paddingHorizontal: 16,
    paddingTop: 12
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
