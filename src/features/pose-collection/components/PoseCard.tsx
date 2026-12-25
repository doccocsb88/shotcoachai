import { memo } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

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
  isLocked?: boolean;
}

function formatFramingLine(pose: Pose): string {
  const framing = pose.framing.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const angle = pose.cameraAngle.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return `${framing} · ${angle}`;
}

function PoseCardInner({
  pose,
  onPress,
  style,
  isHighlighted = false,
  collectionLabel,
  showOutline = true,
  isLocked = false
}: Props) {
  const { tokens, cardShadow } = useV3Theme();
  const framingLine = formatFramingLine(pose);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${pose.title}, ${framingLine}${collectionLabel ? `, ${collectionLabel}` : ''}`}
      accessibilityHint="Opens Live Camera with this pose silhouette"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor: isHighlighted ? tokens.accent : tokens.cardBorder,
          borderWidth: isHighlighted ? 2 : 1
        },
        cardShadow,
        style,
        pressed && styles.pressed
      ]}
    >
      <PoseAssetImage
        asset={pose.browsingImage}
        style={styles.fillImage}
        contentFit="cover"
        recyclingKey={pose.id}
      />

      {showOutline && pose.overlayImage ? (
        <>
          <PoseAssetImage
            asset={pose.overlayImage}
            contentFit="cover"
            transition={80}
            recyclingKey={`${pose.id}__outline`}
            style={styles.outlineOverlay}
          />
          <View pointerEvents="none" style={styles.reticleFrame}>
            <View
              style={[
                styles.reticleCorner,
                styles.reticleTopLeft,
                { borderColor: tokens.reticle }
              ]}
            />
            <View
              style={[
                styles.reticleCorner,
                styles.reticleBottomRight,
                { borderColor: tokens.reticle }
              ]}
            />
          </View>
        </>
      ) : null}

      <LinearGradient
        colors={
          collectionLabel
            ? ['rgba(6, 8, 12, 0.34)', 'transparent', 'rgba(6, 8, 12, 0.90)']
            : ['rgba(6, 8, 12, 0.04)', 'transparent', 'rgba(6, 8, 12, 0.90)']
        }
        locations={collectionLabel ? [0, 0.4, 1] : [0, 0.44, 1]}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />

      {isLocked ? (
        <View pointerEvents="none" style={styles.proBadge}>
          <Text style={styles.proBadgeText}>PRO</Text>
        </View>
      ) : null}

      <View
        style={[
          styles.overlayContent,
          !collectionLabel && styles.overlayContentCleanTop
        ]}
      >
        {collectionLabel ? (
          <View style={styles.topRow}>
            <View style={styles.collectionChip}>
              <Text style={styles.collectionChipText} numberOfLines={1}>
                {collectionLabel}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.bottomBlock}>
          <Text style={styles.title} numberOfLines={2}>
            {pose.title}
          </Text>
          <Text style={styles.framingMeta} numberOfLines={1}>
            {framingLine}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export const PoseCard = memo(PoseCardInner);

const styles = StyleSheet.create({
  card: {
    aspectRatio: 0.75,
    backgroundColor: '#0F172A',
    borderCurve: 'continuous',
    borderRadius: 18,
    overflow: 'hidden',
    position: 'relative'
  },
  fillImage: {
    ...StyleSheet.absoluteFillObject,
    height: '100%',
    width: '100%'
  },
  outlineOverlay: {
    ...StyleSheet.absoluteFillObject,
    height: '100%',
    opacity: 0.92,
    width: '100%'
  },
  reticleFrame: {
    ...StyleSheet.absoluteFillObject,
    bottom: 52,
    left: 10,
    opacity: 0.85,
    right: 10,
    top: 12
  },
  reticleCorner: {
    height: 12,
    position: 'absolute',
    width: 12
  },
  reticleTopLeft: {
    borderLeftWidth: 1.5,
    borderTopLeftRadius: 3,
    borderTopWidth: 1.5,
    left: 0,
    top: 0
  },
  reticleBottomRight: {
    borderBottomRightRadius: 3,
    borderBottomWidth: 1.5,
    borderRightWidth: 1.5,
    bottom: 0,
    right: 0
  },
  overlayContent: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 12
  },
  overlayContentCleanTop: {
    justifyContent: 'flex-end'
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-start'
  },
  collectionChip: {
    backgroundColor: 'rgba(6, 8, 12, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '85%',
    paddingHorizontal: 9,
    paddingVertical: 4
  },
  collectionChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700'
  },
  proBadge: {
    backgroundColor: 'rgba(6, 8, 12, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.26)',
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    position: 'absolute',
    right: 10,
    top: 10
  },
  proBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  bottomBlock: {
    gap: 4
  },
  title: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.25,
    lineHeight: 18
  },
  framingMeta: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }]
  }
});
