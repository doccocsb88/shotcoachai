import { useEffect, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { useV3Theme } from '../../../core/store/studioThemeStore';
import { Pose } from '../../../models/pose';
import { PoseAssetImage } from './PoseAssetImage';

interface Props {
  poses: Pose[];
  selectedPoseId: string;
  onSelectPose: (pose: Pose) => void;
  compact?: boolean;
}

const THUMB_WIDTH = 48;
const COMPACT_THUMB_SIZE = 40;

export function PoseCameraPoseStrip({
  poses,
  selectedPoseId,
  onSelectPose,
  compact = false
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
      contentContainerStyle={compact ? styles.listContentCompact : styles.listContent}
      onScrollToIndexFailed={info => {
        listRef.current?.scrollToOffset({
          animated: true,
          offset: info.averageItemLength * info.index
        });
      }}
      renderItem={({ item }) => {
        const isSelected = item.id === selectedPoseId;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelectPose(item)}
            style={({ pressed }) => [
              compact ? styles.itemCompact : styles.item,
              pressed && styles.pressed
            ]}
          >
            <View
              style={[
                compact ? styles.thumbFrameCompact : styles.thumbFrame,
                isSelected
                  ? { borderColor: tokens.accent, borderWidth: 2, opacity: 1 }
                  : styles.thumbFrameInactive
              ]}
            >
              <PoseAssetImage
                asset={item.browsingImage}
                style={styles.thumbImage}
                contentFit="cover"
                transition={80}
                recyclingKey={item.id}
              />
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
  listContentCompact: {
    gap: 6,
    paddingVertical: 1
  },
  item: {
    width: THUMB_WIDTH
  },
  itemCompact: {
    width: COMPACT_THUMB_SIZE
  },
  thumbFrame: {
    backgroundColor: '#0B121D',
    borderCurve: 'continuous',
    borderRadius: 12,
    height: 58,
    overflow: 'hidden',
    width: THUMB_WIDTH
  },
  thumbFrameCompact: {
    backgroundColor: '#0B121D',
    borderCurve: 'continuous',
    borderRadius: 10,
    height: COMPACT_THUMB_SIZE,
    overflow: 'hidden',
    width: COMPACT_THUMB_SIZE
  },
  thumbFrameInactive: {
    borderColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1.5,
    opacity: 0.66
  },
  thumbImage: {
    height: '100%',
    width: '100%'
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }]
  }
});
