import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowCounterClockwise, Check, Sparkle, WarningCircle } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { Pose } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { triggerControlHaptic } from '../camera/cameraHaptics';
import { PoseAssetImage } from '../pose-collection/components/PoseAssetImage';
import { usePoseCatalog } from '../pose-collection/poseCollectionCatalog';
import { prefetchCollectionPoses } from '../pose-collection/poseImageCache';
import { matchPosesForScene } from './poseReferenceMatcher';
import { PoseReferenceSession, PoseSubjectOverride } from './poseSceneTypes';

const SUBJECT_FILTER_OPTIONS: Array<{ id: PoseSubjectOverride; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 1, label: 'Solo (1)' },
  { id: 2, label: 'Couple (2)' }
];

interface Props {
  session: PoseReferenceSession;
  onBack: () => void;
  onRetake: () => void;
  onConfirmPoses: (poses: Pose[], initialPose: Pose) => void;
}

export function PoseMatchReviewScreen({
  session,
  onBack,
  onRetake,
  onConfirmPoses
}: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, cardShadow, prefHaptic } = useV3Theme();

  const [subjectOverride, setSubjectOverride] = useState<PoseSubjectOverride>(
    session.initialSubjectOverride
  );
  const [disabledTags, setDisabledTags] = useState<string[]>([]);
  const [selectedPoseId, setSelectedPoseId] = useState<string | null>(null);

  const { poses: allPoses } = usePoseCatalog();

  const evaluation = useMemo(
    () =>
      matchPosesForScene(session.analysis, allPoses, {
        subjectOverride,
        disabledTags,
        maxResults: 12
      }),
    [allPoses, disabledTags, session.analysis, subjectOverride]
  );

  const selectedPose = useMemo(() => {
    if (evaluation.items.length === 0) return null;
    if (selectedPoseId) {
      const found = evaluation.items.find(item => item.pose.id === selectedPoseId);
      if (found) return found.pose;
    }
    return evaluation.items[0].pose;
  }, [evaluation.items, selectedPoseId]);

  useEffect(() => {
    setSubjectOverride(session.initialSubjectOverride);
    setDisabledTags([]);
    setSelectedPoseId(null);
  }, [session]);

  useEffect(() => {
    if (evaluation.items.length === 0) return;
    void prefetchCollectionPoses(evaluation.items.map(item => item.pose));
  }, [evaluation.items]);

  const toggleTag = (tag: string) => {
    triggerControlHaptic(prefHaptic);
    setDisabledTags(current =>
      current.includes(tag) ? current.filter(item => item !== tag) : [...current, tag]
    );
  };

  const handleConfirm = () => {
    if (!selectedPose || evaluation.items.length === 0) return;
    triggerControlHaptic(prefHaptic);
    void TrackingManager.studio.poseReferenceConfirm(selectedPose.id, evaluation.items.length);
    onConfirmPoses(
      evaluation.items.map(item => item.pose),
      selectedPose
    );
  };

  const bottomPad = Math.max(insets.bottom, 14);
  const dockHeightPad = bottomPad + 86;

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title={t('poses.refReviewTitle')}
          subtitle={t('poses.posesCount', { count: evaluation.items.length })}
          onBack={onBack}
          rightSlot={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retake scene photo"
              onPress={() => {
                triggerControlHaptic(prefHaptic);
                onRetake();
              }}
              style={({ pressed }) => [
                styles.retakePill,
                { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
                cardShadow,
                pressed && styles.pressed
              ]}
            >
              <ArrowCounterClockwise size={14} color={tokens.text} weight="bold" />
              <Text style={[styles.retakeText, { color: tokens.text }]}>
                {t('common.retake')}
              </Text>
            </Pressable>
          }
        />

        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: dockHeightPad }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Scene Summary Card */}
          <View
            style={[
              styles.card,
              styles.summaryCard,
              { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
              cardShadow
            ]}
          >
            <Image
              source={{ uri: session.capturedPhotoUri }}
              style={styles.sceneThumb}
              resizeMode="cover"
            />
            <View style={styles.summaryBody}>
              <View style={styles.summaryTitleRow}>
                <Sparkle size={14} color={tokens.accent} weight="fill" />
                <Text style={[styles.summaryEyebrow, { color: tokens.accentText }]}>
                  {t('poses.refSceneMatchBadge')}
                </Text>
              </View>
              <Text style={[styles.summaryText, { color: tokens.text }]} numberOfLines={3}>
                {session.analysis.sceneSummary}
              </Text>
              <Text style={[styles.summaryMeta, { color: tokens.muted }]} numberOfLines={1}>
                {session.analysis.primaryLocation.toUpperCase()} ·{' '}
                {session.analysis.environment.toUpperCase()}
              </Text>
            </View>
          </View>

          {/* Subject Count & Selectable Tags */}
          <View
            style={[
              styles.card,
              styles.filterCard,
              { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
              cardShadow
            ]}
          >
            <Text style={[styles.sectionLabel, { color: tokens.text }]}>
              {t('poses.refSubjectTags')}
            </Text>

            <View style={styles.subjectRow}>
              {SUBJECT_FILTER_OPTIONS.map(option => {
                const selected = option.id === subjectOverride;
                return (
                  <Pressable
                    key={String(option.id)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (option.id !== subjectOverride) {
                        triggerControlHaptic(prefHaptic);
                        setSubjectOverride(option.id);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.subjectChip,
                      selected
                        ? { backgroundColor: tokens.accent, borderColor: tokens.accent }
                        : { backgroundColor: tokens.chipBg, borderColor: tokens.chipBorder },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text
                      style={[
                        styles.subjectChipText,
                        { color: selected ? tokens.onAccent : tokens.muted }
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {evaluation.allSelectableTags.length > 0 ? (
              <View style={styles.tagsWrap}>
                {evaluation.allSelectableTags.map(tag => {
                  const isDisabled = disabledTags.includes(tag);
                  return (
                    <Pressable
                      key={tag}
                      accessibilityRole="button"
                      onPress={() => toggleTag(tag)}
                      style={({ pressed }) => [
                        styles.tagChip,
                        isDisabled
                          ? {
                              backgroundColor: tokens.chipBg,
                              borderColor: tokens.chipBorder,
                              opacity: 0.55
                            }
                          : {
                              backgroundColor: tokens.accentSoft,
                              borderColor: tokens.accentBorder
                            },
                        pressed && styles.pressed
                      ]}
                    >
                      <Text
                        style={[
                          styles.tagChipText,
                          {
                            color: isDisabled ? tokens.muted : tokens.accentText,
                            textDecorationLine: isDisabled ? 'line-through' : 'none'
                          }
                        ]}
                      >
                        #{tag}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Fallback Notices */}
          {evaluation.fallbackNotes.length > 0 ? (
            <View
              style={[
                styles.noticeBanner,
                {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accentBorder
                }
              ]}
            >
              <WarningCircle size={16} color={tokens.accent} weight="bold" />
              <Text style={[styles.noticeText, { color: tokens.text }]}>
                {evaluation.fallbackNotes.join(' ')}
              </Text>
            </View>
          ) : null}

          {/* Matched Valid Poses Grid or Empty State */}
          {evaluation.items.length === 0 ? (
            <View
              style={[
                styles.card,
                styles.emptyCard,
                { backgroundColor: tokens.card, borderColor: tokens.cardBorder },
                cardShadow
              ]}
            >
              <Text style={[styles.emptyTitle, { color: tokens.text }]}>
                {t('poses.refNo60Title')}
              </Text>
              <Text style={[styles.emptySubtitle, { color: tokens.muted }]}>
                {t('poses.refNo60Body')}
              </Text>
              <View style={styles.emptyActions}>
                {subjectOverride !== 'auto' || disabledTags.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      triggerControlHaptic(prefHaptic);
                      setSubjectOverride('auto');
                      setDisabledTags([]);
                    }}
                    style={({ pressed }) => [
                      styles.emptyBtn,
                      { backgroundColor: tokens.accent },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={[styles.emptyBtnText, { color: tokens.onAccent }]}>
                      {t('poses.filterReset')}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    triggerControlHaptic(prefHaptic);
                    onRetake();
                  }}
                  style={({ pressed }) => [
                    styles.emptyBtn,
                    { backgroundColor: tokens.chipBg, borderColor: tokens.chipBorder, borderWidth: 1 },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.emptyBtnText, { color: tokens.text }]}>
                    {t('poses.refRetakePhoto')}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <Text style={[styles.gridHeading, { color: tokens.muted }]}>
                Tap a starting pose · All {evaluation.items.length}{' '}
                {evaluation.items.length === 1 ? 'guide loads' : 'guides load'} in Camera
              </Text>

              <View style={styles.grid}>
                {evaluation.items.map(item => {
                  const isSelected = selectedPose?.id === item.pose.id;
                  return (
                    <Pressable
                      key={item.pose.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => {
                        triggerControlHaptic(prefHaptic);
                        setSelectedPoseId(item.pose.id);
                      }}
                      style={({ pressed }) => [
                        styles.poseCard,
                        {
                          borderColor: isSelected ? tokens.accent : tokens.cardBorder,
                          borderWidth: isSelected ? 2 : 1
                        },
                        pressed && styles.pressed
                      ]}
                    >
                      <View style={styles.poseImage}>
                        <PoseAssetImage
                          asset={item.pose.browsingImage}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          recyclingKey={item.pose.id}
                        />
                        <LinearGradient
                          colors={['rgba(0,0,0,0.34)', 'transparent', 'rgba(0,0,0,0.92)']}
                          locations={[0, 0.42, 1]}
                          style={StyleSheet.absoluteFill}
                        />

                        <View style={styles.poseTopRow}>
                          <View style={styles.scoreBadge}>
                            <Text style={styles.scoreBadgeText}>{item.matchPercent}%</Text>
                          </View>
                          {isSelected ? (
                            <View style={[styles.checkCircle, { backgroundColor: tokens.accent }]}>
                              <Check size={14} color={tokens.onAccent} weight="bold" />
                            </View>
                          ) : null}
                        </View>

                        <View style={styles.poseBottomBlock}>
                          <Text style={styles.poseTitle} numberOfLines={1}>
                            {item.pose.title}
                          </Text>
                          <Text style={styles.poseMeta} numberOfLines={1}>
                            {item.reason}
                          </Text>
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
        </ScrollView>

        {/* Sticky Bottom CTA */}
        <View
          style={[
            styles.bottomDock,
            {
              backgroundColor: tokens.card,
              borderTopColor: tokens.cardBorder,
              paddingBottom: bottomPad
            }
          ]}
        >
          <Pressable
            accessibilityRole="button"
            disabled={!selectedPose || evaluation.items.length === 0}
            onPress={handleConfirm}
            style={({ pressed }) => [
              styles.confirmBtn,
              { backgroundColor: tokens.accent },
              (!selectedPose || evaluation.items.length === 0) && styles.disabledBtn,
              pressed && styles.pressed
            ]}
          >
            <Text style={[styles.confirmBtnText, { color: tokens.onAccent }]}>
              OK · Open Pose Guide ({evaluation.items.length})
            </Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  retakePill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  retakeText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  scrollContent: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 6
  },
  card: {
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    padding: 12
  },
  summaryCard: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12
  },
  sceneThumb: {
    backgroundColor: '#0F172A',
    borderCurve: 'continuous',
    borderRadius: 14,
    height: 76,
    width: 64
  },
  summaryBody: {
    flex: 1,
    gap: 4,
    minWidth: 0
  },
  summaryTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5
  },
  summaryEyebrow: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  summaryText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18
  },
  summaryMeta: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '600'
  },
  filterCard: {
    gap: 10
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800'
  },
  subjectRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  subjectChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 6
  },
  subjectChipText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  tagChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  tagChipText: {
    fontSize: 12,
    fontWeight: '600'
  },
  noticeBanner: {
    alignItems: 'flex-start',
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17
  },
  gridHeading: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 2
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between'
  },
  poseCard: {
    aspectRatio: 0.74,
    backgroundColor: '#0F172A',
    borderCurve: 'continuous',
    borderRadius: 20,
    overflow: 'hidden',
    width: '48.4%'
  },
  poseImage: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 10
  },
  poseTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  scoreBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.70)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  scoreBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800'
  },
  checkCircle: {
    alignItems: 'center',
    borderRadius: 13,
    height: 26,
    justifyContent: 'center',
    width: 26
  },
  poseBottomBlock: {
    gap: 2
  },
  poseTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800'
  },
  poseMeta: {
    color: 'rgba(255,255,255,0.80)',
    fontSize: 11.5,
    fontWeight: '600'
  },
  bottomDock: {
    borderTopWidth: 1,
    bottom: 0,
    left: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    position: 'absolute',
    right: 0
  },
  confirmBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: 18
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '800'
  },
  emptyCard: {
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    paddingHorizontal: 20,
    paddingVertical: 24
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center'
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    textAlign: 'center'
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    marginTop: 6
  },
  emptyBtn: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9
  },
  emptyBtnText: {
    fontSize: 13,
    fontWeight: '700'
  },
  disabledBtn: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.98 }]
  }
});
