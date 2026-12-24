import { Image as ExpoImage, type ImageStyle as ExpoImageStyle } from 'expo-image';
import { type ImageStyle as RNImageStyle, type StyleProp } from 'react-native';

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
  const isRemote = isRemotePoseUrl(asset.assetKey);
  return (
    <ExpoImage
      source={asset.source}
      style={style as StyleProp<ExpoImageStyle>}
      contentFit={contentFit}
      cachePolicy={isRemote ? 'disk' : 'memory-disk'}
      transition={isRemote ? transition : 0}
      recyclingKey={recyclingKey ?? asset.assetKey}
      priority={priority}
    />
  );
}
