import { ImageBackground, Pressable, StyleSheet, Text, View, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, radius, shadows } from '../../../constants/theme';
import { CrownLockIcon } from '../../../components/icons/CrownLockIcon';
import { PhotoRecipe } from '../../../models/photoRecipe';

interface Props {
  recipe: PhotoRecipe;
  isLocked?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function RecipeCard({ recipe, isLocked, onPress, style }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.recipeCard, style, pressed && styles.pressed]}
    >
      <ImageBackground source={recipe.thumbnail} style={styles.recipeImage} imageStyle={styles.recipeImageInner}>
        {isLocked ? (
          <View style={styles.lockOverlay}>
            <CrownLockIcon color={colors.white} size={15} />
          </View>
        ) : null}
        <LinearGradient
          colors={['transparent', 'rgba(10, 12, 16, 0.40)', 'rgba(10, 12, 16, 0.90)']}
          locations={[0, 0.44, 1]}
          style={styles.recipeOverlay}
        >
          <Text style={styles.recipeTitle} numberOfLines={1}>{recipe.title}</Text>
          <Text style={styles.recipeSubtitle} numberOfLines={2}>{recipe.subtitle}</Text>
          <View style={styles.tagRow}>
            {(recipe.tags ?? []).slice(0, 2).map(tag => (
              <View key={tag} style={styles.tagPill}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        </LinearGradient>
      </ImageBackground>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  recipeCard: {
    aspectRatio: 0.64,
    backgroundColor: colors.darkCanvas,
    borderRadius: 20,
    overflow: 'hidden',
    ...shadows.card
  },
  recipeImage: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  recipeImageInner: {
    borderRadius: 20
  },
  lockOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(17, 19, 24, 0.68)',
    borderColor: 'rgba(255, 255, 255, 0.20)',
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 30,
    justifyContent: 'center',
    position: 'absolute',
    right: 10,
    top: 10,
    width: 30,
    zIndex: 2
  },
  recipeOverlay: {
    paddingBottom: 12,
    paddingHorizontal: 12,
    paddingTop: 38
  },
  recipeTitle: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 18,
    marginBottom: 3
  },
  recipeSubtitle: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14.5,
    marginBottom: 8
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  tagPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  tagText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.82
  }
});
