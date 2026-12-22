import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  StyleSheet
} from 'react-native';

const REVEAL_MS = 750;
const EDGE = 2;

/** `null` until the OS setting is known, so nothing autoplays before we may animate. */
export function useReduceMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(enabled => {
        if (active) setReduceMotion(enabled);
      });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}

type RevealMode = 'scan' | 'wipe' | 'fade';

interface PhotoRevealProps {
  images: ImageSourcePropType[];
  index: number;
  /** scan: top to bottom, wipe: left to right, both behind a lit edge. */
  mode: RevealMode;
  width: number;
  height: number;
  edgeColor: string;
}

/** Keeps the old photo underneath while the newly selected one is revealed on top. */
export function PhotoReveal({ images, index, mode, width, height, edgeColor }: PhotoRevealProps) {
  const [layers, setLayers] = useState([{ key: 0, index }]);

  useEffect(() => {
    setLayers(prev => {
      const top = prev[prev.length - 1];
      return top.index === index ? prev : [...prev, { key: top.key + 1, index }];
    });
  }, [index]);

  return (
    <>
      {layers.map(layer => (
        <RevealLayer
          key={layer.key}
          source={images[layer.index]}
          instant={layer.key === 0}
          mode={mode}
          width={width}
          height={height}
          edgeColor={edgeColor}
          onRevealed={() => setLayers(prev => prev.filter(item => item.key >= layer.key))}
        />
      ))}
    </>
  );
}

interface RevealLayerProps extends Omit<PhotoRevealProps, 'images' | 'index'> {
  source: ImageSourcePropType;
  instant: boolean;
  onRevealed: () => void;
}

function RevealLayer({
  source,
  instant,
  mode,
  width,
  height,
  edgeColor,
  onRevealed
}: RevealLayerProps) {
  const progress = useRef(new Animated.Value(instant ? 1 : 0)).current;
  const onRevealedRef = useRef(onRevealed);
  onRevealedRef.current = onRevealed;

  useEffect(() => {
    if (instant) return;
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: REVEAL_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true
    });
    anim.start(({ finished }) => {
      if (finished) onRevealedRef.current();
    });
    return () => anim.stop();
  }, [instant, progress]);

  const image = (
    <Image fadeDuration={0} resizeMode="cover" source={source} style={styles.fullImage} />
  );

  if (mode === 'fade') {
    return (
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>{image}</Animated.View>
    );
  }

  // The clip slides in while its photo slides back, so the photo looks still and only the edge moves.
  const size = mode === 'scan' ? height : width;
  const slide = (from: number) => {
    const offset = progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
    return { transform: [mode === 'scan' ? { translateY: offset } : { translateX: offset }] };
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.clip, slide(-size)]}>
      <Animated.View style={[StyleSheet.absoluteFill, slide(size)]}>{image}</Animated.View>
      <Animated.View
        style={[
          mode === 'scan' ? styles.edgeBottom : styles.edgeRight,
          {
            backgroundColor: edgeColor,
            opacity: progress.interpolate({ inputRange: [0, 0.9, 1], outputRange: [1, 1, 0] })
          }
        ]}
      />
    </Animated.View>
  );
}

interface PoseOutlineLockProps {
  source: ImageSourcePropType;
  /** The page is on screen. The outline waits for this before it moves. */
  active: boolean;
  visible: boolean;
  reduceMotion: boolean;
  accentColor: string;
  onLock: () => void;
}

/** Outline drifts in oversized, snaps onto the subject, then flashes the accent color once. */
export function PoseOutlineLock({
  source,
  active,
  visible,
  reduceMotion,
  accentColor,
  onLock
}: PoseOutlineLockProps) {
  const lock = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;

  useEffect(() => {
    if (!active) return;
    if (!visible || reduceMotion) {
      const fade = Animated.parallel([
        Animated.timing(lock, { toValue: visible ? 1 : 0, duration: 200, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0, duration: 200, useNativeDriver: true })
      ]);
      fade.start();
      return () => fade.stop();
    }

    let flashAnim: Animated.CompositeAnimation | null = null;
    const approach = Animated.sequence([
      Animated.delay(350),
      Animated.timing(lock, {
        toValue: 1,
        duration: 1000,
        // Slow start so the mismatch reads, slight overshoot so it snaps.
        easing: Easing.bezier(0.65, 0, 0.25, 1.2),
        useNativeDriver: true
      })
    ]);
    approach.start(({ finished }) => {
      if (!finished) return;
      onLockRef.current();
      flashAnim = Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: 100, useNativeDriver: true }),
        Animated.delay(180),
        Animated.timing(flash, { toValue: 0, duration: 500, useNativeDriver: true })
      ]);
      flashAnim.start();
    });
    return () => {
      approach.stop();
      flashAnim?.stop();
    };
  }, [active, flash, lock, reduceMotion, visible]);

  const drift = (from: number, to: number) =>
    reduceMotion ? to : lock.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: lock.interpolate({
            inputRange: [0, 0.35, 1],
            outputRange: [0, 1, 1],
            extrapolate: 'clamp'
          }),
          transform: [
            { translateX: drift(34, 0) },
            { translateY: drift(-26, 0) },
            { scale: drift(1.16, 1) }
          ]
        }
      ]}
    >
      <Image fadeDuration={0} resizeMode="cover" source={source} style={styles.fullImage} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: flash }]}>
        <Image
          fadeDuration={0}
          resizeMode="cover"
          source={source}
          style={[styles.fullImage, { tintColor: accentColor }]}
        />
      </Animated.View>
    </Animated.View>
  );
}

interface SlidingNeedleProps {
  /** Needle center, in the dial page's coordinates. */
  x: number;
  color: string;
  reduceMotion: boolean;
}

export function SlidingNeedle({ x, color, reduceMotion }: SlidingNeedleProps) {
  const translateX = useRef(new Animated.Value(x)).current;

  useEffect(() => {
    const anim = reduceMotion
      ? Animated.timing(translateX, { toValue: x, duration: 1, useNativeDriver: true })
      : Animated.spring(translateX, {
          toValue: x,
          tension: 90,
          friction: 12,
          useNativeDriver: true
        });
    anim.start();
    return () => anim.stop();
  }, [reduceMotion, translateX, x]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.needle, { backgroundColor: color, transform: [{ translateX }] }]}
    />
  );
}

/** Give it a `key` that changes with the text: each mount fades the new copy up. */
export function CopyRise({ children, reduceMotion }: { children: ReactNode; reduceMotion: boolean }) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    });
    anim.start();
    return () => anim.stop();
  }, [progress]);

  const translateY = reduceMotion
    ? 0
    : progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <Animated.View style={{ opacity: progress, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

/** Three rings leaving the shutter once the page's story is over: "your turn". */
export function ShutterPing({ color }: { color: string }) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1300,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true
      }),
      { iterations: 3 }
    );
    anim.start();
    return () => anim.stop();
  }, [progress]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ping,
        {
          borderColor: color,
          opacity: progress.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.6, 0] }),
          transform: [
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }
          ]
        }
      ]}
    />
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden'
  },
  fullImage: {
    height: '100%',
    width: '100%'
  },
  edgeBottom: {
    bottom: 0,
    height: EDGE,
    left: 0,
    position: 'absolute',
    right: 0
  },
  edgeRight: {
    bottom: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    width: EDGE
  },
  needle: {
    height: 11,
    left: -1.5,
    position: 'absolute',
    top: 0,
    width: 3
  },
  ping: {
    borderRadius: 33,
    borderWidth: 2,
    height: 66,
    left: -2,
    position: 'absolute',
    top: -2,
    width: 66
  }
});
