import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Camera, Sparkle } from 'phosphor-react-native';

import { CrownLockIcon } from '../../components/icons/CrownLockIcon';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import {
  PoseRecommendationEngineSource,
  RecommendedPoseItem
} from '../../services/coach/poseRecommendationEngine';

interface Props {
  recommendations: RecommendedPoseItem[];
  isRefreshing?: boolean;
  source: PoseRecommendationEngineSource;
  layout?: 'horizontal' | 'vertical';
  onSelectPose: (item: RecommendedPoseItem, rank: number) => void;
  onReposePose?: (item: RecommendedPoseItem, rank: number) => void;
  reposeLocked?: boolean;
}

function formatAngleBadge(angle: string): string {
  return angle.replace(/_/g, ' ').toUpperCase();
}

export function RecommendedPosesStrip({
  recommendations,
  isRefreshing = false,
  source,
  layout = 'horizontal',
  onSelectPose,
  onReposePose,
  reposeLocked = false
}: Props) {
  const { tokens, cardShadow } = useV3Theme();

  if (recommendations.length === 0) {
    return null;
  }

  const badgeText = isRefreshing
    ? 'REFINING WITH AI…'
    : source === 'api'
      ? 'AI MATCHED'
      : 'SMART MATCH';

  const renderCard = (item: RecommendedPoseItem, index: number) => {
    const isHorizontal = layout === 'horizontal';
    return (
      <Pressable
        key={item.pose.id}
        accessibilityRole="button"
        accessibilityLabel={`Try pose ${item.pose.title}`}
        onPress={() => onSelectPose(item, index)}
        style={({ pressed }) => [
          styles.card,
          isHorizontal ? styles.cardHorizontal : styles.cardVertical,
          {
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder
          },
          cardShadow,
          pressed && styles.pressed
        ]}
      >
        {isHorizontal ? (
          <>
            <View style={[styles.thumbWrapHorizontal, { backgroundColor: tokens.chipBg }]}>
              <Image
                source={item.pose.browsingImage.source}
                style={styles.thumbImage}
                resizeMode="cover"
              />
              <View
                style={[
                  styles.anglePill,
                  {
                    backgroundColor: 'rgba(6, 8, 12, 0.76)',
                    borderColor: 'rgba(255, 255, 255, 0.16)'
                  }
                ]}
              >
                <Text style={styles.anglePillText}>
                  {formatAngleBadge(item.pose.cameraAngle)}
                </Text>
              </View>
            </View>

            <View style={styles.cardBody}>
              <Text numberOfLines={1} style={[styles.poseTitle, { color: tokens.text }]}>
                {item.pose.title}
              </Text>
              <Text numberOfLines={2} style={[styles.poseReason, { color: tokens.muted }]}>
                {item.reason}
              </Text>
              <Text numberOfLines={1} style={[styles.angleTip, { color: tokens.tertiary }]}>
                {item.angleTip}
              </Text>
            </View>

            <View style={styles.actionRow}>
              <View
                style={[
                  styles.tryPill,
                  {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accentBorder
                  }
                ]}
              >
                <Camera size={13} color={tokens.accentText} weight="bold" />
                <Text style={[styles.tryPillText, { color: tokens.accentText }]}>Try Live</Text>
              </View>

              {onReposePose ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`AI Repose using ${item.pose.title}`}
                  hitSlop={4}
                  onPress={event => {
                    event.stopPropagation();
                    onReposePose(item, index);
                  }}
                  style={({ pressed }) => [
                    styles.reposePill,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    },
                    pressed && styles.pressed
                  ]}
                >
                  {reposeLocked ? (
                    <CrownLockIcon size={12} color={tokens.accentText} />
                  ) : (
                    <Sparkle size={12} color={tokens.text} weight="fill" />
                  )}
                  <Text style={[styles.tryPillText, { color: tokens.text }]}>Repose</Text>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : (
          <View style={styles.verticalRow}>
            <Image
              source={item.pose.browsingImage.source}
              style={[styles.thumbVertical, { borderColor: tokens.cardBorder }]}
              resizeMode="cover"
            />
            <View style={styles.verticalContent}>
              <View style={styles.verticalHeaderRow}>
                <Text numberOfLines={1} style={[styles.poseTitle, { color: tokens.text, flex: 1 }]}>
                  {item.pose.title}
                </Text>
                <View
                  style={[
                    styles.verticalAngleBadge,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <Text style={[styles.verticalAngleText, { color: tokens.muted }]}>
                    {formatAngleBadge(item.pose.cameraAngle)}
                  </Text>
                </View>
              </View>
              <Text numberOfLines={2} style={[styles.poseReason, { color: tokens.muted }]}>
                {item.reason}
              </Text>
              <View style={styles.verticalFooter}>
                <Text numberOfLines={1} style={[styles.angleTip, { color: tokens.tertiary, flex: 1 }]}>
                  {item.angleTip}
                </Text>
                <View style={styles.verticalActions}>
                  {onReposePose ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`AI Repose using ${item.pose.title}`}
                      hitSlop={4}
                      onPress={event => {
                        event.stopPropagation();
                        onReposePose(item, index);
                      }}
                      style={({ pressed }) => [
                        styles.reposePillCompact,
                        {
                          backgroundColor: tokens.chipBg,
                          borderColor: tokens.chipBorder
                        },
                        pressed && styles.pressed
                      ]}
                    >
                      {reposeLocked ? (
                        <CrownLockIcon size={11} color={tokens.accentText} />
                      ) : (
                        <Sparkle size={11} color={tokens.text} weight="fill" />
                      )}
                      <Text style={[styles.tryPillText, { color: tokens.text }]}>Repose</Text>
                    </Pressable>
                  ) : null}
                  <View
                    style={[
                      styles.tryPillCompact,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accentBorder
                      }
                    ]}
                  >
                    <Camera size={12} color={tokens.accentText} weight="bold" />
                    <Text style={[styles.tryPillText, { color: tokens.accentText }]}>Try Live</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={[styles.sectionTitle, { color: tokens.text }]}>
            Try These Poses Live
          </Text>
          <Text style={[styles.sectionSubtitle, { color: tokens.muted }]}>
            Open camera with matching silhouette guidance
          </Text>
        </View>

        <View
          style={[
            styles.sourceBadge,
            {
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accentBorder
            }
          ]}
        >
          <Sparkle size={11} color={tokens.accentText} weight="fill" />
          <Text style={[styles.sourceBadgeText, { color: tokens.accentText }]}>
            {badgeText}
          </Text>
        </View>
      </View>

      {layout === 'horizontal' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalList}
        >
          {recommendations.map((item, index) => renderCard(item, index))}
        </ScrollView>
      ) : (
        <View style={styles.verticalList}>
          {recommendations.map((item, index) => renderCard(item, index))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10
  },
  headerRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between'
  },
  titleWrap: {
    flex: 1,
    gap: 2
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  sectionSubtitle: {
    fontSize: 12,
    lineHeight: 16
  },
  sourceBadge: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4
  },
  sourceBadgeText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  horizontalList: {
    gap: 10,
    paddingRight: 4
  },
  verticalList: {
    gap: 10
  },
  card: {
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1
  },
  cardHorizontal: {
    gap: 9,
    justifyContent: 'space-between',
    padding: 10,
    width: 214
  },
  cardVertical: {
    padding: 10
  },
  thumbWrapHorizontal: {
    borderCurve: 'continuous',
    borderRadius: 14,
    height: 126,
    overflow: 'hidden',
    position: 'relative',
    width: '100%'
  },
  thumbImage: {
    height: '100%',
    width: '100%'
  },
  anglePill: {
    borderRadius: 999,
    borderWidth: 1,
    bottom: 7,
    left: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    position: 'absolute'
  },
  anglePillText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  cardBody: {
    gap: 3
  },
  poseTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 17
  },
  poseReason: {
    fontSize: 12,
    lineHeight: 16
  },
  angleTip: {
    fontSize: 11,
    lineHeight: 14
  },
  actionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  tryPill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  reposePill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6
  },
  tryPillCompact: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5
  },
  reposePillCompact: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5
  },
  verticalActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  tryPillText: {
    fontSize: 11.5,
    fontWeight: '800'
  },
  verticalRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10
  },
  thumbVertical: {
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    height: 88,
    width: 72
  },
  verticalContent: {
    flex: 1,
    gap: 4,
    minWidth: 0
  },
  verticalHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  verticalAngleBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  verticalAngleText: {
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '700'
  },
  verticalFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 2
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }]
  }
});
