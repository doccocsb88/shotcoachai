import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Images } from 'phosphor-react-native';

import { SegmentedSwitch } from '../../components/common/SegmentedSwitch';
import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { FloatingBottomDock, type V3DockTab } from '../../components/v3/FloatingBottomDock';
import { getRecipeStockLabel } from '../../components/v3/recipeUiHelpers';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { AnalysisResult, FlowType, getFlowType } from '../../models/analysis';
import { getPhotoAiTool, PhotoAiToolId } from '../../models/photoAiTool';
import { getPhotoRecipe } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';

interface Props {
  onBack: () => void;
  onOpenResult: (result: AnalysisResult) => void;
  onOpenCoachCamera?: () => void;
  onSelectDockTab?: (tab: V3DockTab) => void;
}

const COLUMN_COUNT = 3;
const GRID_SPACING = 8;
const GRID_PADDING = 16;

function getHistoryCardTag(item: AnalysisResult): string {
  const flow = getFlowType(item);
  const rawId = item.sourceAnalysisId ?? item.analysisId;
  if (flow === 'photoRecipe' && rawId.startsWith('recipe:')) {
    const recId = rawId.split(':')[1];
    const rec = recId ? getPhotoRecipe(recId) : undefined;
    if (rec) return getRecipeStockLabel(rec).toUpperCase();
    return 'FILM STOCK';
  }
  if (flow === 'editingTool' && rawId.startsWith('direct:')) {
    const toolId = rawId.split(':')[1] as PhotoAiToolId | undefined;
    if (toolId) return getPhotoAiTool(toolId).shortTitle.toUpperCase();
    return 'DARKROOM';
  }
  const score =
    item.coachAnalysisV2?.scores?.overall_aesthetic_score ??
    item.productionAnalysis?.scores?.overall_aesthetic_score;
  if (typeof score === 'number' && Number.isFinite(score)) {
    const pct = score <= 10 ? Math.round(score * 10) : Math.round(score);
    return `${pct} PTS`;
  }
  return 'AI COACH';
}

