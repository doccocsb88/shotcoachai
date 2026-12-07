import { CameraIntent } from '../../core/navigation/navigationTypes';
import { TrackingManager } from './TrackingManager';
import { FlowEntrySource, TrackingFlowType } from './trackingTypes';

export function trackingFlowTypeFromIntent(intent: CameraIntent): TrackingFlowType {
  if (intent.type === 'coach') return 'ai_coach_live';
  if (intent.type === 'tool') return 'darkroom_tool';
  return 'photo_recipe';
}

export function trackingItemIdFromIntent(intent: CameraIntent): string | undefined {
  if (intent.type === 'tool') return intent.toolId;
  if (intent.type === 'recipe') return intent.recipeId;
  return 'direct_coach';
}

export function startTrackedCameraFlow(
  intent: CameraIntent,
  entrySource: FlowEntrySource
) {
  const flowType = trackingFlowTypeFromIntent(intent);
  const itemId = trackingItemIdFromIntent(intent);
  void TrackingManager.studio.startFlow(flowType, entrySource, itemId);
}

export function toTrackingFlowType(flowType: string): TrackingFlowType {
  if (flowType === 'aiCoach') return 'ai_coach_critique';
  if (flowType === 'editingTool') return 'darkroom_tool';
  if (flowType === 'photoRecipe') return 'photo_recipe';
  return 'pose_guide';
}
