import React from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import {
  Aperture,
  FilmStrip,
  type IconProps,
  type IconWeight
} from 'phosphor-react-native';

import { colors } from '../../constants/theme';
import { PhotoAiToolId } from '../../models/photoAiTool';

export interface ToolIconMeta {
  color: string;
  backgroundColor: string;
  /** Fallback vector icon for tools without a custom mask asset. */
  Icon: React.ComponentType<IconProps>;
}

/**
 * Monochrome alpha-mask icons (generated with Flow, cropped to 256px PNG).
 * Rendered with `tintColor`, so any colour / dark mode works from one asset.
 */
const TOOL_MASKS: Partial<Record<PhotoAiToolId, ImageSourcePropType>> = {
  enhance_photo: require('../../../assets/icons/tools/enhance_photo.png'),
  better_composition: require('../../../assets/icons/tools/better_composition.png'),
  light_color: require('../../../assets/icons/tools/light_color.png'),
  restore_color: require('../../../assets/icons/tools/restore_color.png'),
  upscale: require('../../../assets/icons/tools/upscale.png'),
  background_boost: require('../../../assets/icons/tools/background_boost.png'),
  replace_background: require('../../../assets/icons/tools/replace_background.png'),
  remove_object: require('../../../assets/icons/tools/remove_object.png'),
  expand_frame: require('../../../assets/icons/tools/expand_frame.png'),
  smooth_skin: require('../../../assets/icons/tools/smooth_skin.png')
};

const MONO: Omit<ToolIconMeta, 'Icon'> = { color: colors.text, backgroundColor: colors.surface };
const ACCENT: Omit<ToolIconMeta, 'Icon'> = { color: colors.primary, backgroundColor: colors.primaryLight };

const TOOL_ICON_MAP: Record<PhotoAiToolId, ToolIconMeta> = {
  ai_coach: { ...ACCENT, Icon: Aperture },
  enhance_photo: { ...ACCENT, Icon: Aperture },
  better_composition: { ...MONO, Icon: Aperture },
  light_color: { ...MONO, Icon: Aperture },
  restore_color: { ...MONO, Icon: Aperture },
  upscale: { ...MONO, Icon: Aperture },
  background_boost: { ...MONO, Icon: Aperture },
  replace_background: { ...MONO, Icon: Aperture },
  remove_object: { ...MONO, Icon: Aperture },
  expand_frame: { ...MONO, Icon: Aperture },
  smooth_skin: { ...MONO, Icon: Aperture },
  photo_recipe: { ...MONO, Icon: FilmStrip }
};

export function getToolIconMeta(id: PhotoAiToolId): ToolIconMeta {
  return TOOL_ICON_MAP[id] ?? TOOL_ICON_MAP.enhance_photo;
}

function ToolGlyph({ id, size, color, weight }: { id: PhotoAiToolId; size: number; color: string; weight: IconWeight }) {
  const mask = TOOL_MASKS[id];
  if (mask) {
    return (
      <Image
        source={mask}
        resizeMode="contain"
        style={{ width: size, height: size, tintColor: color }}
        accessibilityIgnoresInvertColors
      />
    );
  }
  const { Icon } = getToolIconMeta(id);
  return <Icon size={size} color={color} weight={weight} />;
}

export function ToolImageIcon({
  id,
  size,
  color,
  weight = 'bold',
  fallbackColor
}: {
  id: PhotoAiToolId;
  size: number;
  color?: string;
  weight?: IconWeight;
  fallbackColor?: string;
}) {
  const { color: defaultColor } = getToolIconMeta(id);
  return <ToolGlyph id={id} size={size} color={color ?? fallbackColor ?? defaultColor} weight={weight} />;
}

export function PhotoToolIcon({ id, color, size }: { id: PhotoAiToolId; color: string; size: number }) {
  return <ToolGlyph id={id} size={size} color={color} weight="bold" />;
}
