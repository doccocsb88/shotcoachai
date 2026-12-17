import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookmarkSimple, Camera, Crown, Images, Sliders, X } from 'phosphor-react-native';

import { IslandButton } from '../../../components/v3/IslandButton';
import {
  getRecipeDisplayTitle,
  getRecipeDynamicRange,
  getRecipeStockLabel,
  getRecipeSwatches
} from '../../../components/v3/recipeUiHelpers';
import { monoFont, radius } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { PhotoRecipe } from '../../../models/photoRecipe';
import { shouldUseLocalFilmEngine } from '../../../services/photo-recipes/localFilmRecipeService';
import { PHOTO_RECIPES } from '../../../services/photo-recipes/photoRecipeLibrary';
import { UserManager } from '../../../services/user/UserManager';
import { useRecipeSavedStore } from '../recipeSavedStore';

interface Props {
  recipe: PhotoRecipe | null;
  isPremium: boolean;
  onClose: () => void;
  onChooseLibrary: (recipe: PhotoRecipe) => void;
  onShootCamera: (recipe: PhotoRecipe) => void;
  onInspectSpecs: (recipe: PhotoRecipe) => void;
}

/**
 * Compact V3 bottom sheet shown when tapping a recipe card on Home or Films tab:
 * Choose Photo from Library / Shoot with Camera / View EXIF Specs.
 */
export function FilmPhotoSourceSheet({
  recipe,
  isPremium,
  onClose,
  onChooseLibrary,
  onShootCamera,
  onInspectSpecs
}: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, controlShadow } = useV3Theme();
  const savedIds = useRecipeSavedStore(state => state.savedIds);
  const hydrateSaved = useRecipeSavedStore(state => state.hydrate);
  const toggleSaved = useRecipeSavedStore(state => state.toggleSaved);

  useEffect(() => {
    void hydrateSaved();
  }, [hydrateSaved]);

  if (!recipe) {
    return null;
  }

  const isSaved = savedIds.includes(recipe.id);

  const title = getRecipeDisplayTitle(recipe);
  const stock = getRecipeStockLabel(recipe).toUpperCase();
  const dr = getRecipeDynamicRange(recipe);
  const swatches = getRecipeSwatches(recipe);
  const isProPreview = UserManager.shouldShowRecipeProBadge(recipe.id, shouldUseLocalFilmEngine());
  const description =
    recipe.description ??
    recipe.mood ??
    recipe.subtitle ??
    `Curated analog color profile — switch freely across all ${PHOTO_RECIPES.length} looks in Film Studio.`;

  return (
    <Modal
      animationType="fade"
      statusBarTranslucent
      transparent
      visible={Boolean(recipe)}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          accessibilityLabel="Close film options"
          accessibilityRole="button"
          style={styles.backdrop}
          onPress={onClose}
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.cardBorder,
              paddingBottom: Math.max(insets.bottom, 16) + 8
            }
          ]}
        >
          {/* Header Row */}
          <View style={styles.headerRow}>
            <View
              style={[
                styles.thumbFrame,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                }
              ]}
            >
              {recipe.thumbnail ? (
                <Image
                  source={recipe.thumbnail}
                  style={styles.thumbImage}
                  resizeMode="cover"
                />
              ) : null}
            </View>

            <View style={styles.headerInfo}>
              <Text numberOfLines={1} style={[styles.title, { color: tokens.text }]}>
                {title}
              </Text>
              <Text numberOfLines={1} style={[styles.stockSub, { color: tokens.muted }]}>
                {stock} · {dr}
              </Text>
              <View style={styles.swatchRow}>
                {swatches.map((hex, idx) => (
                  <View
                    key={`${recipe.id}-sheet-sw-${idx}`}
                    style={[styles.swatchDot, { backgroundColor: hex }]}
                  />
                ))}
              </View>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                accessibilityLabel={isSaved ? `Remove ${title} from saved` : `Save ${title}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isSaved }}
                hitSlop={6}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  toggleSaved(recipe.id);
                }}
                style={({ pressed }) => [
                  styles.closeButton,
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
                  size={16}
                  color={isSaved ? tokens.accentText : tokens.text}
                  weight={isSaved ? 'fill' : 'bold'}
                />
              </Pressable>

              <Pressable
                accessibilityLabel="Close sheet"
                accessibilityRole="button"
                hitSlop={8}
                onPress={onClose}
                style={({ pressed }) => [
                  styles.closeButton,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  },
                  controlShadow,
                  pressed && styles.pressed
                ]}
              >
                <X size={16} color={tokens.text} weight="bold" />
              </Pressable>
            </View>
          </View>

          {isProPreview ? (
            <View
              style={[
                styles.proNoticePill,
                {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accentBorder
                }
              ]}
            >
              <Crown size={13} color={tokens.accentText} weight="fill" />
              <Text style={[styles.proNoticeText, { color: tokens.accentText }]}>
                PRO · Free live preview — upgrade to save
              </Text>
            </View>
          ) : null}

          <Text numberOfLines={2} style={[styles.description, { color: tokens.muted }]}>
            {description}
          </Text>

          {/* Primary Action: Choose from Library */}
          <IslandButton
            compact
            title="Choose from Library"
            leadingIcon={<Images size={17} color={tokens.onAccent} weight="bold" />}
            onPress={() => onChooseLibrary(recipe)}
          />

          {/* Secondary Row: Shoot with Camera + EXIF Specs */}
          <View style={styles.secondaryRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => onShootCamera(recipe)}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                controlShadow,
                pressed && styles.pressed
              ]}
            >
              <Camera size={16} color={tokens.text} weight="bold" />
              <Text style={[styles.secondaryBtnText, { color: tokens.text }]}>
                Shoot with Camera
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => onInspectSpecs(recipe)}
              style={({ pressed }) => [
                styles.specsBtn,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                },
                pressed && styles.pressed
              ]}
            >
              <Sliders size={15} color={tokens.muted} weight="bold" />
              <Text style={[styles.specsBtnText, { color: tokens.text }]}>
                EXIF Specs
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 14, 22, 0.45)'
  },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 16
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12
  },
  thumbFrame: {
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    height: 56,
    overflow: 'hidden',
    width: 56
  },
  thumbImage: {
    height: '100%',
    width: '100%'
  },
  headerInfo: {
    flex: 1,
    gap: 3,
    minWidth: 0
  },
  title: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.25
  },
  stockSub: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.3
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 2
  },
  swatchDot: {
    borderColor: 'rgba(0,0,0,0.12)',
    borderRadius: 5,
    borderWidth: 1,
    height: 10,
    width: 10
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  closeButton: {
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36
  },
  proNoticePill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  proNoticeText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700'
  },
  description: {
    fontSize: 12.5,
    lineHeight: 18
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8
  },
  secondaryBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1.15,
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 12
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '800'
  },
  specsBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 999,
    borderWidth: 1,
    flex: 0.85,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 12
  },
  specsBtnText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }]
  }
});
