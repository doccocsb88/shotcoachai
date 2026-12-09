import { Image as ExpoImage, type ImageStyle as ExpoImageStyle } from 'expo-image';
import {
  Image as RNImage,
  type ImageStyle as RNImageStyle,
  type StyleProp,
  StyleSheet
} from 'react-native';

import type { PoseAsset } from '../../../models/pose';
import { isRemotePoseUrl } from '../poseImageCache';

export interface PoseAssetImageProps {
  asset: PoseAsset;
  style?: StyleProp<RNImageStyle>;
  contentFit?: 'cover' | 'contain';
  transition?: number;
  recyclingKey?: string;
  priority?: 'low' | 'normal' | 'high';
}

export function PoseAssetImage({
  asset,
  style,
  contentFit = 'cover',
  transition = 120,
  recyclingKey,
  priority = 'normal'
}: PoseAssetImageProps) {
  if (isRemotePoseUrl(asset.assetKey)) {
    return (
      <ExpoImage
        source={asset.source}
        style={style as StyleProp<ExpoImageStyle>}
        contentFit={contentFit}
        cachePolicy="disk"
        transition={transition}
        recyclingKey={recyclingKey ?? asset.assetKey}
        priority={priority}
      />
    );
  }

  // RNImage keeps bundled Metro assets' intrinsic 1024x1024 size when styled only
  // with StyleSheet.absoluteFill, clipping to the top-left corner unless width/height are 100%.
  const flatStyle = StyleSheet.flatten(style);
  const needsFillDimensions =
    flatStyle?.position === 'absolute' &&
    flatStyle.top === 0 &&
    flatStyle.bottom === 0 &&
    flatStyle.left === 0 &&
    flatStyle.right === 0 &&
    (flatStyle.width === undefined || flatStyle.height === undefined);

  return (
    <RNImage
      source={asset.source}
      style={needsFillDimensions ? [style, styles.fillSize] : style}
      resizeMode={contentFit}
    />
  );
}

const styles = StyleSheet.create({
  fillSize: {
    height: '100%',
    width: '100%'
  }
});
