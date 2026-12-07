import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crown } from 'phosphor-react-native';

import { PrimaryButton } from '../../components/common/PrimaryButton';
import { SegmentedSwitch } from '../../components/common/SegmentedSwitch';
import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import {
  getPhotoAiTool,
  PHOTO_AI_TOOLS,
  PhotoAiTool,
  PhotoAiToolId
} from '../../models/photoAiTool';
import {
  getAiProcessingConsent,
  setAiProcessingConsent
} from '../../services/storage/aiProcessingConsentStorage';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { getFreeCaptureLimit } from '../../services/user/usageLimits';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { buildDirectEditInstruction } from './buildDirectEditInstruction';
import { AiProcessingConsentModal } from './components/AiProcessingConsentModal';

interface Props {
  onBack: () => void;
  onAnalyze: () => void;
  onOpenRecipes: () => void;
  onOpenPaywall: (toolId?: string) => void;
  initialStep?: PreviewStep;
}

type PreviewStep = 'flows' | 'instructions';
type PreviewFlowMode = 'coach' | 'tool';

export type { PreviewStep };

const directTools = PHOTO_AI_TOOLS.filter(tool => tool.id !== 'ai_coach');

export function PhotoPreviewScreen({
  onBack,
  onAnalyze,
  onOpenRecipes,
  onOpenPaywall
}: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();

  const photo = useAnalysisStore(state => state.currentPhoto);
  const selectedToolId = useAnalysisStore(state => state.selectedPhotoAiTool);
  const setSelectedTool = useAnalysisStore(state => state.setSelectedPhotoAiTool);
  const setSelectedEdit = useAnalysisStore(state => state.setSelectedPhotoAiEdit);
  const setSelectedInstruction = useAnalysisStore(state => state.setSelectedPhotoAiInstruction);

  const [lastDirectToolId, setLastDirectToolId] = useState<PhotoAiToolId>(
    selectedToolId !== 'ai_coach' ? selectedToolId : 'enhance_photo'
  );
  const [instruction, setInstruction] = useState('');
  const [selectedQuickSuggestion, setSelectedQuickSuggestion] = useState<string | null>(null);
  const [hasAiProcessingConsent, setHasAiProcessingConsent] = useState<boolean | null>(null);
  const [isConsentVisible, setConsentVisible] = useState(false);
  const [_accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const toolStripRef = useRef<ScrollView | null>(null);
  const toolPillLayoutsRef = useRef<Partial<Record<PhotoAiToolId, { x: number; width: number }>>>({});
  const toolStripWidthRef = useRef(0);
  const previewTrackedRef = useRef(false);

  const flowMode: PreviewFlowMode = selectedToolId === 'ai_coach' ? 'coach' : 'tool';
  const activeDirectTool = getPhotoAiTool(
    selectedToolId === 'ai_coach' ? lastDirectToolId : selectedToolId
  );

  useEffect(() => {
    if (selectedToolId !== 'ai_coach') {
      setLastDirectToolId(selectedToolId);
    }
  }, [selectedToolId]);

  useEffect(() => {
    if (previewTrackedRef.current) return;
    previewTrackedRef.current = true;
    void TrackingManager.studio.previewView(
      selectedToolId === 'ai_coach' ? 'ai_coach_critique' : 'darkroom_tool',
      selectedToolId
    );
  }, [selectedToolId]);

  const scrollActiveToolIntoView = useCallback((toolId: PhotoAiToolId, animated: boolean) => {
    const layout = toolPillLayoutsRef.current[toolId];
    const stripWidth = toolStripWidthRef.current;
    if (!layout || stripWidth <= 0) {
      return;
    }
    const targetX = Math.max(0, layout.x - (stripWidth - layout.width) / 2);
    toolStripRef.current?.scrollTo({ x: targetX, animated });
  }, []);

  useEffect(() => {
    const firstPreset = activeDirectTool.quickSuggestions?.[0] ?? null;
    setSelectedQuickSuggestion(firstPreset);
    setInstruction(firstPreset ?? '');
  }, [activeDirectTool.id]);

  useEffect(() => {
    if (flowMode !== 'tool') return;
    const timeoutId = setTimeout(() => {
      scrollActiveToolIntoView(activeDirectTool.id, true);
    }, 30);
    return () => clearTimeout(timeoutId);
  }, [activeDirectTool.id, flowMode, scrollActiveToolIntoView]);

  useEffect(() => {
    let isMounted = true;
    getAiProcessingConsent()
      .then(value => {
        if (isMounted) setHasAiProcessingConsent(value);
      })
      .catch(() => {
        if (isMounted) setHasAiProcessingConsent(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const runWithConsent = async () => {
    const consentValue = hasAiProcessingConsent ?? (await getAiProcessingConsent());
    setHasAiProcessingConsent(consentValue);

    if (consentValue) {
      onAnalyze();
      return;
    }

    void TrackingManager.studio.consentPrompt(
      flowMode === 'coach' ? 'ai_coach_critique' : 'darkroom_tool'
    );
    setConsentVisible(true);
  };

  const handleConsentContinue = async () => {
    void TrackingManager.studio.consentDecision(
      flowMode === 'coach' ? 'ai_coach_critique' : 'darkroom_tool',
      'accepted'
    );
    await setAiProcessingConsent();
    setHasAiProcessingConsent(true);
    setConsentVisible(false);
    onAnalyze();
  };

  const handleFlowSwitch = (nextFlow: PreviewFlowMode) => {
    if (nextFlow === 'coach') {
      setSelectedTool('ai_coach');
      setSelectedInstruction(undefined);
      void TrackingManager.studio.toolSelect('ai_coach', 'switch_mode');
    } else {
      setSelectedTool(lastDirectToolId);
      void TrackingManager.studio.toolSelect(lastDirectToolId, 'switch_mode');
    }
  };

  const handleSelectToolPill = (tool: PhotoAiTool) => {
    setLastDirectToolId(tool.id);
    setSelectedTool(tool.id);
    void TrackingManager.studio.toolSelect(tool.id, 'tool_pill');
  };

  const handleSelectQuickSuggestion = (preset: string) => {
    setSelectedQuickSuggestion(preset);
    setInstruction(preset);
    void TrackingManager.studio.toolSelect(activeDirectTool.id, 'preset_chip', { preset });
  };

  const handleInstructionChange = (value: string) => {
    setInstruction(value);
    if (value.trim() !== selectedQuickSuggestion) {
      setSelectedQuickSuggestion(null);
    }
  };

  const handlePrimaryRun = async () => {
    await UserManager.ensureReady();

    if (flowMode === 'tool' && !UserManager.canUseAiTool(activeDirectTool.id)) {
      void TrackingManager.gate.hit('locked_tool', 'photo_preview', activeDirectTool.id);
      onOpenPaywall(activeDirectTool.id);
      return;
    }

    if (!UserManager.canStartCapture()) {
      const limit = getFreeCaptureLimit();
      void TrackingManager.gate.hit(
        'capture_limit',
        'photo_preview',
        flowMode === 'tool' ? activeDirectTool.id : 'ai_coach',
        UserManager.getState().freeCaptureCount
      );
      Alert.alert(
        'Unlock unlimited captures',
        `Free users can process up to ${limit} photos. Upgrade to ShotCoach PRO for unlimited studio access.`,
        [
          {
            text: 'Not now',
            style: 'cancel',
            onPress: () => {
              void TrackingManager.gate.action('capture_limit', 'dismiss');
            }
          },
          {
            text: 'Upgrade',
            onPress: () => {
              void TrackingManager.gate.action('capture_limit', 'upgrade');
              onOpenPaywall(flowMode === 'tool' ? activeDirectTool.id : undefined);
            }
          }
        ]
      );
      return;
    }

    if (flowMode === 'coach') {
      setSelectedTool('ai_coach');
      setSelectedInstruction(undefined);
      void runWithConsent();
      return;
    }

    const cleanInstruction = buildDirectEditInstruction(
      activeDirectTool,
      instruction,
      selectedQuickSuggestion
    );
    setSelectedEdit(activeDirectTool.id, cleanInstruction);
    void runWithConsent();
  };

  if (!photo) {
    return (
      <Screen scroll={false}>
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          <SubHeader
            title="Studio Preview"
            subtitle="IDENTITY-SAFE RAW PIPELINE"
            onBack={onBack}
          />
          <View style={styles.emptyState}>
            <Text style={[styles.emptyStateText, { color: tokens.muted }]}>
              No photo selected
            </Text>
            <PrimaryButton title="Back" onPress={onBack} variant="secondary" />
          </View>
        </View>
      </Screen>
    );
  }

  const isToolLocked =
    flowMode === 'tool' && !UserManager.canUseAiTool(activeDirectTool.id);

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.root, { backgroundColor: tokens.bg }]}
      >
        <SubHeader
          title="Studio Preview"
          subtitle="IDENTITY-SAFE RAW PIPELINE"
          onBack={onBack}
          rightSlot={
            <Pressable
              accessibilityRole="button"
              onPress={onBack}
              style={({ pressed }) => [
                styles.changePill,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                },
                pressed && styles.pressed
              ]}
            >
              <Text style={[styles.changePillText, { color: tokens.text }]}>
                Change
              </Text>
            </Pressable>
          }
        />

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 12 }
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Double-Bezel Photo Stage */}
          <DoubleBezel coreStyle={styles.stageBezelCore}>
            <View style={styles.photoStage}>
              <Image source={{ uri: photo.uri }} style={styles.image} resizeMode="cover" />

              <View style={styles.rawBadge}>
                <Text style={styles.rawBadgeText}>
                  RAW · {photo.width}×{photo.height}
                </Text>
              </View>

              <View style={styles.identityLockPill}>
                <Text style={styles.identityLockText}>Face &amp; Pose Locked</Text>
              </View>
            </View>
          </DoubleBezel>

          {/* Flow Segmented Switcher (AI Coach Critique vs AI Darkroom Tool) */}
          <SegmentedSwitch<PreviewFlowMode>
            value={flowMode}
            options={[
              { value: 'coach', label: 'AI Coach Critique' },
              { value: 'tool', label: 'AI Darkroom Tool' }
            ]}
            onChange={handleFlowSwitch}
          />

          {flowMode === 'coach' ? (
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
              <View style={styles.coachCardHeader}>
                <Text style={[styles.cardTitle, { color: tokens.text }]}>
                  Comprehensive Shot Analysis
                </Text>
                <View
                  style={[
                    styles.previewsPill,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  ]}
                >
                  <Text style={[styles.previewsPillText, { color: tokens.accentText }]}>
                    3 PREVIEWS
                  </Text>
                </View>
              </View>

              <Text style={[styles.cardDesc, { color: tokens.muted }]}>
                Scores your framing, lighting, and posture, then generates 3 practical re-shoot or
                retouch directions while keeping your exact identity.
              </Text>

              <View style={styles.tagWrap}>
                {['Framing Score', 'Pose Balance', 'Light Direction'].map(tag => (
                  <View
                    key={tag}
                    style={[
                      styles.telemetryChip,
                      {
                        backgroundColor: tokens.chipBg,
                        borderColor: tokens.chipBorder
                      }
                    ]}
                  >
                    <Text style={[styles.telemetryChipText, { color: tokens.text }]}>
                      {tag}
                    </Text>
                  </View>
                ))}
              </View>

              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                onPress={onOpenRecipes}
                style={styles.recipeLinkWrap}
              >
                <Text style={[styles.recipeLinkText, { color: tokens.accentText }]}>
                  Or Try Optical Film Recipe →
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* 10-Tool Strip */}
              <View style={styles.toolStripSection}>
                <View style={styles.toolStripHeader}>
                  <Text style={[styles.sectionKicker, { color: tokens.muted }]}>
                    SELECT STUDIO TOOL
                  </Text>
                  <Pressable hitSlop={8} onPress={onOpenRecipes}>
                    <Text style={[styles.recipeLinkText, { color: tokens.accentText }]}>
                      Or Try Film Recipe →
                    </Text>
                  </Pressable>
                </View>

                <ScrollView
                  ref={toolStripRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.toolPillsRow}
                  onLayout={event => {
                    toolStripWidthRef.current = event.nativeEvent.layout.width;
                    scrollActiveToolIntoView(activeDirectTool.id, false);
                  }}
                >
                  {directTools.map(tool => {
                    const active = activeDirectTool.id === tool.id;
                    return (
                      <Pressable
                        key={tool.id}
                        accessibilityRole="button"
                        onLayout={event => {
                          toolPillLayoutsRef.current[tool.id] = {
                            x: event.nativeEvent.layout.x,
                            width: event.nativeEvent.layout.width
                          };
                          if (active) {
                            scrollActiveToolIntoView(tool.id, false);
                          }
                        }}
                        onPress={() => handleSelectToolPill(tool)}
                        style={({ pressed }) => [
                          styles.toolPill,
                          active
                            ? {
                                backgroundColor: tokens.accentSoft,
                                borderColor: tokens.accentBorder
                              }
                            : {
                                backgroundColor: tokens.chipBg,
                                borderColor: tokens.chipBorder
                              },
                          pressed && styles.pressed
                        ]}
                      >
                        <Text
                          style={[
                            styles.toolPillText,
                            {
                              color: active ? tokens.accentText : tokens.muted,
                              fontWeight: active ? '800' : '600'
                            }
                          ]}
                        >
                          {tool.shortTitle}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Selected Tool Card + 1-Tap Presets + Fine-tune Input */}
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
                <View style={styles.coachCardHeader}>
                  <Text style={[styles.cardTitle, { color: tokens.text }]}>
                    {activeDirectTool.title}
                  </Text>
                  {isToolLocked ? (
                    <View
                      style={[
                        styles.previewsPill,
                        {
                          backgroundColor: tokens.accentSoft,
                          borderColor: tokens.accentBorder
                        }
                      ]}
                    >
                      <Text
                        style={[styles.previewsPillText, { color: tokens.accentText }]}
                      >
                        PRO
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={[styles.cardDesc, { color: tokens.muted }]}>
                  {activeDirectTool.detail}
                </Text>

                {/* 1-Tap Quick Suggestion Chips */}
                {(activeDirectTool.quickSuggestions ?? []).length > 0 ? (
                  <View style={styles.presetsWrap}>
                    {(activeDirectTool.quickSuggestions ?? []).map(preset => {
                      const selected = selectedQuickSuggestion === preset;
                      return (
                        <Pressable
                          key={preset}
                          accessibilityRole="button"
                          onPress={() => handleSelectQuickSuggestion(preset)}
                          style={({ pressed }) => [
                            styles.presetChip,
                            selected
                              ? {
                                  backgroundColor: tokens.accent,
                                  borderColor: tokens.accent
                                }
                              : {
                                  backgroundColor: tokens.chipBg,
                                  borderColor: tokens.chipBorder
                                },
                            pressed && styles.pressed
                          ]}
                        >
                          <Text
                            style={[
                              styles.presetChipText,
                              {
                                color: selected ? tokens.onAccent : tokens.text
                              }
                            ]}
                          >
                            {preset}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {/* Fine-tune Note Input */}
                <View style={styles.inputSection}>
                  <Text style={[styles.inputLabel, { color: tokens.muted }]}>
                    Fine-tune note (optional)
                  </Text>
                  <TextInput
                    maxLength={200}
                    onChangeText={handleInstructionChange}
                    placeholder={
                      activeDirectTool.instructionPlaceholder ??
                      'e.g. Keep warm afternoon light, subtle cleanup...'
                    }
                    placeholderTextColor={tokens.tertiary}
                    style={[
                      styles.inputBox,
                      {
                        backgroundColor: tokens.chipBg,
                        borderColor: tokens.chipBorder,
                        color: tokens.text
                      }
                    ]}
                    value={instruction}
                  />
                </View>
              </View>
            </>
          )}

          {/* Primary Run CTA */}
          <IslandButton
            title={
              flowMode === 'coach'
                ? 'Analyze with AI Coach'
                : isToolLocked
                  ? `Unlock ${activeDirectTool.title}`
                  : `Run ${activeDirectTool.title}`
            }
            leadingIcon={
              isToolLocked ? (
                <Crown size={15} color={tokens.onAccent} weight="fill" />
              ) : undefined
            }
            onPress={() => void handlePrimaryRun()}
          />
        </ScrollView>

        <AiProcessingConsentModal
          visible={isConsentVisible}
          onCancel={() => {
            void TrackingManager.studio.consentDecision(
              flowMode === 'coach' ? 'ai_coach_critique' : 'darkroom_tool',
              'declined'
            );
            setConsentVisible(false);
          }}
          onContinue={handleConsentContinue}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  changePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  changePillText: {
    fontSize: 12,
    fontWeight: '700'
  },
  scrollContent: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  stageBezelCore: {
    padding: 8
  },
  photoStage: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    height: 212,
    overflow: 'hidden',
    position: 'relative'
  },
  image: {
    height: '100%',
    width: '100%'
  },
  rawBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.66)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    position: 'absolute',
    top: 10
  },
  rawBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '700'
  },
  identityLockPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.92)',
    borderRadius: 999,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    position: 'absolute',
    right: 10
  },
  identityLockText: {
    color: '#04120B',
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800'
  },
  machinedCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    gap: 11,
    padding: 15
  },
  coachCardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between'
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  previewsPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  previewsPillText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
  },
  cardDesc: {
    fontSize: 12.5,
    lineHeight: 18
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 2
  },
  telemetryChip: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  telemetryChipText: {
    fontSize: 12,
    fontWeight: '600'
  },
  recipeLinkWrap: {
    alignSelf: 'flex-start',
    paddingTop: 2
  },
  recipeLinkText: {
    fontSize: 12,
    fontWeight: '800'
  },
  toolStripSection: {
    gap: 8
  },
  toolStripHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  sectionKicker: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  toolPillsRow: {
    gap: 6
  },
  toolPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 13,
    paddingVertical: 6
  },
  toolPillText: {
    fontSize: 12
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7
  },
  presetChip: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700'
  },
  inputSection: {
    gap: 6
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700'
  },
  inputBox: {
    borderCurve: 'continuous',
    borderRadius: 13,
    borderWidth: 1,
    fontSize: 13,
    fontWeight: '600',
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  emptyState: {
    alignItems: 'center',
    flex: 1,
    gap: 16,
    justifyContent: 'center',
    padding: 24
  },
  emptyStateText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center'
  },
  pressed: {
    opacity: 0.72
  }
});
