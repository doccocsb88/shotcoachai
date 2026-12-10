import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Images } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import {
  matchesRecipeFilterTab,
  type RecipeFilterTab
} from '../../components/v3/recipeUiHelpers';
import { SubHeader } from '../../components/v3/SubHeader';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { PhotoRecipe } from '../../models/photoRecipe';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { isPremiumRecipe, PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { RecipeCard } from './components/RecipeCard';

interface Props {
  onBack?: () => void;
  hasBottomDock?: boolean;
  onSelectRecipe: (recipe: PhotoRecipe) => void;
  onQuickImportPhoto?: (initialRecipe: PhotoRecipe) => void;
  onOpenPaywall: () => void;
}

const FILTER_TABS: Array<{ id: RecipeFilterTab; label: string }> = [
  { id: 'all', label: `All ${PHOTO_RECIPES.length}` },
  { id: 'daylight', label: 'Daylight' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'street', label: 'Street' },
  { id: 'night', label: 'Night' },
  { id: 'mono', label: 'B&W' }
];

export function RecipeListScreen({
  onBack,
  hasBottomDock = false,
  onSelectRecipe,
  onQuickImportPhoto
}: Props) {
  const listRef = useRef<FlatList<PhotoRecipe>>(null);
  useScrollToTop(listRef);
  const insets = useSafeAreaInsets();
  const { tokens } = useV3Theme();
  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const [activeCat, setActiveCat] = useState<RecipeFilterTab>('all');
  const isLocalEngine = shouldUseLocalFilmEngine();

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const filteredRecipes = useMemo(
    () => PHOTO_RECIPES.filter(r => matchesRecipeFilterTab(r, activeCat)),
    [activeCat]
  );

  const bottomPad = hasBottomDock
    ? Math.max(insets.bottom, 12) + 96
    : Math.max(insets.bottom, 16) + 24;

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title="Film Simulations"
          subtitle={`${PHOTO_RECIPES.length} OPTICAL PROFILES`}
          onBack={onBack}
          rightSlot={
            isLocalEngine && onQuickImportPhoto ? (
              <Pressable
                accessibilityLabel="Pick photo to try all film simulations"
                accessibilityRole="button"
                onPress={() => onQuickImportPhoto(filteredRecipes[0] ?? PHOTO_RECIPES[0])}
                style={({ pressed }) => [
                  styles.pickPhotoPill,
                  {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accentBorder
                  },
                  pressed && styles.pressed
                ]}
              >
                <Images size={14} color={tokens.accentText} weight="bold" />
                <Text style={[styles.pickPhotoPillText, { color: tokens.accentText }]}>
                  Pick Photo
                </Text>
              </Pressable>
            ) : undefined
          }
        />

        {/* Category Filter Pills */}
        <View style={styles.filterBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {FILTER_TABS.map(tab => {
              const active = activeCat === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setActiveCat(tab.id);
                    void TrackingManager.studio.recipeFilter(tab.id);
                  }}
                  style={({ pressed }) => [
                    styles.filterPill,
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
                      styles.filterPillText,
                      {
                        color: active ? tokens.onAccent : tokens.muted,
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
        </View>

        <FlatList
          ref={listRef}
          data={filteredRecipes}
          keyExtractor={item => item.id}
          numColumns={2}
          columnWrapperStyle={styles.recipeGridRow}
          renderItem={({ item }) => (
            <RecipeCard
              recipe={item}
              isLocked={
                isLocalEngine
                  ? !accessState.isPremium && isPremiumRecipe(item.id)
                  : !UserManager.canUseRecipe(item.id)
              }
              onPress={() => onSelectRecipe(item)}
              style={styles.gridItem}
            />
          )}
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  filterBarWrap: {
    paddingBottom: 6,
    paddingTop: 2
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
    minHeight: 34,
    paddingHorizontal: 13,
    paddingVertical: 5
  },
  filterPillText: {
    fontSize: 12
  },
  scroll: {
    flex: 1
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8
  },
  recipeGridRow: {
    gap: 10,
    justifyContent: 'space-between',
    marginBottom: 10
  },
  gridItem: {
    flex: 1,
    maxWidth: '48.6%'
  },
  pickPhotoPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  pickPhotoPillText: {
    fontSize: 12,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }]
  }
});
