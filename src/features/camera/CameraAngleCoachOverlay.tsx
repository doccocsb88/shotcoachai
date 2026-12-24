import { memo } from 'react';

import { CameraAngleCoachHud } from './CameraAngleCoachHud';
import { IconRotateStyle } from './useCameraIconRotation';
import { useCameraOrientationCoach } from './useCameraOrientationCoach';

interface CameraAngleCoachOverlayProps {
  enabled: boolean;
  showHud: boolean;
  targetAngle: Parameters<typeof useCameraOrientationCoach>[0]['targetAngle'];
  cameraFacing: 'front' | 'back';
  physicalOrientation: Parameters<typeof useCameraOrientationCoach>[0]['physicalOrientation'];
  hapticsEnabled: boolean;
  top: number;
  bottom: number;
  showPitchGauge: boolean;
  iconRotateStyle?: IconRotateStyle;
}

export const CameraAngleCoachOverlay = memo(function CameraAngleCoachOverlay({
  enabled,
  showHud,
  targetAngle,
  cameraFacing,
  physicalOrientation,
  hapticsEnabled,
  top,
  bottom,
  showPitchGauge,
  iconRotateStyle
}: CameraAngleCoachOverlayProps) {
  const orientationCoach = useCameraOrientationCoach({
    enabled,
    targetAngle,
    cameraFacing,
    physicalOrientation,
    hapticsEnabled
  });

  if (!showHud) {
    return null;
  }

  return (
    <CameraAngleCoachHud
      evaluation={orientationCoach.evaluation}
      top={top}
      bottom={bottom}
      showPitchGauge={showPitchGauge}
      iconRotateStyle={iconRotateStyle}
    />
  );
});
