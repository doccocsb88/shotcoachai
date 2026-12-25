import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  ListRenderItem,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookmarkSimple, Check, UserFocus } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { SubHeader } from '../../components/v3/SubHeader';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { Pose } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { type UserAccessState, UserManager } from '../../services/user/UserManager';
import { PoseCard } from './components/PoseCard';
import { formatCollectionSubtitle, usePoseCatalog } from './poseCollectionCatalog';
import { prefetchCollectionPoses } from './poseImageCache';
import { usePoseSavedStore } from './poseSavedStore';

interface Props {
  collectionId: string;
  initialPoseId?: string | null;
  onInitialPoseHandled?: () => void;
  onBack: () => void;
  onOpenPose: (pose: Pose) => void;
}

type QuickChipId =
  | 'all'
  | 'standing'
  | 'sitting'
  | 'walking'
  | 'leaning'
  | 'full_body'
  | 'easy';

interface QuickChipDef {
  id: QuickChipId;
  label: string;
  match: (pose: Pose) => boolean;
}

const PROGRESSIVE_CHIP_MIN_POSES = 12;

const QUICK_CHIP_DEFS: QuickChipDef[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'standing', label: 'Standing', match: pose => pose.bodyPosition === 'standing' },
  { id: 'sitting', label: 'Sitting', match: pose => pose.bodyPosition === 'sitting' },
  { id: 'walking', label: 'Walking', match: pose => pose.bodyPosition === 'walking' },
  { id: 'leaning', label: 'Leaning', match: pose => pose.bodyPosition === 'leaning' },
  { id: 'full_body', label: 'Full Body', match: pose => pose.framing === 'full_body' },
  { id: 'easy', label: 'Easy', match: pose => pose.difficulty === 'easy' }
];

