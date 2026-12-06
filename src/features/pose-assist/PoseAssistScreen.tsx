import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '../../components/common/PrimaryButton';
import { Screen } from '../../components/common/Screen';
import { PoseOverlay } from '../../components/overlay/PoseOverlay';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { SubHeader } from '../../components/v3/SubHeader';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';

type TemplateId = 'pose_1' | 'pose_2' | 'pose_3';

const templates: Array<{ id: TemplateId; title: string; subtitle: string }> = [
  { id: 'pose_1', title: 'Pose 1', subtitle: 'Balanced, squared shoulders' },
  { id: 'pose_2', title: 'Pose 2', subtitle: 'Dynamic, slight twist' },
  { id: 'pose_3', title: 'Pose 3', subtitle: 'Arms up, follow-through' }
];

export function PoseAssistScreen({
  onBack,
  onContinue
}: {
  onBack: () => void;
  onContinue: () => void;
}) {
  const { tokens, cardShadow } = useV3Theme();
  const photo = useAnalysisStore(state => state.currentPhoto);
  const selected = useAnalysisStore(state => state.poseAiSelectedTemplateId);
  const setSelected = useAnalysisStore(state => state.setPoseAiSelectedTemplateId);

  if (!photo) {
    return (
      <Screen scroll={false}>
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          <SubHeader title="AI Pose Guide" subtitle="OVERLAY SELECTOR" onBack={onBack} />
          <View style={styles.empty}>
            <Text style={[styles.emptyText, { color: tokens.muted }]}>No photo selected</Text>
            <PrimaryButton title="Back" onPress={onBack} variant="secondary" />
          </View>
        </View>
      </Screen>
    );
  }

  const activeTemplate = (selected as TemplateId | undefined) ?? 'pose_1';

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader title="AI Pose Guide" subtitle="OVERLAY SELECTOR" onBack={onBack} />
        <View style={styles.content}>
          <DoubleBezel coreStyle={styles.bezelCore}>
            <View style={styles.imageFrame}>
              <Image source={{ uri: photo.uri }} style={styles.image} resizeMode="cover" />
              <PoseOverlay templateId={activeTemplate} />
            </View>
          </DoubleBezel>

          <View style={styles.templatesRow}>
            {templates.map(t => {
              const isActive = t.id === activeTemplate;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setSelected(t.id)}
                  style={({ pressed }) => [
                    styles.templateCard,
                    isActive
                      ? {
                          backgroundColor: tokens.accentSoft,
                          borderColor: tokens.accentBorder
                        }
                      : {
                          backgroundColor: tokens.card,
                          borderColor: tokens.cardBorder
                        },
                    !isActive && cardShadow,
                    pressed && styles.pressed
                  ]}
                >
                  <View style={[styles.templatePreview, { backgroundColor: tokens.chipBg }]}>
                    <PoseOverlay templateId={t.id} opacity={0.65} />
                  </View>
                  <Text style={[styles.templateTitle, { color: tokens.text }]}>
                    {t.title}
                  </Text>
                  <Text
                    style={[styles.templateSubtitle, { color: tokens.muted }]}
                    numberOfLines={1}
                  >
                    {t.subtitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <IslandButton title="Continue" onPress={onContinue} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  content: {
    flex: 1,
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  bezelCore: {
    padding: 8
  },
  imageFrame: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    height: 360,
    overflow: 'hidden',
    width: '100%'
  },
  image: {
    height: '100%',
    width: '100%'
  },
  templatesRow: {
    flexDirection: 'row',
    gap: 8
  },
  templateCard: {
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    padding: 10
  },
  templatePreview: {
    borderRadius: 12,
    height: 68,
    overflow: 'hidden',
    width: '100%'
  },
  templateTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 7
  },
  templateSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2
  },
  empty: {
    alignItems: 'center',
    flex: 1,
    gap: 16,
    justifyContent: 'center',
    padding: 24
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center'
  },
  pressed: {
    opacity: 0.75
  }
});
