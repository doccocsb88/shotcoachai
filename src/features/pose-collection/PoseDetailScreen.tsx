import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import { SubHeader } from '../../components/v3/SubHeader';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose } from '../../models/pose';
import { getCollectionById } from './poseCollectionCatalog';

interface Props {
  pose: Pose;
  onBack: () => void;
  onOpenCollection?: () => void;
  onUsePose: (pose: Pose) => void;
}

function chipLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

export function PoseDetailScreen({ pose, onBack, onOpenCollection, onUsePose }: Props) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { tokens, cardShadow } = useV3Theme();
  const heroHeight = Math.min(280, Math.round(windowHeight * 0.34));
  const collection = pose.collectionId ? getCollectionById(pose.collectionId) : undefined;
  const breadcrumbLabel = collection
    ? `${collection.title} · ${chipLabel(pose.primaryLocation)}`
    : chipLabel(pose.primaryLocation);

  const chips = [
    chipLabel(pose.primaryLocation),
    pose.subjectCount === 1 ? 'Solo' : pose.subjectCount === 2 ? 'Couple' : `${pose.subjectCount}`,
    ...pose.subjectTypes.filter(type => type !== 'any').map(chipLabel),
    chipLabel(pose.bodyPosition),
    ...(pose.difficulty ? [chipLabel(pose.difficulty)] : []),
    ...(pose.mood ?? []).slice(0, 2).map(chipLabel)
  ];

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title={pose.title}
          subtitle={breadcrumbLabel.toUpperCase()}
          onBack={onBack}
          rightSlot={
            onOpenCollection ? (
              <Pressable
                onPress={onOpenCollection}
                style={[
                  styles.collectionBtn,
                  {
                    backgroundColor: tokens.chipBg,
                    borderColor: tokens.chipBorder
                  }
                ]}
              >
                <Text style={[styles.collectionBtnText, { color: tokens.accentText }]}>
                  Collection
                </Text>
              </Pressable>
            ) : undefined
          }
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <DoubleBezel coreStyle={styles.bezelCore}>
            <View style={[styles.heroFrame, { height: heroHeight }]}>
              <Image source={pose.browsingImage.source} style={styles.hero} resizeMode="cover" />
              {pose.overlayImage ? (
                <Image
                  source={pose.overlayImage.source}
                  style={styles.heroOverlay}
                  resizeMode="contain"
                />
              ) : null}
            </View>
          </DoubleBezel>

          <View style={styles.chipRow}>
            {chips.map(chip => (
              <View
                key={chip}
                style={[
                  styles.chip,
                  {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accentBorder
                  }
                ]}
              >
                <Text style={[styles.chipText, { color: tokens.accentText }]}>{chip}</Text>
              </View>
            ))}
          </View>

          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              cardShadow
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.text }]}>How to pose</Text>
            <Text style={[styles.sectionBody, { color: tokens.muted }]}>{pose.howToPose}</Text>
          </View>

          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              cardShadow
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.text }]}>Camera guidance</Text>
            <Text style={[styles.sectionBody, { color: tokens.muted }]}>
              {pose.cameraGuidance}
            </Text>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <IslandButton
            title={pose.overlayImage ? 'Open in Pose Camera' : 'Guide Coming Soon'}
            onPress={() => onUsePose(pose)}
            disabled={!pose.overlayImage}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  collectionBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  collectionBtnText: {
    fontSize: 12,
    fontWeight: '700'
  },
  scroll: {
    flex: 1
  },
  content: {
    gap: 14,
    paddingBottom: 24,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  bezelCore: {
    padding: 8
  },
  heroFrame: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    width: '100%'
  },
  hero: {
    height: '100%',
    width: '100%'
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    height: '100%',
    opacity: 0.9,
    width: '100%'
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5
  },
  chipText: {
    fontSize: 12,
    fontWeight: '800'
  },
  infoCard: {
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
    padding: 14
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800'
  },
  sectionBody: {
    fontSize: 13.5,
    lineHeight: 19.5
  },
  footer: {
    paddingBottom: 24,
    paddingHorizontal: 16,
    paddingTop: 8
  }
});
