import * as Haptics from 'expo-haptics';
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
import { SlidersHorizontal } from 'phosphor-react-native';

import {
  getRecipeDisplayTitle,
  matchesRecipeFilterTab,
  type RecipeFilterTab
} from '../../../components/v3/recipeUiHelpers';
import { monoFont } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { PhotoRecipe } from '../../../models/photoRecipe';
import { isPremiumRecipe } from '../../../services/photo-recipes/photoRecipeLibrary';

const ITEM_WIDTH = 74;
const ITEM_GAP = 8;
const ITEM_STRIDE = ITEM_WIDTH + ITEM_GAP;

const COMPACT_ITEM_WIDTH = 52;
const COMPACT_ITEM_GAP = 6;
const COMPACT_ITEM_STRIDE = COMPACT_ITEM_WIDTH + COMPACT_ITEM_GAP;

interface Props {
  recipes: PhotoRecipe[];
  activeCategory: RecipeFilterTab;
  onSelectCategory: (cat: RecipeFilterTab) => void;
  activeRecipeId: string;
  isPremium: boolean;
  showIntensitySlider: boolean;
  onSelectRecipe: (recipe: PhotoRecipe) => void;
  onToggleIntensity: () => void;
  darkSurface?: boolean;
  compact?: boolean;
}

/**
 * Compact category filter pills + horizontal 35mm filmstrip for live switching inside FilmStudio.
 */
export function FilmStudioStrip({
  recipes,
  activeCategory,
  onSelectCategory,
  activeRecipeId,
  isPremium,
  showIntensitySlider,
  onSelectRecipe,
  onToggleIntensity,
  darkSurface = false,
  compact = false
}: Props) {
  const { tokens } = useV3Theme();
  const itemStride = compact ? COMPACT_ITEM_STRIDE : ITEM_STRIDE;
  const textColor = darkSurface ? '#FFFFFF' : tokens.text;
  const mutedColor = darkSurface ? 'rgba(255, 255, 255, 0.7)' : tokens.muted;
  const chipBg = darkSurface ? 'rgba(255, 255, 255, 0.1)' : tokens.chipBg;
  const chipBorder = darkSurface ? 'rgba(255, 255, 255, 0.18)' : tokens.chipBorder;
  const cardBg = darkSurface ? 'rgba(255, 255, 255, 0.08)' : tokens.card;
  const cardBorder = darkSurface ? 'rgba(255, 255, 255, 0.18)' : tokens.cardBorder;
  const activeTextColor = darkSurface ? '#93C5FD' : tokens.accentText;
  const listRef = useRef<FlatList<PhotoRecipe>>(null);
  const didInitialScrollRef = useRef(false);

  const filterTabs = useMemo<Array<{ id: RecipeFilterTab; label: string }>>(
    () => [
      { id: 'all', label: `All ${recipes.length}` },
      { id: 'daylight', label: 'Daylight' },
      { id: 'portrait', label: 'Portrait' },
      { id: 'street', label: 'Street' },
      { id: 'night', label: 'Night' },
      { id: 'mono', label: 'B&W' }
    ],
    [recipes.length]
  );

  const filteredRecipes = useMemo(
    () => recipes.filter(r => matchesRecipeFilterTab(r, activeCategory)),
    [activeCategory, recipes]
  );

  useEffect(() => {
    if (didInitialScrollRef.current) return;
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

  return (
    <View style={[styles.root, compact && styles.rootCompact]}>
      {/* Compact Category Filter Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.filterRow, compact && styles.filterRowCompact]}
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
                compact && styles.filterPillCompact,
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
              <Text
                style={[
                  styles.filterText,
                  compact && styles.filterTextCompact,
                  {
                    color: active ? tokens.onAccent : mutedColor,
                    fontWeight: active ? '800' : '600'
                  }
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Horizontal 35mm Filmstrip */}
      <FlatList
        ref={listRef}
        horizontal
        data={filteredRecipes}
        keyExtractor={item => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.stripContent, compact && styles.stripContentCompact]}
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
          const isPro = !isPremium && isPremiumRecipe(item.id);
          const title = getRecipeDisplayTitle(item);

          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => undefined);
                if (isActive) {
                  onToggleIntensity();
                } else {
                  onSelectRecipe(item);
                }
              }}
              style={({ pressed }) => [
                styles.cardWrap,
                compact && styles.cardWrapCompact,
                pressed && styles.cardPressed
              ]}
            >
              <View
                style={[
                  styles.thumbBox,
                  compact && styles.thumbBoxCompact,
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

                {isPro ? (
                  <View
                    style={[
                      styles.proPill,
                      compact && styles.proPillCompact,
                      {
                        backgroundColor: 'rgba(12, 16, 24, 0.78)',
                        borderColor: tokens.accentBorder
                      }
                    ]}
                  >
                    <Text style={[styles.proPillText, compact && styles.proPillTextCompact]}>
                      PRO
                    </Text>
                  </View>
                ) : null}

                {isActive ? (
                  <View
                    style={[
                      styles.activeBadge,
                      compact && styles.activeBadgeCompact,
                      showIntensitySlider
                        ? { backgroundColor: tokens.accent }
                        : { backgroundColor: 'rgba(12, 16, 24, 0.74)' }
                    ]}
                  >
                    <SlidersHorizontal
                      size={compact ? 10 : 12}
                      color={showIntensitySlider ? tokens.onAccent : '#FFFFFF'}
                      weight="bold"
                    />
                  </View>
                ) : null}
              </View>

              <Text
                numberOfLines={1}
                style={[
                  styles.cardTitle,
                  compact && styles.cardTitleCompact,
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
  filterText: {
    fontSize: 11.5
  },
  stripContent: {
    gap: ITEM_GAP,
    paddingHorizontal: 16,
    paddingBottom: 2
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
  activeBadge: {
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 12,
    borderWidth: 1,
    bottom: 5,
    height: 24,
    justifyContent: 'center',
    left: 5,
    position: 'absolute',
    width: 24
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
  },
  rootCompact: {
    gap: 5,
    paddingTop: 0
  },
  filterRowCompact: {
    gap: 5,
    paddingHorizontal: 2
  },
  filterPillCompact: {
    minHeight: 22,
    paddingHorizontal: 9,
    paddingVertical: 2
  },
  filterTextCompact: {
    fontSize: 10.5
  },
  stripContentCompact: {
    gap: COMPACT_ITEM_GAP,
    paddingBottom: 0,
    paddingHorizontal: 2
  },
  cardWrapCompact: {
    gap: 3,
    width: COMPACT_ITEM_WIDTH
  },
  thumbBoxCompact: {
    borderRadius: 9,
    height: 44,
    width: COMPACT_ITEM_WIDTH
  },
  proPillCompact: {
    borderRadius: 4,
    paddingHorizontal: 3,
    paddingVertical: 0.5,
    right: 3,
    top: 3
  },
  proPillTextCompact: {
    fontSize: 7.5
  },
  activeBadgeCompact: {
    borderRadius: 9,
    bottom: 3,
    height: 18,
    left: 3,
    width: 18
  },
  cardTitleCompact: {
    fontSize: 9,
    width: COMPACT_ITEM_WIDTH
  }
});
