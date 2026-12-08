import {
  Image,
  ImageBackground,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight, Heart, Sparkle } from 'phosphor-react-native';

import { CrownLockIcon } from '../../../components/icons/CrownLockIcon';
import { monoFont } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { Pose } from '../../../models/pose';

interface Props {
  pose: Pose;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  isHighlighted?: boolean;
  collectionLabel?: string;
  showOutline?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  isLocked?: boolean;
  onRepose?: () => void;
  isReposeLocked?: boolean;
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
  showOutline = true,
  isFavorite = false,
  onToggleFavorite,
  isLocked = false,
  onRepose,
  isReposeLocked = false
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
      <ImageBackground
        source={pose.browsingImage.source}
        style={styles.image}
        imageStyle={styles.imageInner}
        resizeMode="cover"
      >
        {showOutline && pose.overlayImage ? (
          <Image
            source={pose.overlayImage.source}
            resizeMode="cover"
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

          <View style={styles.topRightRow}>
            {onToggleFavorite ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isFavorite ? 'Remove pose from favorites' : 'Save pose to favorites'}
                hitSlop={6}
                onPress={event => {
                  event.stopPropagation();
                  onToggleFavorite();
                }}
                style={({ pressed }) => [
                  styles.favoriteBadge,
                  isFavorite && {
                    backgroundColor: 'rgba(239, 68, 68, 0.85)',
                    borderColor: 'rgba(255, 255, 255, 0.32)'
                  },
                  pressed && styles.pressed
                ]}
              >
                <Heart
                  size={13}
                  color="#FFFFFF"
                  weight={isFavorite ? 'fill' : 'bold'}
                />
              </Pressable>
            ) : null}

            {isLocked ? (
              <View style={styles.lockBadge}>
                <CrownLockIcon size={13} color={tokens.accent} />
              </View>
            ) : (
              <View style={[styles.openBadge, { backgroundColor: tokens.accent }]}>
                <ArrowUpRight size={14} color={tokens.onAccent} weight="bold" />
              </View>
            )}
          </View>
        </View>

        <View style={styles.bottomBlock}>
          <Text style={styles.title} numberOfLines={1}>
            {pose.title}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.framingMeta} numberOfLines={1}>
              {formatFramingLine(pose)}
            </Text>
            {onRepose ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`AI Repose using ${pose.title}`}
                hitSlop={6}
                onPress={event => {
                  event.stopPropagation();
                  onRepose();
                }}
                style={({ pressed }) => [styles.reposePill, pressed && styles.pressed]}
              >
                {isReposeLocked ? (
                  <CrownLockIcon size={10} color={tokens.accent} />
                ) : (
                  <Sparkle size={10} color="#FFFFFF" weight="fill" />
                )}
                <Text style={styles.reposePillText}>AI Repose</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ImageBackground>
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
  imageInner: {
    borderRadius: 22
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
    gap: 6,
    justifyContent: 'space-between'
  },
  topRightRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5
  },
  favoriteBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28
  },
  lockBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.78)',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28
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
    gap: 4
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'space-between'
  },
  framingMeta: {
    color: 'rgba(255, 255, 255, 0.76)',
    flex: 1,
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '600'
  },
  reposePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3
  },
  reposePillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }]
  }
});
