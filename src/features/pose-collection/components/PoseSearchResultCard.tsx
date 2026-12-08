import { StyleProp, ViewStyle } from 'react-native';

import { Pose } from '../../../models/pose';
import { PoseCard } from './PoseCard';

interface Props {
  pose: Pose;
  collectionTitle: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  isHighlighted?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  isLocked?: boolean;
  onRepose?: () => void;
  isReposeLocked?: boolean;
}

export function PoseSearchResultCard({
  pose,
  collectionTitle,
  onPress,
  style,
  isHighlighted = false,
  isFavorite = false,
  onToggleFavorite,
  isLocked = false,
  onRepose,
  isReposeLocked = false
}: Props) {
  return (
    <PoseCard
      pose={pose}
      collectionLabel={collectionTitle}
      isHighlighted={isHighlighted}
      isFavorite={isFavorite}
      onToggleFavorite={onToggleFavorite}
      isLocked={isLocked}
      onRepose={onRepose}
      isReposeLocked={isReposeLocked}
      onPress={onPress}
      showOutline
      style={style}
    />
  );
}
