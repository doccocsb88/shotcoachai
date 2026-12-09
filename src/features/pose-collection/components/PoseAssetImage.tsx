import { Image as ExpoImage, type ImageStyle as ExpoImageStyle } from 'expo-image';
import { Image as RNImage, type ImageStyle as RNImageStyle, type StyleProp } from 'react-native';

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

  return <RNImage source={asset.source} style={style} resizeMode={contentFit} />;
}