export function HistoryScreen({
  onBack,
  onOpenResult,
  onOpenCoachCamera,
  onSelectDockTab
}: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { tokens, showToast } = useV3Theme();

  const recentResults = useAnalysisStore(state => state.recentResults);
  const removeRecentResult = useAnalysisStore(state => state.removeRecentResult);

  const [activeTab, setActiveTab] = useState<FlowType>('aiCoach');
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const cardWidth = Math.floor(
    (width - GRID_PADDING * 2 - GRID_SPACING * (COLUMN_COUNT - 1)) / COLUMN_COUNT
  );

  const filteredResults = useMemo(() => {
    return recentResults.filter(r => getFlowType(r) === activeTab);
  }, [recentResults, activeTab]);

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleEditMode = useCallback(() => {
    if (isEditMode) {
      setIsEditMode(false);
      setSelectedIds(new Set());
    } else {
      setIsEditMode(true);
    }
  }, [isEditMode]);

  const confirmDelete = useCallback(() => {
    const count = selectedIds.size;
    Alert.alert(
      'Delete selected items?',
      `Are you sure you want to delete ${count} item${count === 1 ? '' : 's'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            selectedIds.forEach(id => {
              void removeRecentResult(id);
            });
            void TrackingManager.history.itemsDeleted(count);
            setIsEditMode(false);
            setSelectedIds(new Set());
            showToast(`Deleted ${count} item${count === 1 ? '' : 's'}`);
          }
        }
      ]
    );
  }, [selectedIds, removeRecentResult, showToast]);

  const dockClearance = Math.max(insets.bottom, 12) + 98;

  return (
    <Screen scroll={false}>
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title="Saved Studio"
          subtitle="RECENT CAPTURES & EDITS"
          onBack={onBack}
          rightSlot={
            filteredResults.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleToggleEditMode}
                style={({ pressed }) => [
                  styles.selectPill,
                  {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accentBorder
                  },
                  pressed && styles.pressed
                ]}
              >
                <Text style={[styles.selectPillText, { color: tokens.accentText }]}>
                  {isEditMode ? 'Done' : 'Select'}
                </Text>
              </Pressable>
            ) : undefined
          }
        />

        {/* 3 Category Segmented Tabs */}
        <View style={styles.tabWrap}>
          <SegmentedSwitch<FlowType>
            value={activeTab}
            options={[
              { value: 'aiCoach', label: 'AI Coach' },
              { value: 'editingTool', label: 'Darkroom' },
              { value: 'photoRecipe', label: 'Films' }
            ]}
            onChange={next => {
              setActiveTab(next);
              void TrackingManager.history.tabSwitch(next);
              if (isEditMode) {
                setIsEditMode(false);
                setSelectedIds(new Set());
              }
            }}
          />
        </View>

        {/* Body: Composed Empty State or 3-Col Grid */}
        <View style={styles.bodyWrap}>
          {filteredResults.length === 0 ? (
            <View style={[styles.emptyOuter, { paddingBottom: dockClearance }]}>
              <DoubleBezel coreStyle={styles.emptyCore}>
                <View
                  style={[
                    styles.emptyIconBox,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  ]}
                >
                  <Images size={22} color={tokens.accentText} weight="bold" />
                </View>

                <Text style={[styles.emptyTitle, { color: tokens.text }]}>
                  Your darkroom roll is empty
                </Text>

                <Text style={[styles.emptyBody, { color: tokens.muted }]}>
                  Coached captures, 1-tap retouches, and analog film edits are automatically
                  archived here for non-destructive re-export.
                </Text>

                {onOpenCoachCamera ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={onOpenCoachCamera}
                    style={({ pressed }) => [
                      styles.emptyCta,
                      { backgroundColor: tokens.accent },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={[styles.emptyCtaText, { color: tokens.onAccent }]}>
                      Take First Coached Shot →
                    </Text>
                  </Pressable>
                ) : null}
              </DoubleBezel>
            </View>
          ) : (
            <FlatList
              data={filteredResults}
              keyExtractor={item => item.analysisId}
              numColumns={COLUMN_COUNT}
              contentContainerStyle={[
                styles.list,
                { paddingBottom: dockClearance + (isEditMode ? 54 : 0) }
              ]}
              columnWrapperStyle={styles.columnWrapper}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <HistoryGridItem
                  item={item}
                  cardWidth={cardWidth}
                  borderColor={tokens.cardBorder}
                  accent={tokens.accent}
                  onAccent={tokens.onAccent}
                  isEditMode={isEditMode}
                  isSelected={selectedIds.has(item.analysisId)}
                  onToggleSelection={() => toggleSelection(item.analysisId)}
                  onOpen={() => onOpenResult(item)}
                />
              )}
            />
          )}
        </View>

        {/* Delete Selected Bar */}
        {isEditMode && selectedIds.size > 0 ? (
          <View style={[styles.deleteBarWrap, { bottom: dockClearance - 6 }]}>
            <Pressable
              accessibilityRole="button"
              onPress={confirmDelete}
              style={({ pressed }) => [
                styles.deleteBtn,
                { backgroundColor: tokens.danger },
                pressed && styles.pressed
              ]}
            >
              <Text style={styles.deleteBtnText}>
                Delete Selected ({selectedIds.size})
              </Text>
            </Pressable>
          </View>
        ) : null}

        {onSelectDockTab && onOpenCoachCamera ? (
          <FloatingBottomDock
            activeTab="saved"
            onSelectTab={onSelectDockTab}
            onPressShutter={onOpenCoachCamera}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function HistoryGridItem({
  item,
  cardWidth,
  borderColor,
  accent,
  onAccent,
  isEditMode,
  isSelected,
  onToggleSelection,
  onOpen
}: {
  item: AnalysisResult;
  cardWidth: number;
  borderColor: string;
  accent: string;
  onAccent: string;
  isEditMode: boolean;
  isSelected: boolean;
  onToggleSelection: () => void;
  onOpen: () => void;
}) {
  const thumbnailUri = item.generatedImageUri ?? item.originalImageUri;
  const tag = getHistoryCardTag(item);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={isEditMode ? onToggleSelection : onOpen}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor,
          height: Math.round(cardWidth / 0.78),
          width: cardWidth
        },
        pressed && styles.pressed
      ]}
    >
      <Image source={{ uri: thumbnailUri }} style={styles.cardImage} resizeMode="cover" />

      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.82)']}
        locations={[0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      {isEditMode ? (
        <View
          style={[
            styles.selectionCircle,
            isSelected
              ? { backgroundColor: accent, borderColor: accent }
              : styles.selectionCircleIdle
          ]}
        >
          {isSelected ? <Check size={12} color={onAccent} weight="bold" /> : null}
        </View>
      ) : null}

      <Text numberOfLines={1} style={styles.cardTag}>
        {tag}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative'
  },
  selectPill: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  selectPillText: {
    fontSize: 12,
    fontWeight: '800'
  },
  tabWrap: {
    paddingBottom: 8,
    paddingHorizontal: GRID_PADDING,
    paddingTop: 4
  },
  bodyWrap: {
    flex: 1
  },
  emptyOuter: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: GRID_PADDING
  },
  emptyCore: {
    alignItems: 'center',
    gap: 12,
    padding: 24
  },
  emptyIconBox: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48
  },
  emptyTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center'
  },
  emptyBody: {
    fontSize: 12.5,
    lineHeight: 18.5,
    textAlign: 'center'
  },
  emptyCta: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    marginTop: 4,
    minHeight: 42,
    paddingHorizontal: 20
  },
  emptyCtaText: {
    fontSize: 12.5,
    fontWeight: '800'
  },
  list: {
    paddingHorizontal: GRID_PADDING,
    paddingTop: 6
  },
  columnWrapper: {
    gap: GRID_SPACING,
    marginBottom: GRID_SPACING
  },
  card: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: 7,
    position: 'relative'
  },
  cardImage: {
    ...StyleSheet.absoluteFillObject,
    height: '100%',
    width: '100%'
  },
  selectionCircle: {
    alignItems: 'center',
    borderRadius: 11,
    borderWidth: 1.5,
    height: 22,
    justifyContent: 'center',
    position: 'absolute',
    right: 7,
    top: 7,
    width: 22,
    zIndex: 2
  },
  selectionCircleIdle: {
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderColor: 'rgba(255,255,255,0.6)'
  },
  cardTag: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    zIndex: 1
  },
  deleteBarWrap: {
    left: GRID_PADDING,
    position: 'absolute',
    right: GRID_PADDING,
    zIndex: 25
  },
  deleteBtn: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 44
  },
  deleteBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }]
  }
});
