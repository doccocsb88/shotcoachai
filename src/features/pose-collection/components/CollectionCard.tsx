import { ImageBackground, Pressable, StyleSheet, Text, View, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, radius, shadows } from '../../../constants/theme';
import { PoseAsset } from '../../../models/pose';

interface Props {
  title: string;
  subtitle: string;
  poseCount: number;
  coverImage: PoseAsset;
  kindLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function CollectionCard({ title, subtitle, poseCount, coverImage, kindLabel, onPress, style }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}
    >
      <ImageBackground source={coverImage.source} style={styles.image} imageStyle={styles.imageInner}>
        <View style={styles.badgeRow}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{kindLabel}</Text>
          </View>
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{poseCount}</Text>
          </View>
        </View>
        <LinearGradient
          colors={['transparent', 'rgba(10, 12, 16, 0.34)', 'rgba(10, 12, 16, 0.88)']}
          locations={[0, 0.45, 1]}
          style={styles.overlay}
        >
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>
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
  image: {
    flex: 1,
    justifyContent: 'space-between'
  },
  imageInner: {
    borderRadius: 20
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 10
  },
  badge: {
    backgroundColor: 'rgba(17, 19, 24, 0.60)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  badgeText: {
    color: colors.white,
    fontSize: 10.5,
    fontWeight: '700'
  },
  countBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(17, 19, 24, 0.64)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minWidth: 28,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  countText: {
    color: colors.white,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  overlay: {
    paddingBottom: 12,
    paddingHorizontal: 12,
    paddingTop: 34
  },
  title: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 18,
    marginBottom: 2
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.80)',
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14.5
  },
  pressed: {
    opacity: 0.82
  }
});
