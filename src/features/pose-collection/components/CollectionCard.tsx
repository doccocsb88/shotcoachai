import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ArrowRight } from 'phosphor-react-native';

import { DoubleBezel } from '../../../components/v3/DoubleBezel';
import { monoFont } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { PoseAsset } from '../../../models/pose';
import { formatCollectionSubtitle } from '../poseCollectionCatalog';
import { PoseAssetImage } from './PoseAssetImage';

interface Props {
  title: string;
  subtitle: string;
  poseCount: number;
  coverImage: PoseAsset;
  outlineImage?: PoseAsset;
  kindLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function CollectionCard({
  title,
  subtitle,
  poseCount,
  coverImage,
  outlineImage,
  kindLabel,
  onPress,
  style
}: Props) {
  const { tokens } = useV3Theme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      <DoubleBezel coreStyle={styles.bezelCore}>
        <View style={styles.thumbFrame}>
          <PoseAssetImage asset={coverImage} style={styles.thumbImage} contentFit="cover" />
          {outlineImage ? (
            <PoseAssetImage
              asset={outlineImage}
              style={styles.outlineImage}
              contentFit="cover"
              transition={80}
            />
          ) : null}
        </View>

        <View style={styles.metaCol}>
          <View
            style={[
              styles.kindPill,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              }
            ]}
          >
            <Text style={[styles.kindPillText, { color: tokens.accentText }]}>
              {kindLabel.toUpperCase()}
            </Text>
          </View>

          <Text numberOfLines={1} style={[styles.title, { color: tokens.text }]}>
            {title}
          </Text>

          <Text numberOfLines={1} style={[styles.subtitle, { color: tokens.muted }]}>
            {formatCollectionSubtitle(poseCount, subtitle)}
          </Text>
        </View>

        <View
          style={[
            styles.arrowCircle,
            {
              backgroundColor: tokens.chipBg,
              borderColor: tokens.chipBorder
            }
          ]}
        >
          <ArrowRight size={15} color={tokens.text} weight="bold" />
        </View>
      </DoubleBezel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bezelCore: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    padding: 10
  },
  thumbFrame: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    height: 96,
    overflow: 'hidden',
    position: 'relative',
    width: 80
  },
  thumbImage: {
    height: '100%',
    width: '100%'
  },
  outlineImage: {
    ...StyleSheet.absoluteFillObject,
    height: '100%',
    opacity: 0.9,
    width: '100%'
  },
  metaCol: {
    flex: 1,
    gap: 4,
    minWidth: 0
  },
  kindPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  kindPillText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800'
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginTop: 2
  },
  subtitle: {
    fontSize: 12
  },
  arrowCircle: {
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    marginRight: 2,
    width: 36
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }]
  }
});
