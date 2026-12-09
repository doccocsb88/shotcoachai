import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight } from 'phosphor-react-native';

import { monoFont } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { Pose } from '../../../models/pose';
import { PoseAssetImage } from './PoseAssetImage';

interface Props {
  pose: Pose;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  isHighlighted?: boolean;
  collectionLabel?: string;
  showOutline?: boolean;
}

function formatFramingLine(pose: Pose): string {
  const framing = pose.framing.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const angle = pose.cameraAngle.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return `${framing} · ${angle}`;
}

export function PoseCard({
  pose,
  onPress,
  style,
  isHighlighted = false,
  collectionLabel,
  showOutline = true
}: Props) {
  const { tokens } = useV3Theme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor: isHighlighted ? tokens.accent : tokens.cardBorder,
          borderWidth: isHighlighted ? 2 : 1
        },
        style,
        pressed && styles.pressed
      ]}
    >
      <View style={styles.image}>
        <PoseAssetImage
          asset={pose.browsingImage}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          recyclingKey={pose.id}
        />

        {showOutline && pose.overlayImage ? (
          <PoseAssetImage
            asset={pose.overlayImage}
            contentFit="cover"
            transition={80}
            recyclingKey={`${pose.id}__outline`}
            style={styles.outlineOverlay}
          />
        ) : null}

        <LinearGradient
          colors={['rgba(0,0,0,0.24)', 'transparent', 'rgba(0,0,0,0.90)']}
          locations={[0, 0.44, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.topRow}>
          {collectionLabel ? (
            <View style={styles.collectionChip}>
              <Text style={styles.collectionChipText} numberOfLines={1}>
                {collectionLabel}
              </Text>
            </View>
          ) : (
            <View />
          )}

          <View style={[styles.openBadge, { backgroundColor: tokens.accent }]}>
            <ArrowUpRight size={14} color={tokens.onAccent} weight="bold" />
          </View>
        </View>

        <View style={styles.bottomBlock}>
          <Text style={styles.title} numberOfLines={1}>
            {pose.title}
          </Text>
          <Text style={styles.framingMeta} numberOfLines={1}>
            {formatFramingLine(pose)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    aspectRatio: 0.74,
    backgroundColor: '#0F172A',
    borderCurve: 'continuous',
    borderRadius: 22,
    overflow: 'hidden'
  },
  image: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 10
  },
  outlineOverlay: {
    ...StyleSheet.absoluteFillObject,
    height: '100%',
    opacity: 0.9,
    width: '100%'
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  collectionChip: {
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '75%',
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  collectionChipText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700'
  },
  openBadge: {
    alignItems: 'center',
    borderRadius: 14,
    height: 28,
    justifyContent: 'center',
    width: 28
  },
  bottomBlock: {
    gap: 2
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  framingMeta: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '600'
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }]
  }
});
