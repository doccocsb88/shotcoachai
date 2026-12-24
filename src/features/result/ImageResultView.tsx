import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft, Check, Export } from 'phosphor-react-native';

import { BeforeAfterSlider } from '../../components/beforeAfter/BeforeAfterSlider';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { AnalysisResult, getFlowType } from '../../models/analysis';
import { toSafeActionMessage } from '../../services/errors/appError';
import { saveImageToLibrary, shareImage } from '../../services/share/shareGuide';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { toTrackingFlowType } from '../../services/tracking/trackingFlow';
import { SAFE_MEDIA_ERROR_MESSAGES } from '../../utils/mediaFileUtils';

interface Props {
  result: AnalysisResult;
  onBack: () => void;
}

export function ImageResultView({ result, onBack }: Props) {
  const [isSaving, setIsSaving] = useState(false);
  const navBarTopInset = useNavBarTopInset();
  const safeAreaInsets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, isDark, cardShadow, showToast } = useV3Theme();
  const viewedRef = useRef<string | null>(null);

  const modelFlowType = getFlowType(result);
  const flowType = toTrackingFlowType(modelFlowType);
  const rawId = result.sourceAnalysisId ?? result.analysisId;
  const itemId = rawId.includes(':') ? rawId.split(':')[1] : undefined;

  useEffect(() => {
    if (viewedRef.current === result.analysisId) return;
    viewedRef.current = result.analysisId;
    void TrackingManager.studio.resultView(flowType, itemId, true);
  }, [flowType, itemId, result.analysisId]);

  const generatedUri = result.generatedImageUri;
  const imageUri = generatedUri ?? result.originalImageUri;
  const hasBeforeAfter =
    Boolean(generatedUri) && generatedUri !== result.originalImageUri;

  const handleShare = async () => {
    try {
      await shareImage(imageUri);
      void TrackingManager.studio.resultAction('share', flowType, itemId, true);
    } catch (e: unknown) {
      Alert.alert(
        t('common.error'),
        toSafeActionMessage(e, t('errors.shareImageFailed'), SAFE_MEDIA_ERROR_MESSAGES)
      );
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await saveImageToLibrary(imageUri);
      void TrackingManager.studio.resultAction('save', flowType, itemId, true);
      showToast(t('result.savedToast'));
    } catch (e: unknown) {
      Alert.alert(
        t('common.error'),
        toSafeActionMessage(e, t('errors.saveImageFailed'), SAFE_MEDIA_ERROR_MESSAGES)
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: tokens.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={[styles.header, { paddingTop: navBarTopInset + 6 }]}>
        <Pressable
          onPress={onBack}
          hitSlop={10}
          style={({ pressed }) => [
            styles.backButton,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder
            },
            cardShadow,
            pressed && styles.pressed
          ]}
        >
          <CaretLeft color={tokens.text} size={18} weight="bold" />
        </Pressable>

        <View style={styles.titleBlock}>
          <Text numberOfLines={1} style={[styles.title, { color: tokens.text }]}>
            {t('result.imageViewerTitle')}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.muted }]}>
            {hasBeforeAfter
              ? 'DRAG TO COMPARE BEFORE / AFTER'
              : modelFlowType === 'poseGuide'
                ? result.suggestions[0]?.title
                  ? `${result.suggestions[0].title.toUpperCase()} · POSE GUIDE`
                  : 'POSE GUIDE CAPTURE'
                : modelFlowType === 'aiCoach'
                  ? 'AI COACH CAPTURE'
                  : 'STUDIO CAPTURE'}
          </Text>
        </View>
      </View>

      <View style={styles.stageWrap}>
        <DoubleBezel style={styles.bezel} coreStyle={styles.bezelCore}>
          <View style={styles.imageStage}>
            {hasBeforeAfter && generatedUri ? (
              <BeforeAfterSlider
                beforeUri={result.originalImageUri}
                afterUri={generatedUri}
                isLoadingAfter={false}
              />
            ) : (
              <Image
                source={{ uri: imageUri }}
                style={styles.image}
                resizeMode="cover"
              />
            )}
          </View>
        </DoubleBezel>
      </View>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(safeAreaInsets.bottom, 18) }
        ]}
      >
        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => [
            styles.secondaryBtn,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.cardBorder
            },
            cardShadow,
            pressed && styles.pressed
          ]}
        >
          <Export color={tokens.text} size={18} weight="bold" />
          <Text style={[styles.secondaryBtnText, { color: tokens.text }]}>
            {t('common.share')}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => void handleSave()}
          style={({ pressed }) => [
            styles.primaryBtn,
            { backgroundColor: tokens.accent },
            pressed && styles.pressed
          ]}
        >
          <Check color={tokens.onAccent} size={18} weight="bold" />
          <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
            {t('result.saveToLibrary')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between'
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingBottom: 10,
    paddingHorizontal: 16
  },
  backButton: {
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  titleBlock: {
    flex: 1
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3
  },
  subtitle: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2
  },
  stageWrap: {
    flex: 1,
    paddingBottom: 12,
    paddingHorizontal: 16,
    paddingTop: 2
  },
  bezel: {
    flex: 1
  },
  bezelCore: {
    flex: 1,
    padding: 8
  },
  imageStage: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    flex: 1,
    overflow: 'hidden'
  },
  image: {
    height: '100%',
    width: '100%'
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  secondaryBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 52
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800'
  },
  primaryBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    flex: 1.3,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 52
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }]
  }
});
