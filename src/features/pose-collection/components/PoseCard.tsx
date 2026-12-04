import { ImageBackground, Pressable, StyleSheet, Text, View, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, radius, shadows } from '../../../constants/theme';
import { Pose } from '../../../models/pose';

interface Props {
  pose: Pose;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  isHighlighted?: boolean;
  collectionLabel?: string;
}

export function PoseCard({ pose, onPress, style, isHighlighted = false, collectionLabel }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, isHighlighted && styles.cardHighlighted, style, pressed && styles.pressed]}
    >
      <ImageBackground
        source={pose.browsingImage.source}
        style={[styles.image, collectionLabel ? styles.imageWithChip : undefined]}
        imageStyle={styles.imageInner}
      >
        {collectionLabel ? (
          <View style={styles.chipRow}>
            <View style={styles.collectionChip}>
              <Text style={styles.collectionChipText} numberOfLines={1}>
                {collectionLabel}
              </Text>
            </View>
          </View>
        ) : null}
        <LinearGradient
          colors={['transparent', 'rgba(10, 12, 16, 0.34)', 'rgba(10, 12, 16, 0.88)']}
          locations={[0, 0.45, 1]}
          style={styles.overlay}
        >
          <Text style={styles.title} numberOfLines={2}>
            {pose.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {pose.subtitle}
          </Text>
        </LinearGradient>
      </ImageBackground>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    aspectRatio: 0.72,
    backgroundColor: colors.darkCanvas,
    borderRadius: 20,
    overflow: 'hidden',
    ...shadows.card
  },
  cardHighlighted: {
    borderColor: colors.primary,
    borderWidth: 2
  },
  image: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  imageWithChip: {
    justifyContent: 'space-between'
  },
  chipRow: {
    padding: 10
  },
  collectionChip: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(17, 19, 24, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: radius.pill,
    borderWidth: 1,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  collectionChipText: {
    color: colors.white,
    fontSize: 10.5,
    fontWeight: '700'
  },
  imageInner: {
    borderRadius: 20
  },
  overlay: {
    paddingBottom: 12,
    paddingHorizontal: 12,
    paddingTop: 34
  },
  title: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 17,
    marginBottom: 3
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14.5
  },
  pressed: {
    opacity: 0.82
  }
});
