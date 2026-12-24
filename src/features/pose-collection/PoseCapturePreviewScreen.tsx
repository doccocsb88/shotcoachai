import { useEffect, useRef, useState } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';

import { PhotoResultActionDock } from '../../components/common/PhotoResultActionDock';
import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { Pose } from '../../models/pose';
import { AdsManager } from '../../services/ads/AdsManager';
import { toSafeActionMessage } from '../../services/errors/appError';
import { RatingManager } from '../../services/rating/RatingManager';
import { saveImageToLibrary, shareImage } from '../../services/share/shareGuide';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { SAFE_MEDIA_ERROR_MESSAGES } from '../../utils/mediaFileUtils';

interface Props {
  pose: Pose;
  photoUri: string;
  onBack: () => void;
  onRetake: () => void;
}

export function PoseCapturePreviewScreen({ pose, photoUri, onBack, onRetake }: Props) {
  const { t } = useI18n();
  const { tokens, showToast } = useV3Theme();
  const [busy, setBusy] = useState(false);
  const viewedRef = useRef<string | null>(null);

  useEffect(() => {
    const key = `${pose.id}:${photoUri}`;
    if (viewedRef.current === key) return;
    viewedRef.current = key;
    void TrackingManager.studio.resultView('pose_guide', pose.id, false);
  }, [photoUri, pose.id]);

  const handleRetake = () => {
    void TrackingManager.studio.resultAction('retake', 'pose_guide', pose.id, false);
    onRetake();
  };

  const handleSave = async () => {
    if (busy) return;
    let saved = false;
    setBusy(true);
    try {
      await saveImageToLibrary(photoUri);
      saved = true;
      void TrackingManager.studio.resultAction('save', 'pose_guide', pose.id, false);
      showToast(t('camera.savedToast'));
    } catch (error) {
      Alert.alert(
        t('common.error'),
        toSafeActionMessage(error, t('errors.savePhotoFailed'), SAFE_MEDIA_ERROR_MESSAGES)
      );
    } finally {
      setBusy(false);
    }
    if (saved) {
      const showedRating = await RatingManager.tryPromptAfterDelight({
        trigger: 'pose_save',
        photoUri,
        caption: pose.title,
        flowType: 'pose_guide',
        itemId: pose.id
      });
      if (!showedRating) {
        await AdsManager.showInterstitialIfAppropriate('pose_save', { pose_id: pose.id });
      }
    }
  };

  const handleShare = async () => {
    if (busy) return;
    let shared = false;
    setBusy(true);
    try {
      await shareImage(photoUri);
      shared = true;
      void TrackingManager.studio.resultAction('share', 'pose_guide', pose.id, false);
    } catch (error) {
      Alert.alert(
        t('common.error'),
        toSafeActionMessage(error, t('errors.sharePhotoFailed'), SAFE_MEDIA_ERROR_MESSAGES)
      );
    } finally {
      setBusy(false);
    }
    if (shared) {
      const showedRating = await RatingManager.tryPromptAfterDelight({
        trigger: 'pose_share',
        photoUri,
        caption: pose.title,
        flowType: 'pose_guide',
        itemId: pose.id
      });
      if (!showedRating) {
        await AdsManager.showInterstitialIfAppropriate('pose_share', { pose_id: pose.id });
      }
    }
  };

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title={t('poses.capturePreviewTitle')}
          subtitle={t('poses.subtitle')}
          onBack={onBack}
        />

        <View style={styles.stageWrap}>
          <DoubleBezel style={styles.bezel} coreStyle={styles.bezelCore}>
            <View style={styles.imageClip}>
              <Image source={{ uri: photoUri }} style={styles.image} resizeMode="cover" />
              <View style={[styles.poseBadge, { backgroundColor: tokens.accent }]}>
                <Text style={[styles.poseBadgeText, { color: tokens.onAccent }]}>
                  {t('poses.poseLock')}
                </Text>
              </View>
            </View>
            <View style={styles.metaRow}>
              <Text numberOfLines={1} style={[styles.poseTitle, { color: tokens.text }]}>
                {pose.title}
              </Text>
              <Text style={[styles.metaRight, { color: tokens.muted }]}>
                {t('poses.fullResolution')}
              </Text>
            </View>
          </DoubleBezel>
        </View>

        <PhotoResultActionDock
          busy={busy}
          onRetake={handleRetake}
          onSave={() => void handleSave()}
          onShare={() => void handleShare()}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'space-between'
  },
  stageWrap: {
    flex: 1,
    paddingBottom: 10,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  bezel: {
    flex: 1
  },
  bezelCore: {
    flex: 1,
    gap: 10,
    padding: 8
  },
  imageClip: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    flex: 1,
    overflow: 'hidden',
    position: 'relative'
  },
  image: {
    height: '100%',
    width: '100%'
  },
  poseBadge: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    position: 'absolute',
    right: 12,
    top: 12
  },
  poseBadgeText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 4,
    paddingHorizontal: 6
  },
  poseTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    marginRight: 8
  },
  metaRight: {
    fontFamily: monoFont,
    fontSize: 11.5,
    fontWeight: '600'
  }
});
