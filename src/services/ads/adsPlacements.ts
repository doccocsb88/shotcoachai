export type AdsPlacementId =
  | 'tab_switch'
  | 'select_film_recipe'
  | 'film_studio_switch_recipe'
  | 'film_studio_exit'
  | 'open_pose_collection'
  | 'pose_entry'
  | 'pose_switch'
  | 'pose_save'
  | 'pose_share'
  | 'pose_preview_exit'
  | 'result_save'
  | 'result_share'
  | 'result_exit'
  | 'select_darkroom_tool'
  | 'history_item_open';

export interface AdsPlacementConfig {
  enabled: boolean;
  minCount: number;
  everyN: number;
  cooldownSec?: number;
}

export const ALL_ADS_PLACEMENT_IDS: readonly AdsPlacementId[] = [
  'tab_switch',
  'select_film_recipe',
  'film_studio_switch_recipe',
  'film_studio_exit',
  'open_pose_collection',
  'pose_entry',
  'pose_switch',
  'pose_save',
  'pose_share',
  'pose_preview_exit',
  'result_save',
  'result_share',
  'result_exit',
  'select_darkroom_tool',
  'history_item_open'
] as const;

export const DEFAULT_ADS_PLACEMENTS: Record<AdsPlacementId, AdsPlacementConfig> = {
  tab_switch: { enabled: true, minCount: 2, everyN: 2 },
  select_film_recipe: { enabled: true, minCount: 2, everyN: 3 },
  film_studio_switch_recipe: { enabled: false, minCount: 4, everyN: 4 },
  film_studio_exit: { enabled: true, minCount: 1, everyN: 1 },
  open_pose_collection: { enabled: true, minCount: 1, everyN: 2 },
  pose_entry: { enabled: true, minCount: 1, everyN: 1 },
  pose_switch: { enabled: false, minCount: 4, everyN: 4 },
  pose_save: { enabled: true, minCount: 1, everyN: 1 },
  pose_share: { enabled: true, minCount: 1, everyN: 1 },
  pose_preview_exit: { enabled: true, minCount: 1, everyN: 1 },
  result_save: { enabled: true, minCount: 1, everyN: 1 },
  result_share: { enabled: true, minCount: 1, everyN: 1 },
  result_exit: { enabled: true, minCount: 1, everyN: 1 },
  select_darkroom_tool: { enabled: false, minCount: 1, everyN: 2 },
  history_item_open: { enabled: false, minCount: 2, everyN: 2 }
};

export function cloneDefaultAdsPlacements(): Record<AdsPlacementId, AdsPlacementConfig> {
  const next = {} as Record<AdsPlacementId, AdsPlacementConfig>;
  for (const id of ALL_ADS_PLACEMENT_IDS) {
    next[id] = { ...DEFAULT_ADS_PLACEMENTS[id] };
  }
  return next;
}
