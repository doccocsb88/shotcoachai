import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ForegroundToast } from '../../components/common/ForegroundToast';
import { PrimaryButton } from '../../components/common/PrimaryButton';
import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { AnalysisResult } from '../../models/analysis';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserManager } from '../../services/user/UserManager';
import { useAnalyzePhoto } from './useAnalyzePhoto';

interface Props {
  onComplete: (result: AnalysisResult) => void;
  onBack: () => void;
  onCancel: () => void;
}

const statuses = [
  'Preparing full-resolution frame',
  'Mapping subject posture & horizon geometry',
  'Scoring exposure, shadows & color balance',
  'Synthesizing 3 identity-safe studio directions',
  'Archiving telemetry scorecard'
];

const statusScheduleMs = [0, 2800, 14000, 30000, 50000];
const SCAN_STAGE_HEIGHT = 248;

export function AnalyzingScreen({ onComplete, onBack, onCancel }: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();

  const photo = useAnalysisStore(state => state.currentPhoto);
  const error = useAnalysisStore(state => state.error);
  const setError = useAnalysisStore(state => state.setError);
  const { analyze } = useAnalyzePhoto();

  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const scanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (error || reduceMotion) {
      scanAnim.stopAnimation();
      scanAnim.setValue(0.45);
      return;
    }

    scanAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnim, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true
        }),
        Animated.timing(scanAnim, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true
        })
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [error, reduceMotion, scanAnim]);

  useEffect(() => {
    if (error) return undefined;

    setStep(0);
    const timers = statusScheduleMs.slice(1).map((delayMs, index) =>
      setTimeout(() => {
        setStep(index + 1);
      }, delayMs)
    );
    return () => timers.forEach(clearTimeout);
  }, [error, attempt]);

  useEffect(() => {
    if (!photo) return;
    const isRetry = attempt > 0;
    const startMs = Date.now();
    void TrackingManager.studio.analysisStart(isRetry);
    let mounted = true;
    const abortController = new AbortController();

    analyze(photo.uri, photo.mimeType, abortController.signal)
      .then(async result => {
        if (!mounted || abortController.signal.aborted) return;
        await UserManager.trackCaptureCompleted();
        if (!mounted || abortController.signal.aborted) return;
        void TrackingManager.studio.analysisSuccess(
          result.suggestions.length,
          Date.now() - startMs
        );
        onComplete(result);
      })
      .catch(analysisError => {
        if (!mounted || abortController.signal.aborted) return;
        void TrackingManager.studio.analysisFail(analysisError, Date.now() - startMs);
      });

    return () => {
      mounted = false;
      abortController.abort();
    };
  }, [analyze, attempt, onComplete, photo]);

  const retry = () => {
    setStep(0);
    setError(undefined);
    setAttempt(value => value + 1);
  };

  if (!photo) {
    return (
      <Screen scroll={false}>
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          <SubHeader
            title="Optical Analysis"
            subtitle="NO FRAME LOADED"
            onBack={onBack}
          />
          <View style={styles.emptyWrap}>
            <Text style={[styles.emptyTitle, { color: tokens.text }]}>
              No photo selected
            </Text>
            <PrimaryButton title="Back" onPress={onBack} variant="secondary" />
          </View>
        </View>
      </Screen>
    );
  }

  const scanTranslateY = scanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, SCAN_STAGE_HEIGHT - 16]
  });

  const progressPct = Math.min(96, 18 + step * 20);

  return (
    <Screen scroll={false}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: tokens.bg,
            paddingBottom: Math.max(insets.bottom, 20)
          }
        ]}
      >
        <SubHeader
          title="Optical Analysis"
          subtitle={error ? 'CONNECTION INTERRUPTED' : 'PROCESSING FRAME'}
          onBack={() => {
            setError(undefined);
            onBack();
          }}
        />

        <View style={styles.contentWrap}>
          {/* Optical Laser Scan Stage */}
          <DoubleBezel coreStyle={styles.scanBezelCore}>
            <View style={styles.scanStage}>
              <Image
                source={{ uri: photo.uri }}
                style={[
                  styles.scanImage,
                  error ? styles.scanImageError : styles.scanImageActive
                ]}
                resizeMode="cover"
              />

              {!error ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.scanBeam,
                    {
                      backgroundColor: tokens.accent,
                      shadowColor: tokens.accent,
                      transform: [{ translateY: scanTranslateY }]
                    }
                  ]}
                />
              ) : null}

              <View style={styles.statusOverlayPill}>
                <Text style={styles.statusOverlayText}>
                  {error ? 'ERR_INTERRUPTED' : `SCANNING · ${progressPct}%`}
                </Text>
              </View>
            </View>
          </DoubleBezel>

          {error ? (
            /* Composed Error State */
            <View
              style={[
                styles.machinedCard,
                styles.errorCard,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow
              ]}
            >
              <Text style={[styles.errorTitle, { color: tokens.text }]}>
                Connection interrupted
              </Text>
              <ScrollView
                style={styles.errorBodyScroll}
                bounces={false}
                showsVerticalScrollIndicator={false}
              >
                <Text style={[styles.errorBody, { color: tokens.muted }]} selectable>
                  {error ||
                    "We couldn't complete the optical analysis. Your photo is untouched and ready to retry."}
                </Text>
              </ScrollView>

              <View style={styles.errorActionsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setError(undefined);
                    onBack();
                  }}
                  style={({ pressed }) => [
                    styles.secondaryHalfBtn,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.secondaryHalfText, { color: tokens.text }]}>
                    Back to Photo
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={retry}
                  style={({ pressed }) => [
                    styles.primaryHalfBtn,
                    { backgroundColor: tokens.accent },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.primaryHalfText, { color: tokens.onAccent }]}>
                    Retry Scan
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  setError(undefined);
                  onCancel();
                }}
              >
                <Text style={[styles.cancelLink, { color: tokens.muted }]}>
                  Return to Studio Home
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Telemetry Progress Checklist */}
              <View
                style={[
                  styles.machinedCard,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  },
                  cardShadow
                ]}
              >
                {statuses.map((label, idx) => {
                  const done = idx < step;
                  const current = idx === step;
                  return (
                    <View key={label} style={styles.stepRow}>
                      <View
                        style={[
                          styles.stepCircle,
                          done
                            ? {
                                backgroundColor: tokens.accent,
                                borderColor: tokens.accent
                              }
                            : current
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
                            styles.stepCircleText,
                            {
                              color: done
                                ? tokens.onAccent
                                : current
                                  ? tokens.accentText
                                  : tokens.muted
                            }
                          ]}
                        >
                          {done ? '✓' : `${idx + 1}`}
                        </Text>
                      </View>

                      <Text
                        numberOfLines={1}
                        style={[
                          styles.stepLabel,
                          {
                            color: done || current ? tokens.text : tokens.muted,
                            fontWeight: done || current ? '700' : '500'
                          }
                        ]}
                      >
                        {label}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <ForegroundToast
                message="Running Optical AI Coach…"
                subtitle="Keep ShotCoach open while your 3 directions are synthesized."
              />
            </>
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  contentWrap: {
    flex: 1,
    gap: 16,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4
  },
  scanBezelCore: {
    padding: 9
  },
  scanStage: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    height: SCAN_STAGE_HEIGHT,
    overflow: 'hidden',
    position: 'relative'
  },
  scanImage: {
    height: '100%',
    width: '100%'
  },
  scanImageActive: {
    opacity: 0.86
  },
  scanImageError: {
    opacity: 0.42
  },
  scanBeam: {
    height: 3.5,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 10,
    elevation: 6
  },
  statusOverlayPill: {
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    left: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    position: 'absolute',
    top: 12
  },
  statusOverlayText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '700'
  },
  machinedCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    gap: 11,
    padding: 15
  },
  stepRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10
  },
  stepCircle: {
    alignItems: 'center',
    borderRadius: 11,
    borderWidth: 1,
    height: 22,
    justifyContent: 'center',
    width: 22
  },
  stepCircleText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  stepLabel: {
    flex: 1,
    fontSize: 12.5
  },
  errorCard: {
    alignItems: 'center',
    gap: 12,
    padding: 18
  },
  errorTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center'
  },
  errorBodyScroll: {
    maxHeight: 160,
    width: '100%'
  },
  errorBody: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center'
  },
  errorActionsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 4,
    width: '100%'
  },
  secondaryHalfBtn: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12
  },
  secondaryHalfText: {
    fontSize: 13,
    fontWeight: '800'
  },
  primaryHalfBtn: {
    alignItems: 'center',
    borderRadius: 999,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12
  },
  primaryHalfText: {
    fontSize: 13,
    fontWeight: '800'
  },
  cancelLink: {
    fontSize: 12,
    fontWeight: '700',
    paddingTop: 4,
    textDecorationLine: 'underline'
  },
  emptyWrap: {
    alignItems: 'center',
    flex: 1,
    gap: 16,
    justifyContent: 'center',
    padding: 24
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.75
  }
});
