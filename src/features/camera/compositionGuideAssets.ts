import type { ImageSourcePropType } from 'react-native';

import type { ActiveCompositionGuideId } from './compositionGuides';

export const COMPOSITION_GUIDE_DEMO_IMAGES: Record<
  ActiveCompositionGuideId,
  ImageSourcePropType
> = {
  thirds: require('../../../assets/composition-guides/thirds.webp'),
  phi_grid: require('../../../assets/composition-guides/phi_grid.webp'),
  golden_spiral: require('../../../assets/composition-guides/golden_spiral.webp'),
  thirds_h: require('../../../assets/composition-guides/thirds_h.webp'),
  thirds_v: require('../../../assets/composition-guides/thirds_v.webp'),
  center_cross: require('../../../assets/composition-guides/center_cross.webp'),
  center_v: require('../../../assets/composition-guides/center_v.webp'),
  center_h: require('../../../assets/composition-guides/center_h.webp'),
  frame: require('../../../assets/composition-guides/frame.webp'),
  negative_space: require('../../../assets/composition-guides/negative_space.webp'),
  leading_lines: require('../../../assets/composition-guides/leading_lines.webp'),
  diagonal: require('../../../assets/composition-guides/diagonal.webp'),
  diagonal_cross: require('../../../assets/composition-guides/diagonal_cross.webp'),
  radial: require('../../../assets/composition-guides/radial.webp'),
  s_curve: require('../../../assets/composition-guides/s_curve.webp'),
  triangle: require('../../../assets/composition-guides/triangle.webp'),
  golden_triangle: require('../../../assets/composition-guides/golden_triangle.webp'),
  l_frame: require('../../../assets/composition-guides/l_frame.webp'),
  circle: require('../../../assets/composition-guides/circle.webp')
};
