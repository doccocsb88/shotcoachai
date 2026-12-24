import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  type ListRenderItem,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookmarkSimple } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import {
  matchesRecipeFilterTab,
  type RecipeFilterTab
} from '../../components/v3/recipeUiHelpers';
import { SubHeader } from '../../components/v3/SubHeader';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { PhotoRecipe } from '../../models/photoRecipe';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { RecipeCard } from './components/RecipeCard';
import { useRecipeSavedStore } from './recipeSavedStore';

interface Props {
  onBack?: () => void;
  hasBottomDock?: boolean;
  onSelectRecipe: (recipe: PhotoRecipe) => void;
  onOpenPaywall: () => void;
}

export function RecipeListScreen({
  onBack,
  hasBottomDock = false,
  onSelectRecipe
}: Props) {
  const listRef = useRef<FlatList<PhotoRecipe>>(null);
  useScrollToTop(listRef);
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, cardShadow } = useV3Theme();
  const [_accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const [activeCat, setActiveCat] = useState<RecipeFilterTab>('all');
  const isLocalEngine = shouldUseLocalFilmEngine();

  const savedIds = useRecipeSavedStore(state => state.savedIds);
  const hydrateSaved = useRecipeSavedStore(state => state.hydrate);
  const toggleSaved = useRecipeSavedStore(state => state.toggleSaved);

  useEffect(() => {
    void hydrateSaved();
  }, [hydrateSaved]);

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    return unsubscribe;
  }, []);

  const savedIdSet = useMemo(() => new Set(savedIds), [savedIds]);
  const savedCount = useMemo(
    () => PHOTO_RECIPES.filter(r => savedIdSet.has(r.id)).length,
    [savedIdSet]
  );

  const keyExtractor = useCallback((item: PhotoRecipe) => item.id, []);
  const renderRecipeItem = useCallback<ListRenderItem<PhotoRecipe>>(
    ({ item }) => (
      <RecipeCard
        recipe={item}
        isLocked={UserManager.shouldShowRecipeProBadge(item.id, isLocalEngine)}
        isSaved={savedIdSet.has(item.id)}
        onPress={() => onSelectRecipe(item)}
        onToggleSave={toggleSaved}
        style={styles.gridItem}
      />
    ),
    [isLocalEngine, onSelectRecipe, savedIdSet, toggleSaved]
  );

  const filterTabs = useMemo<Array<{ id: RecipeFilterTab; label: string }>>(
    () => [
      { id: 'all', label: t('films.tabAllCount', { count: PHOTO_RECIPES.length }) },
      {
        id: 'saved',
        label: savedCount > 0 ? t('films.tabSavedCount', { count: savedCount }) : t('films.filterSaved')
      },
      { id: 'daylight', label: t('films.tabDaylight') },
      { id: 'portrait', label: t('films.tabPortrait') },
      { id: 'street', label: t('films.tabStreet') },
      { id: 'night', label: t('films.tabNight') },
      { id: 'mono', label: t('films.tabMono') }
    ],
    [savedCount, t]
  );

  const filteredRecipes = useMemo(
    () => PHOTO_RECIPES.filter(r => matchesRecipeFilterTab(r, activeCat, savedIdSet)),
    [activeCat, savedIdSet]
  );

  const bottomPad = hasBottomDock
    ? Math.max(insets.bottom, 12) + 96
    : Math.max(insets.bottom, 16) + 24;

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title={t('films.title')}
          subtitle={t('films.subtitle', { count: PHOTO_RECIPES.length })}
          onBack={onBack}
        />

        {/* Category Filter Pills */}
        <View style={styles.filterBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {filterTabs.map(tab => {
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
                  {tab.id === 'saved' ? (
                    <BookmarkSimple
                      size={12}
                      color={
                        active
                          ? tokens.onAccent
                          : savedCount > 0
                            ? tokens.accentText
                            : tokens.muted
                      }
                      weight={active || savedCount > 0 ? 'fill' : 'bold'}
                    />
                  ) : null}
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
          keyExtractor={keyExtractor}
          numColumns={2}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          columnWrapperStyle={styles.recipeGridRow}
          ListEmptyComponent={
            activeCat === 'saved' ? (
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
                <BookmarkSimple size={28} color={tokens.muted} weight="bold" />
                <Text style={[styles.emptyTitle, { color: tokens.text }]}>
                  {t('films.emptySavedTitle')}
                </Text>
                <Text style={[styles.emptyBody, { color: tokens.muted }]}>
                  {t('films.emptySavedBody')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveCat('all')}
                  style={({ pressed }) => [
                    styles.emptyButton,
                    { backgroundColor: tokens.accent },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.emptyButtonText, { color: tokens.onAccent }]}>
                    {t('films.browseAll')}
                  </Text>
                </Pressable>
              </View>
            ) : null
          }
          renderItem={renderRecipeItem}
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
    flexDirection: 'row',
    gap: 5,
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
  emptyCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    gap: 8,
    marginTop: 12,
    padding: 24
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    marginTop: 4,
    textAlign: 'center'
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center'
  },
  emptyButton: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 40,
    paddingHorizontal: 18
  },
  emptyButtonText: {
    fontSize: 13,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }]
  }
});
