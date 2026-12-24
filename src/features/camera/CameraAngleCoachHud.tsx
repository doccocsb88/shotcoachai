import { Animated, StyleSheet, View } from 'react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import { CameraOrientationEvaluation } from './cameraOrientationMath';
import { IconRotateStyle } from './useCameraIconRotation';

interface CameraAngleCoachHudProps {
  evaluation: CameraOrientationEvaluation | null;
  top: number;
  bottom: number;
  showPitchGauge: boolean;
  iconRotateStyle?: IconRotateStyle;
}

export function CameraAngleCoachHud({
  evaluation,
  top,
  bottom,
  showPitchGauge,
  iconRotateStyle
}: CameraAngleCoachHudProps) {
  const { tokens } = useV3Theme();

  if (!evaluation) {
    return null;
  }

  const clampedRoll = Math.max(-25, Math.min(25, evaluation.rollDeg));
  const lockedColor = tokens.id === 'obsidian_lime' ? tokens.accent : tokens.success;
  const horizonColor = evaluation.isHorizonLevel ? lockedColor : 'rgba(255,255,255,0.78)';
  const pitchDotColor = evaluation.isPitchInRange
    ? lockedColor
    : evaluation.alignmentState === 'close'
      ? tokens.warning
      : '#FFFFFF';

  return (
    <View pointerEvents="none" style={[styles.root, { top, bottom }]}>
      {/* Center Horizon Level Reticle */}
      <Animated.View style={[styles.horizonCenterWrap, iconRotateStyle]}>
        <View style={styles.horizonTickLeft} />
        <View
          style={[
            styles.horizonBar,
            {
              backgroundColor: horizonColor,
              transform: [{ rotate: `${-clampedRoll}deg` }]
            }
          ]}
        />
        <View style={styles.horizonTickRight} />
      </Animated.View>

      {/* Right-Edge Compact Pitch Gauge (for Low/High/Eye-Level targets in Pose Mode) */}
      {showPitchGauge && evaluation.showPitchGauge ? (
        <View style={styles.pitchTrackWrap}>
          <View style={styles.pitchTrack}>
            <View
              style={[
                styles.pitchTargetBand,
                {
                  borderColor: evaluation.isPitchInRange
                    ? lockedColor
                    : 'rgba(198, 255, 61, 0.35)',
                  backgroundColor: evaluation.isPitchInRange
                    ? tokens.id === 'obsidian_lime'
                      ? 'rgba(198, 255, 61, 0.22)'
                      : 'rgba(16, 185, 129, 0.24)'
                    : tokens.id === 'obsidian_lime'
                      ? 'rgba(198, 255, 61, 0.08)'
                      : 'rgba(16, 185, 129, 0.10)'
                }
              ]}
            />
            <View
              style={[
                styles.pitchDot,
                {
                  backgroundColor: pitchDotColor,
                  transform: [{ translateY: -evaluation.pitchOffsetNormalized * 34 }]
                }
              ]}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    justifyContent: 'center',
    left: 16,
    position: 'absolute',
    right: 16,
    zIndex: 12
  },
  horizonCenterWrap: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center'
  },
  horizonTickLeft: {
    backgroundColor: 'rgba(255,255,255,0.32)',
    borderRadius: 1,
    height: 1.5,
    width: 14
  },
  horizonTickRight: {
    backgroundColor: 'rgba(255,255,255,0.32)',
    borderRadius: 1,
    height: 1.5,
    width: 14
  },
  horizonBar: {
    borderRadius: 2,
    height: 2,
    width: 84
  },
  pitchTrackWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    right: 2
  },
  pitchTrack: {
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.56)',
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    borderWidth: 1,
    height: 94,
    justifyContent: 'center',
    width: 18
  },
  pitchTargetBand: {
    borderRadius: 6,
    borderWidth: 1,
    height: 22,
    width: 12
  },
  pitchDot: {
    borderRadius: 4.5,
    height: 9,
    position: 'absolute',
    width: 9
  }
});