export function PoseCollectionDetailScreen({
  collectionId,
  initialPoseId,
  onInitialPoseHandled,
  onBack,
  onOpenPose
}: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, controlShadow } = useV3Theme();
  const { collections } = usePoseCatalog();
  const collection = useMemo(
    () => collections.find(entry => entry.id === collectionId),
    [collectionId, collections]
  );
  const listRef = useRef<FlatList<Pose>>(null);

  const savedIds = usePoseSavedStore(state => state.savedIds);
  const showGuides = usePoseSavedStore(state => state.showGuides);
  const hydrateSaved = usePoseSavedStore(state => state.hydrate);
  const toggleSaved = usePoseSavedStore(state => state.toggleSaved);
  const toggleShowGuides = usePoseSavedStore(state => state.toggleShowGuides);

  const [selectedChip, setSelectedChip] = useState<QuickChipId>('all');
  const [highlightedPoseId, setHighlightedPoseId] = useState<string | null>(
    initialPoseId ?? null
  );
  const [, setAccessState] = useState<UserAccessState>(() => UserManager.getState());

  useEffect(() => UserManager.subscribe(setAccessState), []);

  useEffect(() => {
    void hydrateSaved();
  }, [hydrateSaved]);

  useEffect(() => {
    setSelectedChip('all');
  }, [collectionId]);

  useEffect(() => {
    if (!collection) return;
    void prefetchCollectionPoses(collection.poses);
  }, [collection]);

  const availableChips = useMemo(() => {
    if (!collection || collection.poses.length < PROGRESSIVE_CHIP_MIN_POSES) {
      return [];
    }
    return QUICK_CHIP_DEFS.filter(
      chip => chip.id === 'all' || collection.poses.some(chip.match)
    );
  }, [collection]);

  const showQuickChips = availableChips.length > 2;

  const poses = useMemo(() => {
    if (!collection) return [];
    if (!showQuickChips || selectedChip === 'all') {
      return collection.poses;
    }
    const activeDef = QUICK_CHIP_DEFS.find(chip => chip.id === selectedChip);
    return activeDef ? collection.poses.filter(activeDef.match) : collection.poses;
  }, [collection, selectedChip, showQuickChips]);

  const poseIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!collection) return map;
    collection.poses.forEach((pose, idx) => {
      map.set(pose.id, idx);
    });
    return map;
  }, [collection]);

  const isSaved = collection ? savedIds.includes(collection.id) : false;
  const hasActiveChip = showQuickChips && selectedChip !== 'all';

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

  const handleToggleSaved = useCallback(() => {
    if (!collection) return;
    toggleSaved(collection.id);
  }, [collection, toggleSaved]);

  const handleToggleGuides = useCallback(() => {
    const next = !showGuides;
    toggleShowGuides();
    void TrackingManager.studio.poseFilter('outlines', next ? 'on' : 'off');
  }, [showGuides, toggleShowGuides]);

  const handleSelectChip = useCallback((chipId: QuickChipId) => {
    setSelectedChip(chipId);
    void TrackingManager.studio.poseFilter('quick_filter', chipId);
  }, []);

  const handleResetFilter = useCallback(() => {
    setSelectedChip('all');
  }, []);

  const handleOpenPose = useCallback(
    (pose: Pose) => {
      setHighlightedPoseId(null);
      onOpenPose(pose);
    },
    [onOpenPose]
  );

  const renderPoseItem = useCallback<ListRenderItem<Pose>>(
    ({ item }) => (
      <PoseCard
        pose={item}
        showOutline={showGuides}
        isHighlighted={item.id === highlightedPoseId}
        isLocked={UserManager.shouldShowPoseProBadge(poseIndexMap.get(item.id))}
        onPress={() => handleOpenPose(item)}
        style={styles.gridItem}
      />
    ),
    [handleOpenPose, highlightedPoseId, poseIndexMap, showGuides]
  );

  if (!collection) {
    return (
      <Screen scroll={false}>
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          <SubHeader title={t('poses.collectionsTab')} onBack={onBack} />
          <Text style={[styles.emptyText, { color: tokens.muted }]}>
            {t('poses.collectionNotFound')}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        {/* Unified Sticky Chrome */}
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
            title={collection.title}
            subtitle={formatCollectionSubtitle(poses.length, collection.subtitle).toUpperCase()}
            onBack={onBack}
            rightSlot={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isSaved ? `Remove ${collection.title} from saved` : `Save ${collection.title}`
                }
                accessibilityState={{ selected: isSaved }}
                onPress={handleToggleSaved}
                style={({ pressed }) => [
                  styles.bookmarkBtn,
                  isSaved
                    ? {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accentBorder
                      }
                    : {
                        backgroundColor: tokens.card,
                        borderColor: tokens.cardBorder
                      },
                  !isSaved && controlShadow,
                  pressed && styles.pressed
                ]}
              >
                <BookmarkSimple
                  size={18}
                  color={isSaved ? tokens.accentText : tokens.text}
                  weight={isSaved ? 'fill' : 'bold'}
                />
              </Pressable>
            }
          />

          {/* Progressive Disclosure Quick Chips (only for collections >= 12 poses) */}
          {showQuickChips ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {availableChips.map(chip => {
                const selected = chip.id === selectedChip;
                return (
                  <Pressable
                    key={chip.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by ${chip.label}`}
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectChip(chip.id)}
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
                        {chip.id === 'all'
                          ? t('common.all')
                          : chip.id === 'standing'
                            ? t('poses.posStanding')
                            : chip.id === 'sitting'
                              ? t('poses.posSitting')
                              : chip.id === 'walking'
                                ? t('poses.posWalking')
                                : chip.id === 'leaning'
                                  ? t('poses.posLeaning')
                                  : chip.id === 'full_body'
                                    ? t('poses.frameFullBody')
                                    : t('poses.diffEasy')}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Compact Status + Guides Toggle Strip */}
          <View style={styles.statusStrip}>
            <Text
              accessibilityLiveRegion="polite"
              numberOfLines={1}
              style={[styles.statusText, { color: tokens.muted }]}
            >
              {hasActiveChip
                ? `${poses.length}/${collection.poses.length} filtered`
                : 'Tap any pose to shoot'}
            </Text>

            <View style={styles.statusActions}>
              {hasActiveChip ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reset active filter"
                  hitSlop={6}
                  onPress={handleResetFilter}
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
                  {showGuides ? 'Guides: On' : 'Guides: Off'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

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
          windowSize={7}
          maxToRenderPerBatch={8}
          initialNumToRender={8}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            listRef.current?.scrollToOffset({
              animated: true,
              offset: averageItemLength * Math.floor(index / 2)
            });
          }}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={[styles.emptyText, { color: tokens.muted }]}>
                {t('poses.noMatchFilter')}
              </Text>
              {hasActiveChip ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('poses.showAllPoses')}
                  onPress={handleResetFilter}
                  style={({ pressed }) => [
                    styles.emptyCta,
                    { backgroundColor: tokens.accent },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.emptyCtaText, { color: tokens.onAccent }]}>
                    {t('poses.showAllPoses')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          }
          renderItem={renderPoseItem}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  stickyChrome: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 10,
    zIndex: 10
  },
  bookmarkBtn: {
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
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
  statusText: {
    flex: 1,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '700'
  },
  statusActions: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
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
  grid: {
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
  emptyWrap: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 48
  },
  emptyText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center'
  },
  emptyCta: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 20
  },
  emptyCtaText: {
    fontSize: 13,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.78
  }
});
