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
import { LinearGradient } from 'expo-linear-gradient';
import { BookmarkSimple, Camera } from 'phosphor-react-native';

import { monoFont } from '../../../constants/theme';
import { useI18n } from '../../../i18n';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { PoseAsset } from '../../../models/pose';
import { formatCollectionSubtitle } from '../poseCollectionCatalog';
import type { PoseCollectionLayoutMode } from '../poseSavedStore';
import { PoseAssetImage } from './PoseAssetImage';

interface Props {
  id: string;
  title: string;
  subtitle: string;
  poseCount: number;
  coverImage: PoseAsset;
  outlineImage?: PoseAsset;
  secondPoseImage?: PoseAsset;
  secondOutlineImage?: PoseAsset;
  kindLabel: string;
  framingMeta: string;
  difficultyLabel?: string;
  howToPose?: string;
  layout: PoseCollectionLayoutMode;
  showGuides: boolean;
  isSaved: boolean;
  onPress: (collectionId: string) => void;
  onToggleSave: (collectionId: string) => void;
  onQuickShoot?: (collectionId: string) => void;
  style?: StyleProp<ViewStyle>;
}

function CollectionCardInner({
  id,
  title,
  subtitle,
  poseCount,
  coverImage,
  outlineImage,
  secondPoseImage,
  secondOutlineImage,
  kindLabel,
  framingMeta,
  difficultyLabel,
  howToPose,
  layout,
  showGuides,
  isSaved,
  onPress,
  onToggleSave,
  onQuickShoot,
  style
}: Props) {
  const { t } = useI18n();
  const { tokens, cardShadow } = useV3Theme();

  const metaLine = framingMeta
    ? `${framingMeta} · ${poseCount}p`
    : formatCollectionSubtitle(poseCount, subtitle);

  const handleBookmarkPress = (event: GestureResponderEvent) => {
    event.stopPropagation();
    onToggleSave(id);
  };

  const handleShootPress = (event: GestureResponderEvent) => {
    event.stopPropagation();
    onQuickShoot?.(id);
  };

  if (layout === 'grid') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${kindLabel}, ${metaLine}`}
        onPress={() => onPress(id)}
        style={({ pressed }) => [
          styles.gridCard,
          {
            borderColor: tokens.cardBorder
          },
          cardShadow,
          style,
          pressed && styles.pressed
        ]}
      >
        <PoseAssetImage
          asset={coverImage}
          style={styles.fillImage}
          contentFit="cover"
          recyclingKey={`${id}__cover`}
        />

        {showGuides && outlineImage ? (
          <>
            <PoseAssetImage
              asset={outlineImage}
              style={styles.outlineOverlay}
              contentFit="cover"
              transition={80}
              recyclingKey={`${id}__outline`}
            />
            <View pointerEvents="none" style={styles.reticleFrame}>
              <View style={[styles.reticleCorner, styles.reticleTopLeft, { borderColor: tokens.reticle }]} />
              <View style={[styles.reticleCorner, styles.reticleBottomRight, { borderColor: tokens.reticle }]} />
            </View>
          </>
        ) : null}

        <LinearGradient
          colors={['rgba(6, 8, 12, 0.34)', 'transparent', 'rgba(6, 8, 12, 0.88)']}
          locations={[0, 0.38, 1]}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.gridTopRow}>
          <View style={styles.gridCategoryPill}>
            <Text numberOfLines={1} style={styles.gridCategoryText}>
              {kindLabel}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isSaved ? `Remove ${title} from saved` : `Save ${title}`}
            accessibilityState={{ selected: isSaved }}
            onPress={handleBookmarkPress}
            style={({ pressed }) => [styles.gridSaveHit, pressed && styles.pressedIcon]}
          >
            <View
              style={[
                styles.gridSaveCircle,
                isSaved && {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.accent
                }
              ]}
            >
              <BookmarkSimple
                size={15}
                color={isSaved ? tokens.onAccent : '#FFFFFF'}
                weight={isSaved ? 'fill' : 'bold'}
              />
            </View>
          </Pressable>
        </View>

        <View style={styles.gridBottom}>
          <Text numberOfLines={2} style={styles.gridTitle}>
            {title}
          </Text>
          <Text numberOfLines={1} style={styles.gridMeta}>
            {metaLine}
          </Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${kindLabel}, ${framingMeta || subtitle}, ${poseCount} poses`}
      onPress={() => onPress(id)}
      style={({ pressed }) => [
        styles.dualCard,
        {
          backgroundColor: tokens.card,
          borderColor: tokens.cardBorder
        },
        cardShadow,
        style,
        pressed && styles.pressed
      ]}
    >
      <View style={styles.dualMediaRow}>
        <View style={styles.dualPane}>
          <PoseAssetImage
            asset={coverImage}
            style={styles.fillImage}
            contentFit="cover"
            recyclingKey={`${id}__dual_1`}
          />
          {showGuides && outlineImage ? (
            <PoseAssetImage
              asset={outlineImage}
              style={styles.outlineOverlay}
              contentFit="cover"
              transition={80}
              recyclingKey={`${id}__dual_1_outline`}
            />
          ) : null}
          <View style={styles.dualPanePill}>
            <Text style={styles.dualPanePillText}>{t('poses.poseNumber')}</Text>
          </View>
        </View>

        <View style={styles.dualPane}>
          <PoseAssetImage
            asset={secondPoseImage ?? coverImage}
            style={[styles.fillImage, showGuides && styles.dimmedPhoto]}
            contentFit="cover"
            recyclingKey={`${id}__dual_2`}
          />
          {secondOutlineImage ?? outlineImage ? (
            <PoseAssetImage
              asset={(secondOutlineImage ?? outlineImage) as PoseAsset}
              style={[styles.outlineOverlay, { opacity: showGuides ? 0.96 : 0.72 }]}
              contentFit="cover"
              transition={80}
              recyclingKey={`${id}__dual_2_outline`}
            />
          ) : null}
          <View style={styles.dualPanePill}>
            <Text style={styles.dualPanePillText}>
              {showGuides ? 'Outline 02' : 'Pose 02 + Guide'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.dualMetaTop}>
        <View style={styles.dualBadgesRow}>
          <View
            style={[
              styles.dualBadgeSolid,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              }
            ]}
          >
            <Text style={[styles.dualBadgeText, { color: tokens.accentText }]}>
              {kindLabel}
            </Text>
          </View>

          {framingMeta ? (
            <View
              style={[
                styles.dualBadgeNeutral,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                }
              ]}
            >
              <Text style={[styles.dualBadgeText, { color: tokens.muted }]}>
                {framingMeta}
              </Text>
            </View>
          ) : null}

          {difficultyLabel ? (
            <View
              style={[
                styles.dualBadgeNeutral,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                }
              ]}
            >
              <Text style={[styles.dualBadgeText, { color: tokens.muted }]}>
                {difficultyLabel}
              </Text>
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isSaved ? `Remove ${title} from saved` : `Save ${title}`}
          accessibilityState={{ selected: isSaved }}
          onPress={handleBookmarkPress}
          style={({ pressed }) => [
            styles.dualSaveButton,
            isSaved
              ? {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accentBorder
                }
              : {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                },
            pressed && styles.pressedIcon
          ]}
        >
          <BookmarkSimple
            size={17}
            color={isSaved ? tokens.accentText : tokens.text}
            weight={isSaved ? 'fill' : 'bold'}
          />
        </Pressable>
      </View>

      <Text numberOfLines={1} style={[styles.dualTitle, { color: tokens.text }]}>
        {title}
      </Text>

      {howToPose ? (
        <Text numberOfLines={2} style={[styles.dualTip, { color: tokens.muted }]}>
          {howToPose}
        </Text>
      ) : null}

      <View style={styles.dualFooter}>
        <Text style={[styles.dualCountText, { color: tokens.muted }]}>
          {poseCount} SILHOUETTE GUIDES
        </Text>

        {onQuickShoot ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Shoot ${title} in pose camera`}
            onPress={handleShootPress}
            style={({ pressed }) => [
              styles.shootButton,
              { backgroundColor: tokens.accent },
              pressed && styles.pressed
            ]}
          >
            <Camera size={15} color={tokens.onAccent} weight="bold" />
            <Text style={[styles.shootButtonText, { color: tokens.onAccent }]}>
              {t('poses.shoot')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

export const CollectionCard = memo(CollectionCardInner);

const styles = StyleSheet.create({
  gridCard: {
    aspectRatio: 0.75,
    backgroundColor: '#0F172A',
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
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
    opacity: 0.94,
    width: '100%'
  },
  dimmedPhoto: {
    opacity: 0.35
  },
  reticleFrame: {
    ...StyleSheet.absoluteFillObject,
    bottom: 44,
    left: 10,
    right: 10,
    top: 44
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
  gridTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 8,
    position: 'absolute',
    right: 4,
    top: 4,
    zIndex: 3
  },
  gridCategoryPill: {
    backgroundColor: 'rgba(10, 15, 24, 0.74)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  gridCategoryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700'
  },
  gridSaveHit: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  gridSaveCircle: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 15, 24, 0.65)',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 16,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    width: 32
  },
  gridBottom: {
    bottom: 10,
    gap: 3,
    left: 10,
    position: 'absolute',
    right: 10,
    zIndex: 3
  },
  gridTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 18
  },
  gridMeta: {
    color: 'rgba(255, 255, 255, 0.90)',
    fontSize: 12,
    fontWeight: '600'
  },
  dualCard: {
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 12
  },
  dualMediaRow: {
    flexDirection: 'row',
    gap: 8,
    height: 132
  },
  dualPane: {
    backgroundColor: '#0B1018',
    borderCurve: 'continuous',
    borderRadius: 12,
    flex: 1,
    overflow: 'hidden',
    position: 'relative'
  },
  dualPanePill: {
    backgroundColor: 'rgba(6, 8, 12, 0.78)',
    borderRadius: 6,
    bottom: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    position: 'absolute'
  },
  dualPanePillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700'
  },
  dualMetaTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between'
  },
  dualBadgesRow: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  dualBadgeSolid: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  dualBadgeNeutral: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  dualBadgeText: {
    fontSize: 12,
    fontWeight: '700'
  },
  dualSaveButton: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 12,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  dualTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.25
  },
  dualTip: {
    fontSize: 13,
    lineHeight: 18.5
  },
  dualFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 2
  },
  dualCountText: {
    fontFamily: monoFont,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '700'
  },
  shootButton: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 12,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14
  },
  shootButtonText: {
    fontSize: 13,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }]
  },
  pressedIcon: {
    opacity: 0.78
  }
});
