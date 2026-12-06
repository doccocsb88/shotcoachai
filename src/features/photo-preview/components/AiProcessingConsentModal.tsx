import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '../../../components/common/PrimaryButton';
import { DoubleBezel } from '../../../components/v3/DoubleBezel';
import { IslandButton } from '../../../components/v3/IslandButton';
import { useV3Theme } from '../../../core/store/studioThemeStore';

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
  const { tokens } = useV3Theme();

  if (!visible) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.portal]}>
      <View style={styles.modalRoot}>
        <Pressable
          accessibilityLabel="Cancel AI processing consent"
          accessibilityRole="button"
          onPress={onCancel}
          style={styles.modalBackdrop}
        />

        <DoubleBezel style={styles.bezelOuter} coreStyle={styles.consentCore}>
          <Text style={[styles.consentTitle, { color: tokens.text }]}>
            AI Processing Notice
          </Text>
          <Text style={[styles.consentBody, { color: tokens.muted }]}>
            To provide AI-powered optical analysis and studio preview generation, selected photos
            will be securely sent to OpenAI for processing.
          </Text>

          <View style={styles.consentSection}>
            <Text style={[styles.consentSectionTitle, { color: tokens.text }]}>
              Data shared:
            </Text>
            <ConsentBullet
              text="Selected photos"
              accent={tokens.accent}
              muted={tokens.muted}
            />
            <ConsentBullet
              text="Photography instructions"
              accent={tokens.accent}
              muted={tokens.muted}
            />
          </View>

          <View style={styles.consentSection}>
            <Text style={[styles.consentSectionTitle, { color: tokens.text }]}>
              Purpose:
            </Text>
            <ConsentBullet
              text="Optical framing & lighting analysis"
              accent={tokens.accent}
              muted={tokens.muted}
            />
            <ConsentBullet
              text="Pose & composition recommendations"
              accent={tokens.accent}
              muted={tokens.muted}
            />
            <ConsentBullet
              text="Identity-safe AI studio previews"
              accent={tokens.accent}
              muted={tokens.muted}
            />
          </View>

          <Text style={[styles.consentBody, { color: tokens.muted }]}>
            By continuing, you consent to this processing.
          </Text>

          <View style={styles.consentActions}>
            <IslandButton title="Continue" onPress={onContinue} />
            <PrimaryButton title="Cancel" onPress={onCancel} variant="secondary" />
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
