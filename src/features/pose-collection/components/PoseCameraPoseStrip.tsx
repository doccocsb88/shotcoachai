import { useEffect, useRef } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { monoFont } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { Pose } from '../../../models/pose';
import type { IconRotateStyle } from '../../camera/useCameraIconRotation';
import { PoseAssetImage } from './PoseAssetImage';

interface Props {
  poses: Pose[];
  selectedPoseId: string;
  onSelectPose: (pose: Pose) => void;
  iconRotateStyle?: IconRotateStyle;
  isPoseLocked?: (pose: Pose, index: number) => boolean;
}

const THUMB_WIDTH = 48;
const THUMB_HEIGHT = 58;
const THUMB_ROTATE_SIZE = Math.max(THUMB_WIDTH, THUMB_HEIGHT);

export function PoseCameraPoseStrip({
  poses,
  selectedPoseId,
  onSelectPose,
  iconRotateStyle,
  isPoseLocked
}: Props) {
  const listRef = useRef<FlatList<Pose>>(null);
  const { tokens } = useV3Theme();

  useEffect(() => {
    const selectedIndex = poses.findIndex(entry => entry.id === selectedPoseId);
    if (selectedIndex < 0) return;

    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({
        animated: true,
        index: selectedIndex,
        viewPosition: 0.5
      });
    });
  }, [poses, selectedPoseId]);

  if (poses.length <= 1) {
    return null;
  }

  return (
    <FlatList
      ref={listRef}
      horizontal
      data={poses}
      keyExtractor={item => item.id}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.listContent}
      onScrollToIndexFailed={info => {
        listRef.current?.scrollToOffset({
          animated: true,
          offset: info.averageItemLength * info.index
        });
      }}
      renderItem={({ item, index }) => {
        const isSelected = item.id === selectedPoseId;
        const locked = isPoseLocked?.(item, index) ?? false;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelectPose(item)}
            style={({ pressed }) => [
              styles.item,
              pressed && styles.pressed
            ]}
          >
            <View
              style={[
                styles.thumbFrame,
                isSelected
                  ? { borderColor: tokens.accent, borderWidth: 2, opacity: 1 }
                  : styles.thumbFrameInactive
              ]}
            >
              <Animated.View style={[styles.thumbImageWrap, iconRotateStyle]}>
                <PoseAssetImage
                  asset={item.browsingImage}
                  style={styles.thumbImage}
                  contentFit="cover"
                  transition={80}
                  recyclingKey={item.id}
                />
              </Animated.View>
              {locked ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.proPill,
                    {
                      backgroundColor: 'rgba(12, 16, 24, 0.78)',
                      borderColor: tokens.accentBorder
                    }
                  ]}
                >
                  <Text style={styles.proPillText}>PRO</Text>
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  listContent: {
    gap: 8,
    paddingVertical: 2
  },
  item: {
    width: THUMB_WIDTH
  },
  thumbFrame: {
    alignItems: 'center',
    backgroundColor: '#0B121D',
    borderCurve: 'continuous',
    borderRadius: 12,
    height: THUMB_HEIGHT,
    justifyContent: 'center',
    overflow: 'hidden',
    width: THUMB_WIDTH
  },
  thumbFrameInactive: {
    borderColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1.5,
    opacity: 0.66
  },
  thumbImageWrap: {
    height: THUMB_ROTATE_SIZE,
    width: THUMB_ROTATE_SIZE
  },
  thumbImage: {
    height: '100%',
    width: '100%'
  },
  proPill: {
    borderRadius: 5,
    borderWidth: 1,
    paddingHorizontal: 3.5,
    paddingVertical: 1,
    position: 'absolute',
    right: 3,
    top: 3
  },
  proPillText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 7.5,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }]
  }
});
