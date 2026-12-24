import { useEffect, useMemo, useRef } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { BookmarkSimple, Prohibit } from 'phosphor-react-native';

import {
  getRecipeDisplayTitle,
  matchesRecipeFilterTab,
  type RecipeFilterTab
} from '../../../components/v3/recipeUiHelpers';
import { monoFont } from '../../../constants/theme';
import { useStudioThemeStore, useV3Theme } from '../../../core/store/studioThemeStore';
import { triggerControlHaptic } from '../../camera/cameraHaptics';
import { PhotoRecipe } from '../../../models/photoRecipe';
import { shouldUseLocalFilmEngine } from '../../../services/photo-recipes/localFilmRecipeService';
import { UserManager } from '../../../services/user/UserManager';
import { useRecipeSavedStore } from '../recipeSavedStore';

const ITEM_WIDTH = 74;
const ITEM_GAP = 8;
const ITEM_STRIDE = ITEM_WIDTH + ITEM_GAP;

interface Props {
  recipes: PhotoRecipe[];
  activeCategory: RecipeFilterTab;
  onSelectCategory: (cat: RecipeFilterTab) => void;
  activeRecipeId: string | null;
  isPremium: boolean;
  onSelectRecipe: (recipe: PhotoRecipe) => void;
  onClearRecipe?: () => void;
  darkSurface?: boolean;
}

/**
 * Compact category filter pills + horizontal 35mm filmstrip for live switching inside FilmStudio.
 */
