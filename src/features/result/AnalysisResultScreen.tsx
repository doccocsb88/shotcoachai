import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { AnalysisResult, getStoredGenerationUri } from '../../models/analysis';
import { Pose } from '../../models/pose';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { RecommendedPosesStrip } from './RecommendedPosesStrip';
import { usePoseRecommendations } from './usePoseRecommendations';

interface Props {
  result: AnalysisResult;
  onBack: () => void;
  onOpenPaywall: (suggestionIndex?: number) => void;
  onSelectSuggestion: (suggestionIndex: number) => void;
  onTryRecommendedPose?: (pose: Pose) => void;
  onReposeRecommendedPose?: (pose: Pose) => void;
}

function normalizeScore(raw: number | undefined, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  if (raw <= 10) return Math.round(raw * 10);
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function AnalysisResultScreen({
  result,
  onBack,
  onOpenPaywall,
  onSelectSuggestion,
  onTryRecommendedPose,
  onReposeRecommendedPose
}: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();
  const [_accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const {
    recommendations,
    isRefreshing: isRefreshingPoses,
    source: poseRecommendationSource
  } = usePoseRecommendations(result, { enabled: Boolean(onTryRecommendedPose) });

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const canUseSuggestion = (index: number) => {
    return Boolean(getStoredGenerationUri(result, index)) || UserManager.canUseSuggestion(index);
  };

  const v2Scores = result.coachAnalysisV2?.scores;
  const prodScores = result.productionAnalysis?.scores;
  const framingScore = normalizeScore(
    v2Scores?.composition_score ?? prodScores?.composition_score,
    89
  );
  const poseScore = normalizeScore(v2Scores?.pose_score ?? prodScores?.pose_score, 85);
  const lightScore = normalizeScore(
    v2Scores?.lighting_score ?? prodScores?.lighting_score,
    87
  );
  const overallScore = normalizeScore(
    v2Scores?.overall_aesthetic_score ?? prodScores?.overall_aesthetic_score,
    Math.round((framingScore + poseScore + lightScore) / 3)
  );

  const reportTrackedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (reportTrackedIdRef.current === result.analysisId) return;
    reportTrackedIdRef.current = result.analysisId;
    void TrackingManager.studio.reportView(result.suggestions.length, overallScore, false);
  }, [overallScore, result.analysisId, result.suggestions.length]);

  const poseViewTrackedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!onTryRecommendedPose || recommendations.length === 0) return;
    const viewKey = `${result.analysisId}:${poseRecommendationSource}`;
    if (poseViewTrackedKeyRef.current === viewKey) return;
    poseViewTrackedKeyRef.current = viewKey;
    void TrackingManager.studio.poseRecommendationView(
      'analysis_result',
      recommendations.length,
      poseRecommendationSource
    );
  }, [onTryRecommendedPose, poseRecommendationSource, recommendations.length, result.analysisId]);

  const handleSelectSuggestion = (index: number) => {
    const isLocked = !canUseSuggestion(index);
    void TrackingManager.studio.directionSelect(index, result.suggestions.length, isLocked);
    if (isLocked) {
      void TrackingManager.gate.hit('locked_direction', 'analysis_result', String(index));
      onOpenPaywall(index);
      return;
    }
    onSelectSuggestion(index);
  };

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title="AI Coach Report"
          subtitle={`${result.suggestions.length} DIRECTIONS READY`}
          onBack={onBack}
          rightSlot={
            <Pressable
              accessibilityRole="button"
              onPress={onBack}
              style={({ pressed }) => [
                styles.donePill,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                },
                pressed && styles.pressed
              ]}
            >
              <Text style={[styles.donePillText, { color: tokens.text }]}>Done</Text>
            </Pressable>
          }
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 12 }
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Double-Bezel Telemetry Scorecard */}
          <DoubleBezel coreStyle={styles.scorecardCore}>
            <View style={styles.scoreTopRow}>
              <Image
                source={{ uri: result.originalImageUri }}
                style={[styles.thumb, { borderColor: tokens.cardBorder }]}
                resizeMode="cover"
              />

              <View style={styles.scoreSummaryCol}>
                <View style={styles.overallRow}>
                  <Text style={[styles.overallLabel, { color: tokens.accentText }]}>
                    OVERALL SCORE
                  </Text>
                  <Text style={[styles.overallValue, { color: tokens.text }]}>
                    {overallScore}
                    <Text style={[styles.overallOutOf, { color: tokens.muted }]}>/100</Text>
                  </Text>
                </View>

                <Text style={[styles.assessmentText, { color: tokens.muted }]} selectable>
                  {result.overallAssessment}
                </Text>
              </View>
            </View>

            {/* 3 Telemetry Sub-Scores */}
            <View style={styles.subScoreGrid}>
              {(
                [
                  ['Framing', framingScore],
                  ['Pose', poseScore],
                  ['Lighting', lightScore]
                ] as const
              ).map(([label, val]) => (
                <View
                  key={label}
                  style={[
                    styles.subScoreChip,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <Text style={[styles.subScoreNum, { color: tokens.text }]}>{val}</Text>
                  <Text style={[styles.subScoreLabel, { color: tokens.muted }]}>
                    {label}
                  </Text>
                </View>
              ))}
            </View>
          </DoubleBezel>

          {/* 3 Creative Directions */}
          <View style={styles.directionsSection}>
            <Text style={[styles.sectionTitle, { color: tokens.text }]}>
              Choose a Creative Direction
            </Text>

            {result.suggestions.map((suggestion, index) => {
              const hasSavedEdit = Boolean(getStoredGenerationUri(result, index));
              const isLocked = !canUseSuggestion(index);

              return (
                <Pressable
                  key={index}
                  accessibilityRole="button"
                  onPress={() => handleSelectSuggestion(index)}
                  style={({ pressed }) => [
                    styles.directionCard,
                    {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                    cardShadow,
                    pressed && styles.pressedCard
                  ]}
                >
                  <View style={styles.directionHeader}>
                    <Text
                      numberOfLines={2}
                      style={[styles.directionTitle, { color: tokens.text }]}
                    >
                      {index + 1}. {suggestion.title}
                    </Text>

                    <View
                      style={[
                        styles.statusBadge,
                        hasSavedEdit || !isLocked
                          ? {
                              backgroundColor: tokens.accentSoft,
                              borderColor: tokens.accentBorder
                            }
                          : {
                              backgroundColor: tokens.chipBg,
                              borderColor: tokens.chipBorder
                            }
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          {
                            color:
                              hasSavedEdit || !isLocked
                                ? tokens.accentText
                                : tokens.muted
                          }
                        ]}
                      >
                        {hasSavedEdit ? 'SAVED' : isLocked ? 'PRO' : 'FREE'}
                      </Text>
                    </View>
                  </View>

                  {suggestion.concept ? (
                    <Text style={[styles.conceptText, { color: tokens.accentText }]}>
                      {suggestion.concept}
                    </Text>
                  ) : null}

                  {/* Composition & Camera Angle Monospace Tags */}
                  {(suggestion.composition ?? '').length > 0 ||
                  (suggestion.camera_angle ?? '').length > 0 ? (
                    <View style={styles.metaChipRow}>
                      {(suggestion.composition ?? '').length > 0 ? (
                        <View
                          style={[
                            styles.metaChip,
                            {
                              backgroundColor: tokens.chipBg,
                              borderColor: tokens.chipBorder
                            }
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[styles.metaChipText, { color: tokens.text }]}
                          >
                            {suggestion.composition}
                          </Text>
                        </View>
                      ) : null}

                      {(suggestion.camera_angle ?? '').length > 0 ? (
                        <View
                          style={[
                            styles.metaChip,
                            {
                              backgroundColor: tokens.chipBg,
                              borderColor: tokens.chipBorder
                            }
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[styles.metaChipText, { color: tokens.text }]}
                          >
                            {suggestion.camera_angle}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Bullet Changes */}
                  <View style={styles.changesList}>
                    {suggestion.changes.filter(Boolean).map((change, cIdx) => (
                      <Text
                        key={cIdx}
                        style={[styles.changeItem, { color: tokens.muted }]}
                      >
                        • {change}
                      </Text>
                    ))}
                  </View>

                  {/* Footer CTA Link */}
                  <View style={styles.directionFooter}>
                    <Text style={[styles.directionCtaText, { color: tokens.accentText }]}>
                      {isLocked
                        ? 'Unlock with PRO'
                        : hasSavedEdit
                          ? 'Open Saved Preview'
                          : 'Generate Interactive Preview'}
                    </Text>
                    <ArrowRight size={14} color={tokens.accentText} weight="bold" />
                  </View>
                </Pressable>
              );
            })}
          </View>

          {onTryRecommendedPose && recommendations.length > 0 ? (
            <RecommendedPosesStrip
              recommendations={recommendations}
              isRefreshing={isRefreshingPoses}
              source={poseRecommendationSource}
              layout="horizontal"
              reposeLocked={!UserManager.canUseAiRepose()}
              onSelectPose={(item, rank) => {
                void TrackingManager.studio.poseRecommendationSelect(
                  item.pose.id,
                  rank,
                  'analysis_result',
                  item.source
                );
                onTryRecommendedPose(item.pose);
              }}
              onReposePose={
                onReposeRecommendedPose
                  ? item => onReposeRecommendedPose(item.pose)
                  : undefined
              }
            />
          ) : null}
        </ScrollView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  donePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 6
  },
  donePillText: {
    fontSize: 12.5,
    fontWeight: '800'
  },
  scroll: {
    flex: 1
  },
  scrollContent: {
    gap: 18,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  scorecardCore: {
    gap: 12,
    padding: 14
  },
  scoreTopRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12
  },
  thumb: {
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    height: 68,
    width: 68
  },
  scoreSummaryCol: {
    flex: 1,
    gap: 4,
    minWidth: 0
  },
  overallRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  overallLabel: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  overallValue: {
    fontFamily: monoFont,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
    fontWeight: '900'
  },
  overallOutOf: {
    fontSize: 11.5,
    fontWeight: '600'
  },
  assessmentText: {
    fontSize: 12.5,
    lineHeight: 18
  },
  subScoreGrid: {
    flexDirection: 'row',
    gap: 8
  },
  subScoreChip: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 13,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingVertical: 8
  },
  subScoreNum: {
    fontFamily: monoFont,
    fontSize: 14.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  subScoreLabel: {
    fontSize: 11.5,
    fontWeight: '600'
  },
  directionsSection: {
    gap: 10
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  directionCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    gap: 9,
    padding: 15
  },
  directionHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between'
  },
  directionTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 19
  },
  statusBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  statusBadgeText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
  },
  conceptText: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17.5
  },
  metaChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  metaChip: {
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: '100%',
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  metaChipText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '600'
  },
  changesList: {
    gap: 4
  },
  changeItem: {
    fontSize: 12.5,
    lineHeight: 18
  },
  directionFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4
  },
  directionCtaText: {
    fontSize: 12.5,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.72
  },
  pressedCard: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }]
  }
});
