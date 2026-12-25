import { memo } from 'react';
import {
  GestureResponderEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { BookmarkSimple } from 'phosphor-react-native';

import {
  getRecipeDisplayTitle,
  getRecipeDynamicRange,
  getRecipeStockLabel,
  getRecipeSwatches,
  getRecipeToneSummary
} from '../../../components/v3/recipeUiHelpers';
import { monoFont } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { PhotoRecipe } from '../../../models/photoRecipe';
import { triggerControlHaptic } from '../../camera/cameraHaptics';

interface Props {
  recipe: PhotoRecipe;
  isLocked?: boolean;
  isSaved?: boolean;
  onPress: () => void;
  onToggleSave?: (recipeId: string) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Version 4 Editorial 3:4 Photo-First Film Card:
 * Full-bleed sample frame + floating mono stock pill + bookmark + bottom gradient with swatches/title/PRO.
 */
function RecipeCardInner({
  recipe,
  isLocked = false,
  isSaved = false,
  onPress,
  onToggleSave,
  style
}: Props) {
  const { tokens, prefHaptic } = useV3Theme();
  const title = getRecipeDisplayTitle(recipe);
  const fullStock = getRecipeStockLabel(recipe).toUpperCase();
  const stockBadge = fullStock.split(' ')[0] || fullStock;
  const dr = getRecipeDynamicRange(recipe);
  const tone = getRecipeToneSummary(recipe);
  const swatches = getRecipeSwatches(recipe);

  const handleBookmarkPress = (event: GestureResponderEvent) => {
    event.stopPropagation();
    triggerControlHaptic(prefHaptic);
    onToggleSave?.(recipe.id);
  };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        style,
        pressed && styles.pressed
      ]}
    >
      {recipe.thumbnail ? (
        <ExpoImage
          source={recipe.thumbnail}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={recipe.id}
        />
      ) : null}

      <LinearGradient
        colors={['rgba(0,0,0,0.44)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.92)']}
        locations={[0, 0.3, 0.5, 1]}
        pointerEvents="none"
        style={styles.gradient}
      />

      {/* Top Row: Floating Stock Pill + Bookmark */}
      <View style={styles.topRow}>
        <View style={styles.stockPill}>
          <Text numberOfLines={1} style={styles.stockText}>
            {stockBadge}
          </Text>
        </View>

        {onToggleSave ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isSaved ? `Remove ${title} from saved` : `Save ${title}`}
            accessibilityState={{ selected: Boolean(isSaved) }}
            hitSlop={4}
            onPress={handleBookmarkPress}
            style={({ pressed }) => [styles.bookmarkHit, pressed && styles.pressedBookmark]}
          >
            <View
              style={[
                styles.bookmarkCircle,
                isSaved && {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.accent
                }
              ]}
            >
              <BookmarkSimple
                size={13}
                color={isSaved ? tokens.onAccent : '#FFFFFF'}
                weight={isSaved ? 'fill' : 'bold'}
              />
            </View>
          </Pressable>
        ) : null}
      </View>

      {/* Bottom Overlay: Swatches + PRO + Title + DR/Tone */}
      <View style={styles.bottomOverlay}>
        <View style={styles.swatchMetaRow}>
          <View style={styles.swatchRow}>
            {swatches.map((hex, i) => (
              <View
                key={`${recipe.id}-sw-${i}`}
                style={[styles.swatchDot, { backgroundColor: hex }]}
              />
            ))}
          </View>

          {isLocked ? (
            <View style={styles.proBadge}>
              <Text style={styles.proBadgeText}>PRO</Text>
            </View>
          ) : null}
        </View>

        <Text numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        <Text numberOfLines={1} style={styles.exifMeta}>
          {dr} · {tone}
        </Text>
      </View>

      <View
        pointerEvents="none"
        style={[styles.borderOverlay, { borderColor: tokens.cardBorder }]}
      />
    </Pressable>
  );
}

export const RecipeCard = memo(RecipeCardInner);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#090A09',
    borderCurve: 'continuous',
    borderRadius: 20,
    height: 196,
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative'
  },
  gradient: {
    bottom: -2,
    left: -2,
    position: 'absolute',
    right: -2,
    top: -2
  },
  borderOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 8,
    paddingRight: 2,
    paddingTop: 2
  },
  stockPill: {
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '68%',
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  stockText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  bookmarkHit: {
    alignItems: 'center',
    height: 38,
    justifyContent: 'center',
    width: 38
  },
  bookmarkCircle: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
    borderColor: 'rgba(255, 255, 255, 0.20)',
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28
  },
  pressedBookmark: {
    opacity: 0.78
  },
  bottomOverlay: {
    gap: 2,
    paddingBottom: 10,
    paddingHorizontal: 10
  },
  swatchMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 4
  },
  swatchDot: {
    borderColor: 'rgba(255,255,255,0.62)',
    borderRadius: 5,
    borderWidth: 1,
    height: 9,
    width: 9
  },
  proBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderColor: 'rgba(255, 255, 255, 0.26)',
    borderRadius: 5,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1
  },
  proBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800'
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  exifMeta: {
    color: 'rgba(255, 255, 255, 0.74)',
    fontFamily: monoFont,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '600'
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }]
  }
});
