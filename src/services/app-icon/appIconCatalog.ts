import { ImageSourcePropType } from 'react-native';

export type AppIconId =
  | 'default'
  | 'live_coach'
  | 'pose_horizon'
  | 'silver_monolith'
  | 'obsidian_crimson'
  | 'cobalt_iris';

export type AppIconCategory = 'pose_coach' | 'optical';

export interface AppIconOption {
  id: AppIconId;
  title: string;
  subtitle: string;
  category: AppIconCategory;
  isDefault?: boolean;
  preview: ImageSourcePropType;
}

export const APP_ICON_CATALOG: AppIconOption[] = [
  {
    id: 'default',
    title: 'Pose Silhouette',
    subtitle: 'Cobalt viewfinder + pose guide outline',
    category: 'pose_coach',
    isDefault: true,
    preview: require('../../../assets/app-icons/pose-silhouette.png')
  },
  {
    id: 'live_coach',
    title: 'Live Framing Coach',
    subtitle: 'Silver body + rule-of-thirds lock',
    category: 'pose_coach',
    preview: require('../../../assets/app-icons/live-coach.png')
  },
  {
    id: 'pose_horizon',
    title: 'Pose Lock Horizon',
    subtitle: 'Obsidian dial + portrait subject lock',
    category: 'pose_coach',
    preview: require('../../../assets/app-icons/pose-horizon.png')
  },
  {
    id: 'silver_monolith',
    title: 'Silver Monolith',
    subtitle: 'Brushed aluminum + sapphire iris',
    category: 'optical',
    preview: require('../../../assets/app-icons/silver-monolith.png')
  },
  {
    id: 'obsidian_crimson',
    title: 'Obsidian Crimson',
    subtitle: 'Anodized dark barrel + crimson dot',
    category: 'optical',
    preview: require('../../../assets/app-icons/obsidian-crimson.png')
  },
  {
    id: 'cobalt_iris',
    title: 'Cobalt Iris',
    subtitle: 'Liquid glass viewfinder + AI star',
    category: 'optical',
    preview: require('../../../assets/app-icons/cobalt-iris.png')
  }
];

export function isAppIconId(value: string | null | undefined): value is AppIconId {
  return APP_ICON_CATALOG.some(item => item.id === value);
}

export function getAppIconOption(id: AppIconId): AppIconOption {
  return APP_ICON_CATALOG.find(item => item.id === id) ?? APP_ICON_CATALOG[0];
}
