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
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowRight,
  ArrowsOutSimple,
  CaretLeft,
  Crop,
  Crown,
  Eraser,
  FrameCorners,
  type IconProps,
  ImageSquare,
  Images,
  MagicWand,
  Palette,
  Shield,
  SlidersHorizontal,
  Sun,
  UserFocus
} from 'phosphor-react-native';

import { PrimaryButton } from '../../components/common/PrimaryButton';
import { Screen } from '../../components/common/Screen';
import { useNavBarTopInset } from '../../constants/layout';
import { getAccentButtonShadow, monoFont } from '../../constants/theme';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import {
  getLocalizedPhotoAiToolCta,
  getLocalizedPhotoAiToolPlaceholder,
  getLocalizedPhotoAiToolShortTitle,
  getLocalizedPhotoAiToolTitle,
  getLocalizedQuickSuggestionLabel,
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
import { getAiCreditLimit } from '../../services/user/usageLimits';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { buildDirectEditInstruction } from './buildDirectEditInstruction';
import { AiProcessingConsentModal } from './components/AiProcessingConsentModal';

interface Props {
  onBack: () => void;
  onChangePhoto: () => Promise<unknown>;
  onAnalyze: () => void;
  onOpenRecipes: () => void;
  onOpenPaywall: (toolId?: string) => void;
  initialStep?: PreviewStep;
}

type PreviewStep = 'flows' | 'instructions';
type PreviewFlowMode = 'coach' | 'tool';

export type { PreviewStep };

const directTools = PHOTO_AI_TOOLS.filter(tool => tool.id !== 'ai_coach');

const TOOL_ICON_MAP: Partial<Record<PhotoAiToolId, React.ComponentType<IconProps>>> = {
  enhance_photo: MagicWand,
  better_composition: Crop,
  light_color: Sun,
  restore_color: Palette,
  upscale: ArrowsOutSimple,
  background_boost: ImageSquare,
  replace_background: Images,
  remove_object: Eraser,
  expand_frame: FrameCorners,
  smooth_skin: UserFocus
};

function withHexAlpha(hexColor: string, alpha: number): string {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hexColor.trim());
  if (!match) {
    return 'transparent';
  }
  const clamped = Math.max(0, Math.min(1, alpha));
  const intVal = parseInt(match[1], 16);
  const r = (intVal >> 16) & 255;
  const g = (intVal >> 8) & 255;
  const b = intVal & 255;
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function PhotoPreviewScreen({
  onBack,
  onChangePhoto,
  onAnalyze,
  onOpenRecipes,
  onOpenPaywall
}: Props) {
  const insets = useSafeAreaInsets();
  const topInset = useNavBarTopInset();
  const { t } = useI18n();
  const { tokens, cardShadow, controlShadow } = useV3Theme();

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
  const [isChangingPhoto, setIsChangingPhoto] = useState(false);
  const [_accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    return unsubscribe;
  }, []);

  const toolStripRef = useRef<ScrollView | null>(null);
  const runInFlightRef = useRef(false);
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
    setInstruction('');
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
    if (runInFlightRef.current) return;
    runInFlightRef.current = true;
    try {
      void TrackingManager.studio.consentDecision(
        flowMode === 'coach' ? 'ai_coach_critique' : 'darkroom_tool',
        'accepted'
      );
      await setAiProcessingConsent();
      setHasAiProcessingConsent(true);
      setConsentVisible(false);
      onAnalyze();
    } finally {
      runInFlightRef.current = false;
    }
  };

  const handleSelectToolPill = (tool: PhotoAiTool) => {
    setLastDirectToolId(tool.id);
    setSelectedTool(tool.id);
    void TrackingManager.studio.toolSelect(tool.id, 'tool_pill');
  };

  const handleSelectQuickSuggestion = (preset: string) => {
    setSelectedQuickSuggestion(preset);
    setInstruction('');
    void TrackingManager.studio.toolSelect(activeDirectTool.id, 'preset_chip', { preset });
  };

  const handleInstructionChange = (value: string) => {
    setInstruction(value);
    if (value.trim().length > 0) {
      setSelectedQuickSuggestion(null);
    } else {
      setSelectedQuickSuggestion(activeDirectTool.quickSuggestions?.[0] ?? null);
    }
  };

  const handleChangePhoto = async () => {
    if (isChangingPhoto) return;
    setIsChangingPhoto(true);
    try {
      await onChangePhoto();
    } finally {
      setIsChangingPhoto(false);
    }
  };

  const handlePrimaryRun = async () => {
    if (runInFlightRef.current) return;
    runInFlightRef.current = true;
    try {
      await UserManager.ensureReady();

      if (!UserManager.canUseAi()) {
        const limit = getAiCreditLimit();
        void TrackingManager.gate.hit(
          'ai_credit_limit',
          'photo_preview',
          flowMode === 'tool' ? activeDirectTool.id : 'ai_coach',
          UserManager.getState().aiCreditsUsed
        );
        Alert.alert(
          t('gate.aiTitle'),
          t('gate.aiBody', { limit }),
          [
            {
              text: t('common.notNow'),
              style: 'cancel',
              onPress: () => {
                void TrackingManager.gate.action('ai_credit_limit', 'dismiss');
              }
            },
            {
              text: t('common.upgrade'),
              onPress: () => {
                void TrackingManager.gate.action('ai_credit_limit', 'upgrade');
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
        await runWithConsent();
        return;
      }

      const cleanInstruction = buildDirectEditInstruction(
        activeDirectTool,
        instruction,
        selectedQuickSuggestion
      );
      setSelectedEdit(activeDirectTool.id, cleanInstruction);
      await runWithConsent();
    } finally {
      runInFlightRef.current = false;
    }
  };

  const renderTopBar = (showChange: boolean) => (
    <View style={[styles.topBar, { paddingTop: topInset + 4 }]}>
      <Pressable
        accessibilityLabel={t('common.back')}
        accessibilityRole="button"
        hitSlop={8}
        onPress={onBack}
        style={({ pressed }) => [
          styles.backButton,
          {
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder
          },
          controlShadow,
          pressed && styles.pressed
        ]}
      >
        <CaretLeft size={18} color={tokens.text} weight="bold" />
      </Pressable>

      <View pointerEvents="none" style={[styles.topBarTitleWrap, { top: topInset + 4 }]}>
        <Text numberOfLines={1} style={[styles.topBarTitle, { color: tokens.text }]}>
          {t('preview.title')}
        </Text>
      </View>

      {showChange ? (
        <Pressable
          accessibilityRole="button"
          disabled={isChangingPhoto}
          hitSlop={8}
          onPress={() => void handleChangePhoto()}
          style={({ pressed }) => [
            styles.changePill,
            {
              backgroundColor: tokens.chipBg,
              borderColor: tokens.chipBorder
            },
            (pressed || isChangingPhoto) && styles.pressed
          ]}
        >
          <Text style={[styles.changePillText, { color: tokens.text }]}>
            {t('preview.changePhoto')}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.topBarSpacer} />
      )}
    </View>
  );

  if (!photo) {
    return (
      <Screen scroll={false}>
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          {renderTopBar(false)}
          <View style={styles.emptyState}>
            <Text style={[styles.emptyStateText, { color: tokens.muted }]}>
              {t('common.error')}
            </Text>
            <PrimaryButton title={t('common.back')} onPress={onBack} variant="secondary" />
          </View>
        </View>
      </Screen>
    );
  }

  const isAiLocked = !UserManager.canUseAi();
  const presets = activeDirectTool.quickSuggestions ?? [];
  const useEqualPresetRow =
    presets.length > 0 &&
    presets.length <= 3 &&
    presets.every(
      preset => getLocalizedQuickSuggestionLabel(activeDirectTool, preset, t).length <= 14
    );
  const localizedActiveTitle = getLocalizedPhotoAiToolTitle(activeDirectTool.id, t);
  const primaryTitle = isAiLocked
    ? flowMode === 'coach'
      ? t('tool.ai_coach.cta')
      : localizedActiveTitle
    : flowMode === 'coach'
      ? t('tool.ai_coach.cta')
      : getLocalizedPhotoAiToolCta(activeDirectTool.id, t);

  const renderPrimaryCta = () => (
    <Pressable
      accessibilityRole="button"
      onPress={() => void handlePrimaryRun()}
      style={({ pressed }) => [
        styles.primaryCta,
        { backgroundColor: tokens.accent },
        getAccentButtonShadow(tokens.accent),
        pressed && styles.ctaPressed
      ]}
    >
      <View style={styles.primaryCtaLabelRow}>
        {isAiLocked ? (
          <Crown size={16} color={tokens.onAccent} weight="fill" />
        ) : null}
        <Text numberOfLines={1} style={[styles.primaryCtaText, { color: tokens.onAccent }]}>
          {primaryTitle}
        </Text>
      </View>
      <ArrowRight size={18} color={tokens.onAccent} weight="bold" />
    </Pressable>
  );

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.root, { backgroundColor: tokens.bg }]}
      >
        {renderTopBar(true)}

        {/* Upper Hero Photo Stage + Monochrome Telemetry */}
        <View style={styles.heroCanvas}>
          <View
            style={[
              styles.photoFrame,
              {
                backgroundColor: tokens.darkSensor,
                borderColor: tokens.cardBorder
              }
            ]}
          >
            <Image
              key={photo.uri}
              source={{ uri: photo.uri }}
              style={styles.image}
              resizeMode="cover"
            />
          </View>

          <View style={styles.telemetryRow}>
            <Text style={[styles.telemetryRaw, { color: tokens.muted }]}>
              RAW · {photo.width}×{photo.height}
            </Text>
            <View style={styles.identityRow}>
              <Shield size={14} color={tokens.muted} weight="regular" />
              <Text style={[styles.identityText, { color: tokens.muted }]}>
                {t('preview.identitySafe')}
              </Text>
            </View>
          </View>
        </View>

        {/* Docked Bottom Workbench Sheet */}
        <View
          style={[
            styles.workbenchSheet,
            {
              backgroundColor: tokens.card,
              borderTopColor: tokens.cardBorder,
              paddingBottom: Math.max(insets.bottom, 16) + 8
            },
            cardShadow
          ]}
        >
          {flowMode === 'coach' ? (
            <View style={styles.coachWorkbenchBody}>
              <View style={styles.workbenchHeaderRow}>
                <Text style={[styles.coachTitle, { color: tokens.text }]}>
                  {t('tool.ai_coach.title')}
                </Text>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  ]}
                >
                  <Text style={[styles.statusPillText, { color: tokens.accentText }]}>
                    {t('preview.threePreviews')}
                  </Text>
                </View>
              </View>

              <Text style={[styles.coachDesc, { color: tokens.muted }]}>
                {t('preview.coachDesc')}
              </Text>

              <View style={styles.coachTagsRow}>
                {[
                  t('preview.tagFraming'),
                  t('preview.tagPose'),
                  t('preview.tagLight')
                ].map(tag => (
                  <View
                    key={tag}
                    style={[
                      styles.coachTagChip,
                      {
                        backgroundColor: tokens.chipBg,
                        borderColor: tokens.chipBorder
                      }
                    ]}
                  >
                    <Text
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      numberOfLines={1}
                      style={[styles.coachTagText, { color: tokens.text }]}
                    >
                      {tag}
                    </Text>
                  </View>
                ))}
              </View>

              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={onOpenRecipes}
                style={({ pressed }) => [styles.recipesLinkBtn, pressed && styles.pressed]}
              >
                <Text style={[styles.recipesLinkText, { color: tokens.accentText }]}>
                  {t('preview.orTryFilm', { film: t('preview.filmShortcut') })}
                </Text>
                <ArrowRight size={13} color={tokens.accentText} weight="bold" />
              </Pressable>

              {renderPrimaryCta()}
            </View>
          ) : (
            <>
              {/* Workbench Header Row */}
              <View style={styles.workbenchHeader}>
                {isAiLocked ? (
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accentBorder
                      }
                    ]}
                  >
                    <Text style={[styles.statusPillText, { color: tokens.accentText }]}>
                      PRO
                    </Text>
                  </View>
                ) : (
                  <View />
                )}

                <Pressable
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={onOpenRecipes}
                  style={({ pressed }) => [styles.recipesLinkBtn, pressed && styles.pressed]}
                >
                  <Text style={[styles.recipesLinkText, { color: tokens.accentText }]}>
                    {t('preview.filmShortcut')}
                  </Text>
                  <ArrowRight size={13} color={tokens.accentText} weight="bold" />
                </Pressable>
              </View>

              {/* Optical Icon + Label Tool Rail */}
              <View style={[styles.toolRailWrap, { borderBottomColor: tokens.cardBorder }]}>
                <ScrollView
                  ref={toolStripRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.toolRailContent}
                  onLayout={event => {
                    toolStripWidthRef.current = event.nativeEvent.layout.width;
                    scrollActiveToolIntoView(activeDirectTool.id, false);
                  }}
                >
                  {directTools.map(tool => {
                    const active = activeDirectTool.id === tool.id;
                    const ToolIcon = TOOL_ICON_MAP[tool.id] ?? MagicWand;
                    const iconColor = active ? tokens.accentText : tokens.muted;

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
                          styles.toolTab,
                          pressed && styles.pressed
                        ]}
                      >
                        <ToolIcon size={22} color={iconColor} weight="regular" />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.toolTabLabel,
                            {
                              color: active ? tokens.accentText : tokens.muted,
                              fontWeight: active ? '700' : '500'
                            }
                          ]}
                        >
                          {getLocalizedPhotoAiToolShortTitle(tool.id, t)}
                        </Text>
                        {active ? (
                          <View
                            style={[styles.toolActiveBar, { backgroundColor: tokens.accent }]}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <LinearGradient
                  colors={[withHexAlpha(tokens.card, 0), tokens.card]}
                  end={{ x: 1, y: 0 }}
                  pointerEvents="none"
                  start={{ x: 0, y: 0 }}
                  style={styles.toolRailFade}
                />
              </View>

              {/* Single-Row Preset Selector */}
              {presets.length > 0 ? (
                useEqualPresetRow ? (
                  <View style={styles.presetsEqualRow}>
                    {presets.map(preset => {
                      const selected = selectedQuickSuggestion === preset;
                      return (
                        <Pressable
                          key={preset}
                          accessibilityRole="button"
                          onPress={() => handleSelectQuickSuggestion(preset)}
                          style={({ pressed }) => [
                            styles.presetPill,
                            styles.presetPillEqual,
                            selected
                              ? {
                                  backgroundColor: tokens.accentSoft,
                                  borderColor: tokens.accent,
                                  borderWidth: 1.5
                                }
                              : {
                                  backgroundColor: tokens.chipBg,
                                  borderColor: tokens.chipBorder,
                                  borderWidth: 1
                                },
                            pressed && styles.pressed
                          ]}
                        >
                          <Text
                            adjustsFontSizeToFit
                            minimumFontScale={0.85}
                            numberOfLines={1}
                            style={[
                              styles.presetPillText,
                              {
                                color: selected
                                  ? tokens.isDark
                                    ? tokens.text
                                    : tokens.accentText
                                  : tokens.muted,
                                fontWeight: selected ? '700' : '600'
                              }
                            ]}
                          >
                            {getLocalizedQuickSuggestionLabel(activeDirectTool, preset, t)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.presetsScrollRow}
                  >
                    {presets.map(preset => {
                      const selected = selectedQuickSuggestion === preset;
                      return (
                        <Pressable
                          key={preset}
                          accessibilityRole="button"
                          onPress={() => handleSelectQuickSuggestion(preset)}
                          style={({ pressed }) => [
                            styles.presetPill,
                            styles.presetPillScroll,
                            selected
                              ? {
                                  backgroundColor: tokens.accentSoft,
                                  borderColor: tokens.accent,
                                  borderWidth: 1.5
                                }
                              : {
                                  backgroundColor: tokens.chipBg,
                                  borderColor: tokens.chipBorder,
                                  borderWidth: 1
                                },
                            pressed && styles.pressed
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.presetPillText,
                              {
                                color: selected
                                  ? tokens.isDark
                                    ? tokens.text
                                    : tokens.accentText
                                  : tokens.muted,
                                fontWeight: selected ? '700' : '600'
                              }
                            ]}
                          >
                            {getLocalizedQuickSuggestionLabel(activeDirectTool, preset, t)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )
              ) : null}

              {/* Compact Fine-tune Note Input */}
              <View
                style={[
                  styles.noteInputWrap,
                  {
                    backgroundColor: tokens.isDark ? tokens.bg : tokens.chipBg,
                    borderColor: tokens.chipBorder
                  }
                ]}
              >
                <SlidersHorizontal size={16} color={tokens.tertiary} weight="regular" />
                <TextInput
                  maxLength={200}
                  onChangeText={handleInstructionChange}
                  placeholder={
                    getLocalizedPhotoAiToolPlaceholder(activeDirectTool.id, t) ??
                    t('preview.customNoteLabel')
                  }
                  placeholderTextColor={tokens.tertiary}
                  returnKeyType="done"
                  style={[styles.noteInput, { color: tokens.text }]}
                  value={instruction}
                />
              </View>

              {/* Primary CTA */}
              <View style={styles.ctaWrap}>{renderPrimaryCta()}</View>
            </>
          )}
        </View>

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
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingBottom: 10,
    paddingHorizontal: 16,
    position: 'relative',
    zIndex: 20
  },
  backButton: {
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  topBarTitleWrap: {
    alignItems: 'center',
    bottom: 10,
    justifyContent: 'center',
    left: 72,
    position: 'absolute',
    right: 72
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3
  },
  topBarSpacer: {
    width: 44
  },
  changePill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 14
  },
  changePillText: {
    fontSize: 13,
    fontWeight: '700'
  },
  heroCanvas: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 2
  },
  photoFrame: {
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    minHeight: 150,
    overflow: 'hidden'
  },
  image: {
    height: '100%',
    width: '100%'
  },
  telemetryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 12,
    paddingHorizontal: 2,
    paddingTop: 10
  },
  telemetryRaw: {
    fontFamily: monoFont,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '600'
  },
  identityRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5
  },
  identityText: {
    fontSize: 12,
    fontWeight: '600'
  },
  workbenchSheet: {
    borderCurve: 'continuous',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1
  },
  workbenchHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 4,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  statusPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  statusPillText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
  },
  recipesLinkBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    paddingVertical: 2
  },
  recipesLinkText: {
    fontSize: 13,
    fontWeight: '700'
  },
  toolRailWrap: {
    borderBottomWidth: 1,
    position: 'relative'
  },
  toolRailContent: {
    gap: 4,
    paddingHorizontal: 12,
    paddingRight: 28
  },
  toolTab: {
    alignItems: 'center',
    gap: 6,
    minWidth: 68,
    paddingBottom: 11,
    paddingHorizontal: 8,
    paddingTop: 8,
    position: 'relative'
  },
  toolTabLabel: {
    fontSize: 11.5
  },
  toolActiveBar: {
    borderRadius: 2,
    bottom: 0,
    height: 2.5,
    position: 'absolute',
    width: '72%'
  },
  toolRailFade: {
    bottom: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    width: 28
  },
  presetsEqualRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 16
  },
  presetsScrollRow: {
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 16,
    paddingRight: 28
  },
  presetPill: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 10
  },
  presetPillEqual: {
    flex: 1
  },
  presetPillScroll: {
    paddingHorizontal: 14
  },
  presetPillText: {
    fontSize: 12.5
  },
  noteInputWrap: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    marginHorizontal: 16,
    marginTop: 12,
    minHeight: 44,
    paddingHorizontal: 12
  },
  noteInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    minHeight: 40,
    paddingVertical: 6
  },
  ctaWrap: {
    marginHorizontal: 16,
    marginTop: 14
  },
  primaryCta: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingHorizontal: 18
  },
  primaryCtaLabelRow: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    marginRight: 10,
    minWidth: 0
  },
  primaryCtaText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  ctaPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }]
  },
  coachWorkbenchBody: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14
  },
  workbenchHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between'
  },
  coachTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.25
  },
  coachDesc: {
    fontSize: 13,
    lineHeight: 19
  },
  coachTagsRow: {
    flexDirection: 'row',
    gap: 8
  },
  coachTagChip: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: 8
  },
  coachTagText: {
    fontSize: 12,
    fontWeight: '600'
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