export function FilmStudioStrip({
  recipes,
  activeCategory,
  onSelectCategory,
  activeRecipeId,
  isPremium: _isPremium,
  onSelectRecipe,
  onClearRecipe,
  darkSurface = false
}: Props) {
  const { tokens, showToast } = useV3Theme();
  const itemStride = ITEM_STRIDE;
  const textColor = darkSurface ? '#FFFFFF' : tokens.text;
  const mutedColor = darkSurface ? 'rgba(255, 255, 255, 0.7)' : tokens.muted;
  const chipBg = darkSurface ? 'rgba(255, 255, 255, 0.1)' : tokens.chipBg;
  const chipBorder = darkSurface ? 'rgba(255, 255, 255, 0.18)' : tokens.chipBorder;
  const cardBg = darkSurface ? 'rgba(255, 255, 255, 0.08)' : tokens.card;
  const cardBorder = darkSurface ? 'rgba(255, 255, 255, 0.18)' : tokens.cardBorder;
  const activeTextColor = darkSurface ? tokens.accent : tokens.accentText;
  const listRef = useRef<FlatList<PhotoRecipe>>(null);
  const didInitialScrollRef = useRef(false);

  const savedIds = useRecipeSavedStore(state => state.savedIds);
  const hydrateSaved = useRecipeSavedStore(state => state.hydrate);
  const toggleSaved = useRecipeSavedStore(state => state.toggleSaved);

  useEffect(() => {
    void hydrateSaved();
  }, [hydrateSaved]);

  const savedIdSet = useMemo(() => new Set(savedIds), [savedIds]);
  const savedCount = useMemo(
    () => recipes.filter(r => savedIdSet.has(r.id)).length,
    [recipes, savedIdSet]
  );

  const filterTabs = useMemo<Array<{ id: RecipeFilterTab; label: string }>>(
    () => [
      { id: 'all', label: `All ${recipes.length}` },
      { id: 'saved', label: savedCount > 0 ? `Saved ${savedCount}` : 'Saved' },
      { id: 'daylight', label: 'Daylight' },
      { id: 'portrait', label: 'Portrait' },
      { id: 'street', label: 'Street' },
      { id: 'night', label: 'Night' },
      { id: 'mono', label: 'B&W' }
    ],
    [recipes.length, savedCount]
  );

  const filteredRecipes = useMemo(
    () => recipes.filter(r => matchesRecipeFilterTab(r, activeCategory, savedIdSet)),
    [activeCategory, recipes, savedIdSet]
  );

  useEffect(() => {
    if (didInitialScrollRef.current) return;
    if (!activeRecipeId) {
      didInitialScrollRef.current = true;
      return;
    }
    const index = filteredRecipes.findIndex(r => r.id === activeRecipeId);
    if (index < 0) return;
    didInitialScrollRef.current = true;
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({
        index,
        viewPosition: 0.5,
        animated: false
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [activeRecipeId, filteredRecipes]);

  const isOriginal = activeRecipeId === null;
  const dividerColor = darkSurface ? 'rgba(255, 255, 255, 0.16)' : tokens.cardBorder;

  return (
    <View style={styles.root}>
      {/* Compact Category Filter Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {filterTabs.map(tab => {
          const active = activeCategory === tab.id;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onSelectCategory(tab.id)}
              style={({ pressed }) => [
                styles.filterPill,
                active
                  ? {
                      backgroundColor: tokens.accent,
                      borderColor: tokens.accent
                    }
                  : {
                      backgroundColor: chipBg,
                      borderColor: chipBorder
                    },
                pressed && styles.pressed
              ]}
            >
              <View style={styles.filterPillInner}>
                {tab.id === 'saved' ? (
                  <BookmarkSimple
                    size={11}
                    color={
                      active
                        ? tokens.onAccent
                        : savedCount > 0
                          ? darkSurface
                            ? '#FFFFFF'
                            : tokens.accentText
                          : mutedColor
                    }
                    weight={active || savedCount > 0 ? 'fill' : 'bold'}
                  />
                ) : null}
                <Text
                  style={[
                    styles.filterText,
                    {
                      color: active ? tokens.onAccent : mutedColor,
                      fontWeight: active ? '800' : '600'
                    }
                  ]}
                >
                  {tab.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Horizontal 35mm Filmstrip (or Empty Saved Prompt) */}
      {activeCategory === 'saved' && filteredRecipes.length === 0 ? (
        <View
          style={[
            styles.emptyStripCard,
            {
              backgroundColor: cardBg,
              borderColor: cardBorder
            }
          ]}
        >
          <View style={styles.emptyStripLeft}>
            <BookmarkSimple size={16} color={mutedColor} weight="bold" />
            <View style={styles.emptyStripCopy}>
              <Text numberOfLines={1} style={[styles.emptyStripTitle, { color: textColor }]}>
                No saved films yet
              </Text>
              <Text numberOfLines={1} style={[styles.emptyStripSub, { color: mutedColor }]}>
                {activeRecipeId
                  ? 'Tap Save Current or bookmark in Films'
                  : 'Bookmark films in Films or long-press any card'}
              </Text>
            </View>
          </View>
          {activeRecipeId ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                triggerControlHaptic(useStudioThemeStore.getState().prefHaptic);
                toggleSaved(activeRecipeId);
                showToast('Saved current film');
              }}
              style={({ pressed }) => [
                styles.saveCurrentBtn,
                { backgroundColor: tokens.accent },
                pressed && styles.pressed
              ]}
            >
              <Text style={[styles.saveCurrentText, { color: tokens.onAccent }]}>
                Save Current
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.stripRow}>
          {onClearRecipe ? (
            <View style={styles.originalSlotWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Original, no film look"
                accessibilityState={{ selected: isOriginal }}
                onPress={() => {
                  if (isOriginal) return;
                  triggerControlHaptic(useStudioThemeStore.getState().prefHaptic);
                  onClearRecipe();
                }}
                style={({ pressed }) => [
                  styles.cardWrap,
                  pressed && styles.cardPressed
                ]}
              >
                <View
                  style={[
                    styles.thumbBox,
                    styles.originalThumbBox,
                    {
                      backgroundColor: isOriginal ? tokens.accentSoft : cardBg,
                      borderColor: isOriginal ? tokens.accent : cardBorder,
                      borderWidth: isOriginal ? 2 : 1
                    }
                  ]}
                >
                  <Prohibit
                    size={24}
                    color={
                      isOriginal
                        ? darkSurface
                          ? tokens.accent
                          : tokens.accentText
                        : mutedColor
                    }
                    weight="bold"
                  />
                </View>

                <Text
                  numberOfLines={1}
                  style={[
                    styles.cardTitle,
                    {
                      color: isOriginal ? activeTextColor : textColor,
                      fontWeight: isOriginal ? '800' : '600'
                    }
                  ]}
                >
                  Original
                </Text>
              </Pressable>

              <View style={[styles.originalDivider, { backgroundColor: dividerColor }]} />
            </View>
          ) : null}

          <FlatList
            ref={listRef}
            horizontal
            style={styles.stripList}
            data={filteredRecipes}
            keyExtractor={item => item.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.stripContent,
              onClearRecipe && styles.stripContentWithOriginal
            ]}
            getItemLayout={(_, index) => ({
              length: itemStride,
              offset: itemStride * index,
              index
            })}
            onScrollToIndexFailed={({ index }) => {
              listRef.current?.scrollToOffset({
                offset: Math.max(0, index * itemStride),
                animated: false
              });
            }}
            renderItem={({ item }) => {
              const isActive = item.id === activeRecipeId;
              const isPro = UserManager.shouldShowRecipeProBadge(item.id, shouldUseLocalFilmEngine());
              const isSaved = savedIdSet.has(item.id);
              const title = getRecipeDisplayTitle(item);

              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  onPress={() => {
                    if (isActive) {
                      if (onClearRecipe) {
                        triggerControlHaptic(useStudioThemeStore.getState().prefHaptic);
                        onClearRecipe();
                      }
                      return;
                    }
                    triggerControlHaptic(useStudioThemeStore.getState().prefHaptic);
                    onSelectRecipe(item);
                  }}
                  onLongPress={() => {
                    triggerControlHaptic(useStudioThemeStore.getState().prefHaptic);
                    const nextSaved = toggleSaved(item.id);
                    showToast(nextSaved ? `Saved "${title}"` : `Removed "${title}" from Saved`);
                  }}
                  style={({ pressed }) => [
                    styles.cardWrap,
                    pressed && styles.cardPressed
                  ]}
                >
                  <View
                    style={[
                      styles.thumbBox,
                      {
                        backgroundColor: cardBg,
                        borderColor: isActive ? tokens.accent : cardBorder,
                        borderWidth: isActive ? 2 : 1
                      }
                    ]}
                  >
                    {item.thumbnail ? (
                      <Image
                        source={item.thumbnail}
                        style={styles.thumbImage}
                        resizeMode="cover"
                      />
                    ) : null}

                    {isSaved ? (
                      <View style={styles.savedDot}>
                        <BookmarkSimple size={10} color={tokens.accent} weight="fill" />
                      </View>
                    ) : null}

                    {isPro ? (
                      <View
                        style={[
                          styles.proPill,
                          {
                            backgroundColor: 'rgba(12, 16, 24, 0.78)',
                            borderColor: tokens.accentBorder
                          }
                        ]}
                      >
                        <Text style={styles.proPillText}>PRO</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text
                    numberOfLines={1}
                    style={[
                      styles.cardTitle,
                      {
                        color: isActive ? activeTextColor : textColor,
                        fontWeight: isActive ? '800' : '600'
                      }
                    ]}
                  >
                    {title}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 8,
    paddingTop: 4
  },
  filterRow: {
    gap: 6,
    paddingHorizontal: 16
  },
  filterPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 28,
    paddingHorizontal: 11,
    paddingVertical: 3
  },
  filterPillInner: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4
  },
  filterText: {
    fontSize: 11.5
  },
  emptyStripCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    marginHorizontal: 16,
    minHeight: 92,
    paddingHorizontal: 12
  },
  emptyStripLeft: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minWidth: 0
  },
  emptyStripCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0
  },
  emptyStripTitle: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  emptyStripSub: {
    fontSize: 11
  },
  saveCurrentBtn: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  saveCurrentText: {
    fontSize: 11.5,
    fontWeight: '800'
  },
  stripRow: {
    alignItems: 'flex-start',
    flexDirection: 'row'
  },
  stripList: {
    flex: 1
  },
  originalSlotWrap: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    paddingLeft: 16
  },
  originalThumbBox: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  originalDivider: {
    height: 52,
    marginTop: 10,
    width: 1
  },
  stripContent: {
    gap: ITEM_GAP,
    paddingHorizontal: 16,
    paddingBottom: 2
  },
  stripContentWithOriginal: {
    paddingLeft: 8,
    paddingRight: 16
  },
  cardWrap: {
    alignItems: 'center',
    gap: 5,
    width: ITEM_WIDTH
  },
  thumbBox: {
    borderCurve: 'continuous',
    borderRadius: 12,
    height: 72,
    overflow: 'hidden',
    position: 'relative',
    width: ITEM_WIDTH
  },
  thumbImage: {
    height: '100%',
    width: '100%'
  },
  savedDot: {
    alignItems: 'center',
    backgroundColor: 'rgba(12, 16, 24, 0.72)',
    borderRadius: 9,
    height: 18,
    justifyContent: 'center',
    left: 4,
    position: 'absolute',
    top: 4,
    width: 18
  },
  proPill: {
    borderRadius: 5,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 1,
    position: 'absolute',
    right: 4,
    top: 4
  },
  proPillText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 8.5,
    fontWeight: '800'
  },
  cardTitle: {
    fontSize: 10.5,
    letterSpacing: -0.1,
    textAlign: 'center',
    width: ITEM_WIDTH
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }]
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }]
  }
});
