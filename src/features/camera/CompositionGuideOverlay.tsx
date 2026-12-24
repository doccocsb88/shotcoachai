import { useCallback, useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useV3Theme } from '../../core/store/studioThemeStore';
import {
  buildCompositionGeometry,
  type CompositionGuideId
} from './compositionGuides';

interface CompositionGuideOverlayProps {
  guide: CompositionGuideId;
  variant?: number;
}

/**
 * Full-viewfinder optical SVG composition guide overlay.
 * Renders a subtle dark backing stroke, crisp white foreground stroke,
 * and theme-accent power-point markers in exact pixel space.
 */
export function CompositionGuideOverlay({
  guide,
  variant = 0
}: CompositionGuideOverlayProps) {
  const { tokens } = useV3Theme();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setSize(prev =>
      prev && Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
        ? prev
        : { width, height }
    );
  }, []);

  const geometry = useMemo(() => {
    if (!size || guide === 'off') return null;
    return buildCompositionGeometry(guide, size.width, size.height, variant, {
      isThumbnail: false
    });
  }, [guide, size, variant]);

  if (guide === 'off') {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      onLayout={handleLayout}
      style={StyleSheet.absoluteFill}
    >
      {size && geometry ? (
        <Svg width={size.width} height={size.height}>
          {/* Layer 1: dark contrast shadow backing */}
          {geometry.lines.map((line, idx) => (
            <Line
              key={`bl-${idx}`}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={line.subtle ? 'rgba(0, 0, 0, 0.18)' : 'rgba(0, 0, 0, 0.34)'}
              strokeWidth={line.subtle ? 1.6 : 2.4}
              strokeLinecap="round"
            />
          ))}
          {geometry.circles.map((circle, idx) => (
            <Circle
              key={`bc-${idx}`}
              cx={circle.cx}
              cy={circle.cy}
              r={circle.r}
              fill="none"
              stroke="rgba(0, 0, 0, 0.34)"
              strokeWidth={2.4}
            />
          ))}
          {geometry.paths.map((path, idx) => (
            <Path
              key={`bp-${idx}`}
              d={path.d}
              fill="none"
              stroke="rgba(0, 0, 0, 0.34)"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          ))}

          {/* Layer 2: optical white foreground */}
          {geometry.lines.map((line, idx) => (
            <Line
              key={`fl-${idx}`}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={line.subtle ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.62)'}
              strokeWidth={line.subtle ? 0.75 : 1}
              strokeLinecap="round"
            />
          ))}
          {geometry.circles.map((circle, idx) => (
            <Circle
              key={`fc-${idx}`}
              cx={circle.cx}
              cy={circle.cy}
              r={circle.r}
              fill="none"
              stroke="rgba(255, 255, 255, 0.62)"
              strokeWidth={1}
            />
          ))}
          {geometry.paths.map((path, idx) => (
            <Path
              key={`fp-${idx}`}
              d={path.d}
              fill="none"
              stroke="rgba(255, 255, 255, 0.62)"
              strokeWidth={1}
              strokeLinecap="round"
            />
          ))}

          {/* Layer 3: theme accent power-point markers */}
          {geometry.points.map((point, idx) => (
            <Circle
              key={`ph-${idx}`}
              cx={point.cx}
              cy={point.cy}
              r={4.2}
              fill="rgba(0, 0, 0, 0.45)"
            />
          ))}
          {geometry.points.map((point, idx) => (
            <Circle
              key={`pd-${idx}`}
              cx={point.cx}
              cy={point.cy}
              r={2.6}
              fill={tokens.accent}
            />
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

interface CompositionGuideThumbnailProps {
  guide: CompositionGuideId;
  variant?: number;
  size?: number;
  active?: boolean;
  overPhoto?: boolean;
}

/**
 * Miniature SVG preview matching the exact full-viewfinder guide geometry.
 * Supports crisp two-layer rendering when laid over real demo photographs.
 */
export function CompositionGuideThumbnail({
  guide,
  variant = 0,
  size = 48,
  active = false,
  overPhoto = false
}: CompositionGuideThumbnailProps) {
  const { tokens } = useV3Theme();

  const geometry = useMemo(
    () =>
      buildCompositionGeometry(guide, size, size, variant, {
        isThumbnail: true
      }),
    [guide, size, variant]
  );

  const strokeColor = overPhoto
    ? active
      ? tokens.accent
      : 'rgba(255, 255, 255, 0.88)'
    : active
      ? tokens.accent
      : guide === 'off'
        ? 'rgba(255, 255, 255, 0.42)'
        : 'rgba(255, 255, 255, 0.84)';
  const strokeWidth = overPhoto ? (active ? 1.5 : 1.15) : active ? 1.5 : 1.25;
  const dotColor = overPhoto || active ? tokens.accent : 'rgba(255, 255, 255, 0.92)';

  return (
    <Svg width={size} height={size}>
      {overPhoto ? (
        <>
          {geometry.lines.map((line, idx) => (
            <Line
              key={`tbl-${idx}`}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={line.subtle ? 'rgba(0, 0, 0, 0.28)' : 'rgba(0, 0, 0, 0.48)'}
              strokeWidth={line.subtle ? 1.5 : 2.2}
              strokeLinecap="round"
            />
          ))}
          {geometry.circles.map((circle, idx) => (
            <Circle
              key={`tbc-${idx}`}
              cx={circle.cx}
              cy={circle.cy}
              r={circle.r}
              fill="none"
              stroke="rgba(0, 0, 0, 0.48)"
              strokeWidth={2.2}
            />
          ))}
          {geometry.paths.map((path, idx) => (
            <Path
              key={`tbp-${idx}`}
              d={path.d}
              fill="none"
              stroke="rgba(0, 0, 0, 0.48)"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          ))}
        </>
      ) : null}

      {geometry.lines.map((line, idx) => (
        <Line
          key={`tl-${idx}`}
          x1={line.x1}
          y1={line.y1}
          x2={line.x2}
          y2={line.y2}
          stroke={
            overPhoto && line.subtle
              ? active
                ? 'rgba(255, 255, 255, 0.45)'
                : 'rgba(255, 255, 255, 0.42)'
              : strokeColor
          }
          strokeWidth={overPhoto && line.subtle ? 0.8 : strokeWidth}
          strokeLinecap="round"
        />
      ))}
      {geometry.circles.map((circle, idx) => (
        <Circle
          key={`tc-${idx}`}
          cx={circle.cx}
          cy={circle.cy}
          r={circle.r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
        />
      ))}
      {geometry.paths.map((path, idx) => (
        <Path
          key={`tp-${idx}`}
          d={path.d}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      ))}
      {guide !== 'off' && overPhoto
        ? geometry.points.map((point, idx) => (
            <Circle
              key={`tph-${idx}`}
              cx={point.cx}
              cy={point.cy}
              r={3.6}
              fill="rgba(0, 0, 0, 0.5)"
            />
          ))
        : null}
      {guide !== 'off'
        ? geometry.points.map((point, idx) => (
            <Circle
              key={`tpd-${idx}`}
              cx={point.cx}
              cy={point.cy}
              r={overPhoto ? 2.4 : 2.1}
              fill={dotColor}
            />
          ))
        : null}
    </Svg>
  );
}
