import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '../../../components/common/PrimaryButton';
import { DoubleBezel } from '../../../components/v3/DoubleBezel';
import { IslandButton } from '../../../components/v3/IslandButton';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { useI18n } from '../../../i18n';

interface AiProcessingConsentModalProps {
  visible: boolean;
  onCancel: () => void;
  onContinue: () => void;
}

export function AiProcessingConsentModal({
  visible,
  onCancel,
  onContinue
}: AiProcessingConsentModalProps) {
  const { t } = useI18n();
  const { tokens } = useV3Theme();

  if (!visible) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.portal]}>
      <View style={styles.modalRoot}>
        <Pressable
          accessibilityLabel={t('consent.cancelA11y')}
          accessibilityRole="button"
          onPress={onCancel}
          style={styles.modalBackdrop}
        />

        <DoubleBezel style={styles.bezelOuter} coreStyle={styles.consentCore}>
          <Text style={[styles.consentTitle, { color: tokens.text }]}>
            {t('consent.title')}
          </Text>
          <Text style={[styles.consentBody, { color: tokens.muted }]}>
            {t('consent.body')}
          </Text>

          <View style={styles.consentSection}>
            <Text style={[styles.consentSectionTitle, { color: tokens.text }]}>
              {t('consent.dataSharedTitle')}
            </Text>
            <ConsentBullet
              text={t('consent.dataPhotos')}
              accent={tokens.accent}
              muted={tokens.muted}
            />
            <ConsentBullet
              text={t('consent.dataInstructions')}
              accent={tokens.accent}
              muted={tokens.muted}
            />
          </View>

          <View style={styles.consentSection}>
            <Text style={[styles.consentSectionTitle, { color: tokens.text }]}>
              {t('consent.purposeTitle')}
            </Text>
            <ConsentBullet
              text={t('consent.purposeAnalysis')}
              accent={tokens.accent}
              muted={tokens.muted}
            />
            <ConsentBullet
              text={t('consent.purposePose')}
              accent={tokens.accent}
              muted={tokens.muted}
            />
            <ConsentBullet
              text={t('consent.purposePreviews')}
              accent={tokens.accent}
              muted={tokens.muted}
            />
          </View>

          <Text style={[styles.consentBody, { color: tokens.muted }]}>
            {t('consent.footer')}
          </Text>

          <View style={styles.consentActions}>
            <IslandButton title={t('common.continue')} onPress={onContinue} />
            <PrimaryButton title={t('common.cancel')} onPress={onCancel} variant="secondary" />
          </View>
        </DoubleBezel>
      </View>
    </View>
  );
}

function ConsentBullet({
  text,
  accent,
  muted
}: {
  text: string;
  accent: string;
  muted: string;
}) {
  return (
    <View style={styles.consentBulletRow}>
      <Text style={[styles.consentBullet, { color: accent }]}>•</Text>
      <Text style={[styles.consentBulletText, { color: muted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  portal: {
    zIndex: 999,
    elevation: 999
  },
  modalRoot: {
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.62)',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject
  },
  bezelOuter: {
    maxWidth: 420,
    width: '100%'
  },
  consentCore: {
    gap: 12,
    padding: 20
  },
  consentTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3
  },
  consentBody: {
    fontSize: 13.5,
    lineHeight: 19.5
  },
  consentSection: {
    gap: 4
  },
  consentSectionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 2
  },
  consentBulletRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8
  },
  consentBullet: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 19
  },
  consentBulletText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19
  },
  consentActions: {
    gap: 8,
    marginTop: 6
  }
});
