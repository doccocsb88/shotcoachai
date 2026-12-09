import { StyleProp, ViewStyle } from 'react-native';

import { Pose } from '../../../models/pose';
import { PoseCard } from './PoseCard';

interface Props {
  pose: Pose;
  collectionTitle: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  isHighlighted?: boolean;
}

export function PoseSearchResultCard({
  pose,
  collectionTitle,
  onPress,
  style,
  isHighlighted = false
}: Props) {
  return (
    <PoseCard
      pose={pose}
      collectionLabel={collectionTitle}
      isHighlighted={isHighlighted}
      onPress={onPress}
      showOutline
      style={style}
    />
  );
}
