import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent
} from 'react-native';
import { CheckCircle, MagicWand } from 'phosphor-react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { triggerControlHaptic, triggerPowerPointLockHaptic } from './cameraHaptics';
import { buildCompositionGeometry, type CompositionPoint } from './compositionGuides';
import {
  getLockTargets,
  IDLE_LOCK,
  pickAnchor,
  smoothPoint,
  stepLock,
  SUBJECT_LOST_MS,
  suggestGuide,
  type CameraSubject,
  type GuideSuggestion,
  type LockState
} from './powerPointLock';

export interface SmartCompositionHandle {
  /** Called ~10x per second; re-renders only this overlay, and only when its state changes. */
  handleSubjects: (subjects: readonly CameraSubject[]) => void;
}

interface Props {
  /** Distance from the bottom of the viewfinder, clear of the control deck. */
  bottom: number;
  /** Off in Pose Guide, where the silhouette already decides the placement. */
  allowSuggestion?: boolean;
}

const RING_SIZE = 26;

export const SmartCompositionOverlay = forwardRef<SmartCompositionHandle, Props>(
  function SmartCompositionOverlay({ bottom, allowSuggestion = true }, ref) {
    const { t } = useI18n();
    const {
      tokens,
      prefHaptic,
      compositionGuide,
      compositionGuideVariant,
      setCompositionGuide,
      cycleCompositionGuideVariant
    } = useV3Theme();
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [hasSubject, setHasSubject] = useState(false);
    const [lock, setLock] = useState<LockState>(IDLE_LOCK);
    const [suggestion, setSuggestion] = useState<GuideSuggestion | null>(null);

    const lockRef = useRef<LockState>(IDLE_LOCK);
    const anchorRef = useRef<{ point: CompositionPoint; at: number } | null>(null);
    // Follows the subject along vertical guides, where the lock state alone never re-renders.
    const anchorY = useRef(new Animated.Value(0)).current;
    const lostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const targets = useMemo(
      () =>
        size.width > 0
          ? getLockTargets(
              compositionGuide,
              buildCompositionGeometry(
                compositionGuide,
                size.width,
                size.height,
                compositionGuideVariant
              )
            )
          : [],
      [compositionGuide, compositionGuideVariant, size]
    );

    const publishLock = (next: LockState) => {
      const prev = lockRef.current;
      lockRef.current = next;
      if (next.status === prev.status && next.targetIndex === prev.targetIndex) return;
      setLock(next);
      if (next.status === 'locked' && prev.status !== 'locked') {
        triggerPowerPointLockHaptic(prefHaptic);
        AccessibilityInfo.announceForAccessibility(t('camera.smartLocked'));
      }
    };

    useImperativeHandle(ref, () => ({
      handleSubjects(subjects) {
        const anchor = pickAnchor(subjects);
        if (!anchor || size.width === 0) return;

        const now = Date.now();
        const point = smoothPoint(
          anchorRef.current?.point ?? null,
          { cx: anchor.x * size.width, cy: anchor.y * size.height },
          now - (anchorRef.current?.at ?? 0)
        );
        anchorRef.current = { point, at: now };
        anchorY.setValue(point.cy);
        setHasSubject(true);
        publishLock(
          stepLock(lockRef.current, point, targets, Math.min(size.width, size.height), now)
        );
        // Hold the first suggestion while the subject stays, so the chip never flips under a tap.
        if (allowSuggestion && targets.length === 0) {
          setSuggestion(prev => prev ?? suggestGuide(anchor));
        }

        if (lostTimerRef.current) clearTimeout(lostTimerRef.current);
        lostTimerRef.current = setTimeout(() => {
          anchorRef.current = null;
          publishLock(IDLE_LOCK);
          setHasSubject(false);
          setSuggestion(null);
        }, SUBJECT_LOST_MS);
      }
    }));

    useEffect(() => {
      lockRef.current = IDLE_LOCK;
      setLock(IDLE_LOCK);
      setSuggestion(null);
    }, [targets, allowSuggestion]);

    useEffect(
      () => () => {
        if (lostTimerRef.current) clearTimeout(lostTimerRef.current);
      },
      []
    );

    const handleLayout = (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      setSize(prev => (prev.width === width && prev.height === height ? prev : { width, height }));
    };

    const handleAcceptSuggestion = async () => {
      if (!suggestion) return;
      triggerControlHaptic(prefHaptic);
      void TrackingManager.studio.cameraAction('smart_guide_accepted', suggestion.guide);
      await setCompositionGuide(suggestion.guide);
      // Switching guide resets the variant to 0; the only other one suggested is the flip.
      if (suggestion.variant === 1) {
        await cycleCompositionGuideVariant();
      }
    };

    const isLocked = lock.status === 'locked';
    const target = lock.status === 'idle' ? undefined : targets[lock.targetIndex];
    const canGuide = targets.length > 0;
    const label = isLocked
      ? t('camera.smartLocked')
      : !hasSubject
        ? t('camera.smartSearching')
        : canGuide
          ? t('camera.smartGuide')
          : suggestion
            ? t('camera.smartTry', {
                guide: t(
                  suggestion.guide === 'thirds'
                    ? 'camera.smartGuideThirds'
                    : 'camera.smartGuideNegativeSpace'
                )
              })
            : null;

    return (
      <View pointerEvents="box-none" onLayout={handleLayout} style={styles.root}>
        {target ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                borderColor: tokens.accent,
                borderWidth: isLocked ? 3 : 1.5,
                left: target.x - RING_SIZE / 2,
                opacity: isLocked ? 1 : 0.6,
                top: -RING_SIZE / 2,
                transform: [{ translateY: target.y ?? anchorY }]
              }
            ]}
          />
        ) : null}

        {label ? (
          <View pointerEvents="box-none" style={[styles.pillRow, { bottom }]}>
            <Pressable
              accessibilityRole={suggestion ? 'button' : 'text'}
              disabled={!suggestion}
              hitSlop={8}
              onPress={() => {
                void handleAcceptSuggestion();
              }}
              style={({ pressed }) => [
                styles.pill,
                (isLocked || Boolean(suggestion)) && { borderColor: tokens.accent },
                pressed && styles.pressed
              ]}
            >
              {isLocked ? (
                <CheckCircle size={14} color={tokens.accent} weight="fill" />
              ) : (
                <MagicWand size={14} color={tokens.accent} weight="bold" />
              )}
              <Text numberOfLines={1} style={styles.pillText}>
                {label}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 14
  },
  ring: {
    borderRadius: RING_SIZE / 2,
    height: RING_SIZE,
    position: 'absolute',
    width: RING_SIZE
  },
  pillRow: {
    alignItems: 'center',
    left: 16,
    position: 'absolute',
    right: 16
  },
  pill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.64)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  pillText: {
    color: '#FFFFFF',
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.74
  }
});
