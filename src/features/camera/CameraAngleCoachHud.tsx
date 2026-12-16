import { Animated, StyleSheet, Text, View } from 'react-native';

import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { CameraOrientationEvaluation } from './cameraOrientationMath';
import { IconRotateStyle } from './useCameraIconRotation';

interface CameraAngleCoachHudProps {
  evaluation: CameraOrientationEvaluation | null;
  top: number;
  bottom: number;
  showAnglePill: boolean;
  iconRotateStyle?: IconRotateStyle;
}

export function CameraAngleCoachHud({
  evaluation,
  top,
  bottom,
  showAnglePill,
  iconRotateStyle
}: CameraAngleCoachHudProps) {
  const { tokens } = useV3Theme();

  if (!evaluation) {
    return null;
  }

  const clampedRoll = Math.max(-25, Math.min(25, evaluation.rollDeg));
  const horizonColor = evaluation.isHorizonLevel ? tokens.success : 'rgba(255,255,255,0.78)';
  const pillBorderColor =
    evaluation.alignmentState === 'locked'
      ? tokens.success
      : evaluation.alignmentState === 'close'
        ? tokens.accentBorder
        : 'rgba(255,255,255,0.18)';
  const statusDotColor =
    evaluation.alignmentState === 'locked'
      ? tokens.success
      : evaluation.alignmentState === 'close'
        ? tokens.warning
        : 'rgba(255,255,255,0.65)';
  const pitchDotColor = evaluation.isPitchInRange
    ? tokens.success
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
      {showAnglePill && evaluation.showPitchGauge ? (
        <View style={styles.pitchTrackWrap}>
          <View style={styles.pitchTrack}>
            <View
              style={[
                styles.pitchTargetBand,
                {
                  borderColor: evaluation.isPitchInRange
                    ? tokens.success
                    : 'rgba(16, 185, 129, 0.45)',
                  backgroundColor: evaluation.isPitchInRange
                    ? 'rgba(16, 185, 129, 0.24)'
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

      {/* Bottom-Center Compact Angle Status Pill */}
      {showAnglePill ? (
        <View style={styles.pillRow}>
          <View style={[styles.anglePill, { borderColor: pillBorderColor }]}>
            <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
            <Text style={styles.targetLabel}>{evaluation.targetLabel}</Text>
            <Text style={styles.separator}>·</Text>
            <Text numberOfLines={1} style={styles.cueText}>
              {evaluation.cueText}
            </Text>
            <Text style={[styles.horizonBadge, { color: horizonColor }]}>
              {evaluation.horizonLabel}
            </Text>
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
  },
  pillRow: {
    alignItems: 'center',
    bottom: 8,
    left: 0,
    position: 'absolute',
    right: 0
  },
  anglePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.74)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    maxWidth: '94%',
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  statusDot: {
    borderRadius: 3.5,
    height: 7,
    width: 7
  },
  targetLabel: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  separator: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 11,
    fontWeight: '700'
  },
  cueText: {
    color: 'rgba(255,255,255,0.88)',
    flexShrink: 1,
    fontSize: 11.5,
    fontWeight: '600'
  },
  horizonBadge: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    marginLeft: 2
  }
});
