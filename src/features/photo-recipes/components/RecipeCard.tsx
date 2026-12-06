import { Image, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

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

interface Props {
  recipe: PhotoRecipe;
  isLocked?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Version 3 35mm Film Card:
 * Monospace stock header + PRO/emerald dot + sample frame with 3 swatches + DR/Tone footer.
 */
export function RecipeCard({ recipe, isLocked = false, onPress, style }: Props) {
  const { tokens, cardShadow } = useV3Theme();
  const title = getRecipeDisplayTitle(recipe);
  const stock = getRecipeStockLabel(recipe).toUpperCase();
  const dr = getRecipeDynamicRange(recipe);
  const tone = getRecipeToneSummary(recipe);
  const swatches = getRecipeSwatches(recipe);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: tokens.card,
          borderColor: tokens.cardBorder
        },
        cardShadow,
        style,
        pressed && styles.pressed
      ]}
    >
      {/* Top 35mm Film Stock Header */}
      <View
        style={[
          styles.filmHeader,
          {
            backgroundColor: tokens.filmHead,
            borderBottomColor: tokens.cardBorder
          }
        ]}
      >
        <Text
          numberOfLines={1}
          style={[styles.stockText, { color: tokens.accentText }]}
        >
          {stock}
        </Text>

        {isLocked ? (
          <View
            style={[
              styles.proBadge,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              }
            ]}
          >
            <Text style={[styles.proBadgeText, { color: tokens.accentText }]}>
              PRO
            </Text>
          </View>
        ) : (
          <View style={styles.freeDot} />
        )}
      </View>

      {/* Sample Photo + 3 Characteristic Color Swatches */}
      <View style={styles.photoBox}>
        {recipe.thumbnail ? (
          <Image
            source={recipe.thumbnail}
            style={styles.photo}
            resizeMode="cover"
          />
        ) : null}

        <View style={styles.swatchRow}>
          {swatches.map((hex, i) => (
            <View
              key={`${recipe.id}-sw-${i}`}
              style={[styles.swatchDot, { backgroundColor: hex }]}
            />
          ))}
        </View>
      </View>

      {/* Footer Title + EXIF Summary */}
      <View style={styles.footer}>
        <Text numberOfLines={1} style={[styles.title, { color: tokens.text }]}>
          {title}
        </Text>
        <Text numberOfLines={1} style={[styles.exifMeta, { color: tokens.muted }]}>
          {dr} · {tone}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden'
  },
  filmHeader: {
    alignItems: 'center',
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  stockText: {
    flex: 1,
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
  },
  proBadge: {
    borderRadius: 5,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1
  },
  proBadgeText: {
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800'
  },
  freeDot: {
    backgroundColor: '#10B981',
    borderRadius: 3.5,
    height: 7,
    width: 7
  },
  photoBox: {
    backgroundColor: '#000000',
    height: 132,
    position: 'relative',
    width: '100%'
  },
  photo: {
    height: '100%',
    width: '100%'
  },
  swatchRow: {
    bottom: 8,
    flexDirection: 'row',
    gap: 4,
    left: 8,
    position: 'absolute'
  },
  swatchDot: {
    borderColor: 'rgba(255,255,255,0.55)',
    borderRadius: 5,
    borderWidth: 1,
    height: 10,
    width: 10
  },
  footer: {
    gap: 2,
    padding: 10
  },
  title: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: -0.15
  },
  exifMeta: {
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '600'
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }]
  }
});
