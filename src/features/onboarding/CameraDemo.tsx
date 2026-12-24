import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, AppState, Easing, Image, Pressable, StyleSheet, Text, View
} from 'react-native';
import { Asset } from 'expo-asset';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Check, Eye, EyeSlash, FlipHorizontal } from 'phosphor-react-native';

import { DemoGradient, DemoShutter } from './DemoCameraControls';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { triggerControlHaptic, triggerShutterHaptic } from '../camera/cameraHaptics';

const lime = '#C6FF3D';
const lantern = require('../../../assets/onboarding/lantern.mp4');
// 9:16 extensions of catalog poses. Guide coordinates are measured in photo widths.
// The Paris photo has extra sky above the original square, so crop it from the top.
const poses = [
  { id: 'travel_bali__bali_01', label: 'Bali', crop: 0, guideTop: -0.01, guideHeight: 1.065, image: require('../../../assets/onboarding/guide-bali.webp'),
    outline: require('../../../assets/onboarding/guide-bali-line.webp') },
  { id: 'travel_paris__paris_06', label: 'Paris', crop: 0.177, guideTop: 0.177, guideHeight: 1.024, image: require('../../../assets/onboarding/guide-paris.webp'),
    outline: require('../../../assets/onboarding/guide-paris-line.webp') },
  { id: 'travel_new_york__new_york_02', label: 'New York', crop: 0, guideTop: -0.004, guideHeight: 1.024, image: require('../../../assets/onboarding/guide-nyc.webp'),
    outline: require('../../../assets/onboarding/guide-nyc-line.webp') }
];
// All four previews use frame 95 of the same shot rendered with the app's base LUTs.
const films = [
  { id: 'original', label: 'Original', image: require('../../../assets/onboarding/lantern-original.jpg') },
  { id: 'silver_400_bw', label: 'Silver', image: require('../../../assets/onboarding/lantern-silver_mono.jpg') },
  { id: 'odyssey_bluehour', label: 'Blue Hour', image: require('../../../assets/onboarding/lantern-odyssey_bluehour.jpg') },
  { id: 'honey_gold_200', label: 'Honey', image: require('../../../assets/onboarding/lantern-golden_200.jpg') }
];

type Props = {
  posing: boolean;
  reduceMotion: boolean;
  width: number;
  height: number;
  top: number;
};

function FilmClip({ onLook, onEnd, paused }: { onLook: (index: number) => void; onEnd: () => void; paused: boolean }) {
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(lantern, video => {
    video.muted = true;
    video.audioMixingMode = 'mixWithOthers';
    video.timeUpdateEventInterval = 0.15;
  });
  useEffect(() => {
    if (paused) { player.pause(); return; }
    // Cues are frames 24 and 54 in the 24 fps clip. Never advance on a stalled player.
    const clock = player.addListener('timeUpdate', ({ currentTime }) => {
      onLook(currentTime >= 2.25 ? 2 : currentTime >= 1 ? 1 : 0);
    });
    const end = player.addListener('playToEnd', onEnd);
    const status = player.addListener('statusChange', e => {
      if (e.status === 'error') onEnd();
    });
    if (player.status === 'error') onEnd();
    else player.play();
    return () => {
      clock.remove();
      end.remove();
      status.remove();
    };
  }, [player, onLook, onEnd, paused]);
  return (
    <>
      <VideoView player={player} nativeControls={false} surfaceType="textureView" contentFit="cover"
        style={StyleSheet.absoluteFill} onFirstFrameRender={() => setReady(true)} />
      {!ready && <Image source={require('../../../assets/onboarding/lantern-poster.jpg')} style={s.fill} fadeDuration={0} />}
    </>
  );
}

function Level({ label, value, min, onChange }: {
  label: string; value: number; min: number; onChange: (n: number) => void;
}) {
  const length = useRef(0);
  const percent = Math.round(value * 100);
  const ratio = (value - min) / (1 - min);
  const change = (v: number) => onChange(Math.max(min, Math.min(1, v)));
  function scrub(x: number) {
    if (length.current > 0) change(min + (1 - min) * x / length.current);
  }
  return (
    <View style={s.level} accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityValue={{ min: min * 100, max: 100, now: percent, text: percent + '%' }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => change(value + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))}>
      <Text maxFontSizeMultiplier={1.15} style={s.label}>{label}</Text>
      <View style={s.track} onLayout={e => { length.current = e.nativeEvent.layout.width; }}
        onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={e => scrub(e.nativeEvent.locationX)}
        onResponderMove={e => scrub(e.nativeEvent.locationX)}>
        <View pointerEvents="none" style={s.rail}>
          <View style={[s.progress, { width: `${ratio * 100}%` }]} />
          <View style={[s.thumb, { left: `${ratio * 100}%` }]} />
        </View>
      </View>
      <Text maxFontSizeMultiplier={1.15} style={[s.label, s.value]}>{percent}%</Text>
    </View>
  );
}

export function CameraDemo(props: Props) {
  const [replay, setReplay] = useState(0);
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const app = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => app.remove();
  }, []);
  return <DemoScene {...props} key={replay} active={active} restart={() => setReplay(n => n + 1)} />;
}

function DemoScene({ posing, reduceMotion, active, width, height, top, restart }:
  Props & { active: boolean; restart: () => void }) {
  const { t } = useI18n();
  const { prefHaptic } = useV3Theme();
  const items = posing ? poses : films;
  const [index, select] = useState(0);
  const [manual, setManual] = useState(false);
  const [held, setHeld] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [guideReady, setGuideReady] = useState(false);
  const [hidden, hide] = useState(false);
  const [mirrored, mirror] = useState(false);
  const [opacity, setOpacity] = useState(0.8);
  const [strengths, setStrengths] = useState<Record<number, number>>({});
  const [autoStrengthActive, setAutoStrengthActive] = useState(false);
  const strengthAnim = useRef(new Animated.Value(1)).current;
  const pan = useRef(new Animated.Value(0)).current;
  const auto = !reduceMotion && !manual && !captured;
  const picking = posing && auto && !guideReady;
  const showClip = !posing && !reduceMotion && !manual && !held;
  const filmIndex = reduceMotion && !manual ? 2 : index;
  const selected = posing ? index : filmIndex;
  const frameHeight = height - 112;
  const span = Math.max(0, (frameHeight - width) / 2);
  const holdFrame = useCallback(() => { select(2); setHeld(true); }, []);

  useEffect(() => {
    const modules = posing
      ? poses.flatMap(p => [p.image, p.outline])
      : films.map(f => f.image);
    void Asset.loadAsync(modules).catch(() => undefined);
  }, [posing]);

  // Reframe the square R2 photo behind a fixed guide. This is not a pose detector.
  useEffect(() => {
    if (reduceMotion) pan.setValue(0);
    if (!auto || !active || showClip) return;
    if (posing) {
      pan.setValue(1);
      const reveal = setTimeout(() => setGuideReady(true), 750);
      const move = Animated.timing(pan, {
        delay: 1300, toValue: 0, duration: 1900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true
      });
      move.start();
      const timer = setTimeout(() => setCaptured(true), 4300);
      return () => { move.stop(); clearTimeout(reveal); clearTimeout(timer); };
    }
    // Adjust the held frame with native opacity animation, then commit final value once.
    strengthAnim.setValue(1);
    setAutoStrengthActive(true);
    const fade = Animated.timing(strengthAnim, {
      toValue: 0.68,
      duration: 1150,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true
    });
    fade.start(({ finished }) => {
      if (finished) {
        setStrengths(prev => ({ ...prev, 2: 0.68 }));
        setAutoStrengthActive(false);
      }
    });
    const shutter = setTimeout(() => setCaptured(true), 1900);
    return () => {
      fade.stop();
      setAutoStrengthActive(false);
      clearTimeout(shutter);
    };
  }, [active, auto, pan, showClip, posing, reduceMotion, strengthAnim]);

  function takeControl() {
    setAutoStrengthActive(false);
    if (!manual) {
      if (posing) pan.setValue(0);
      else select(filmIndex);
      setManual(true);
    }
    setCaptured(false);
  }

  function choose(i: number) {
    takeControl();
    triggerControlHaptic(prefHaptic);
    select(i);
    hide(false);
    mirror(false);
    void TrackingManager.onboarding.interact(posing ? 2 : 3, posing ? 'pose_switch' : 'film_preview', items[i].id);
  }

  const compactBadge = posing && (index !== 0 || frameHeight < (top + 48) * 4);
  const status = captured
    ? t('onboarding.demo.yourPhoto')
    : picking
      ? t('onboarding.demo.pickPose')
      : posing
        ? hidden
          ? t('onboarding.demo.guideHidden')
          : t('onboarding.demo.lineUpPose')
        : showClip
          ? items[selected].label
          : selected === 0
            ? t('onboarding.demo.pickFilm')
            : t('onboarding.demo.adjustStrength');
  const strength = strengths[filmIndex] ?? 1;
  const frameSize = Math.max(width, frameHeight);
  const translateX = pan.interpolate({ inputRange: [0, 1], outputRange: [0, -Math.min(span + frameSize * 0.05, width * 0.14)] });
  const scale = pan.interpolate({ inputRange: [0, 1], outputRange: [1, 1.11] });
  const pose = poses[index];
  const photoTop = (frameHeight - frameSize) / 2 - (pose?.crop ?? 0) * frameSize;
  const photo = { width: frameSize, height: frameSize * 16 / 9, left: (width - frameSize) / 2, top: photoTop };
  return (
    <>
      <View pointerEvents="none" style={s.frame}>
        {posing ? (
          <>
            <Animated.Image source={pose.image} fadeDuration={0}
              style={[s.square, photo, { transform: [{ translateX }, { scale }] }]} />
            {!picking && !hidden && !captured && <Image source={pose.outline} resizeMode="stretch" fadeDuration={0}
              style={[s.square, photo, { top: photoTop + pose.guideTop * frameSize, height: frameSize * pose.guideHeight,
                opacity, transform: [{ scaleX: mirrored ? -1 : 1 }] }]} />}
          </>
        ) : showClip ? (
          <FilmClip paused={captured || !active} onLook={select} onEnd={holdFrame} />
        ) : (
          <>
            <Image source={films[0].image} fadeDuration={0} style={s.fill} />
            {filmIndex !== 0 && (
              <Animated.Image
                source={films[filmIndex].image}
                fadeDuration={0}
                style={[
                  s.fill,
                  { opacity: autoStrengthActive && filmIndex === 2 ? strengthAnim : strength }
                ]}
              />
            )}
          </>
        )}
        {posing && <LinearGradient colors={['#090A0900', '#090A09']} style={[s.fade, { top: photoTop + photo.height - 104 }]} />}
        <DemoGradient />
      </View>
      <View style={[s.badge, compactBadge ? { left: 20, top: top + 50 } : { top: top + 7, maxWidth: width - 156 }]}>
        <Text style={s.demo} maxFontSizeMultiplier={1.15}>DEMO</Text>
        {captured && <Check color={lime} weight="bold" size={15} />}
        {!compactBadge && <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit>{status}</Text>}
      </View>
      <View style={[s.deck, { height }]} pointerEvents="box-none">
        {!picking && !captured && (
          <View style={s.controls}>
            {posing ? (
              <>
                {!hidden && <Level label={t('onboarding.demo.outline')} min={0.15} value={opacity}
                  onChange={v => { takeControl(); setOpacity(v); }} />}
                {!hidden && <Pressable accessibilityRole="switch" accessibilityLabel="Mirror guide"
                  accessibilityState={{ checked: mirrored }} style={s.icon}
                  onPress={() => { takeControl(); mirror(!mirrored); }}>
                  <FlipHorizontal color={mirrored ? lime : 'white'} size={20} weight="bold" />
                </Pressable>}
                <Pressable accessibilityRole="switch" accessibilityLabel="Show outline"
                  accessibilityState={{ checked: !hidden }} style={s.icon}
                  onPress={() => {
                    takeControl();
                    hide(!hidden);
                    void TrackingManager.onboarding.interact(2, 'outline_toggle', hidden ? 'on' : 'off');
                  }}>
                  {hidden ? <EyeSlash color={lime} size={20} /> : <Eye color="white" size={20} />}
                </Pressable>
              </>
            ) : filmIndex !== 0 && (
              <Level label={t('onboarding.demo.strength')} min={0} value={strength} onChange={v => {
                takeControl();
                setStrengths(prev => ({ ...prev, [filmIndex]: v }));
              }} />
            )}
          </View>
        )}
        <View style={s.strip}>
          {items.map((item, i) => (
            <Pressable key={item.id} style={s.option} accessibilityRole="button" accessibilityLabel={item.label}
              accessibilityState={{ selected: i === selected }} onPress={() => choose(i)}>
              <View style={[s.tile, i === selected && s.chosen]}>
                <View style={s.preview}>
                  <Image style={[s.fill, posing && { height: 71, top: -poses[i].crop * 40 }]} source={item.image} fadeDuration={0} />
                </View>
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit
                style={[s.name, i === selected && { color: lime }]}>{item.label}</Text>
            </Pressable>
          ))}
          <View style={{ marginLeft: 12 }}>
            <DemoShutter replay={captured}
              label={
                captured
                  ? reduceMotion
                    ? t('onboarding.demo.tryAgain')
                    : t('onboarding.demo.replay')
                  : t('onboarding.demo.simShutter')
              }
              onPress={() => {
                if (captured) { restart(); return; }
                triggerShutterHaptic(prefHaptic);
                setCaptured(true);
              }} />
          </View>
        </View>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  frame: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  square: { position: 'absolute' },
  fade: { position: 'absolute', width: '100%', height: 105 },
  badge: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    gap: 7, backgroundColor: '#080A09CE', borderRadius: 17, minHeight: 34, paddingHorizontal: 13 },
  demo: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: lime },
  label: { fontSize: 13, color: 'white', fontWeight: '600', flexShrink: 1 },
  deck: { position: 'absolute', left: '4%', right: '4%', top: 0, justifyContent: 'flex-end', gap: 8 },
  controls: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'flex-end' },
  level: { flex: 1, borderRadius: 24, paddingHorizontal: 14, flexDirection: 'row',
    gap: 13, alignItems: 'center', backgroundColor: '#06080CD9' },
  track: { flex: 1, height: 46, justifyContent: 'center' },
  rail: { height: 3, backgroundColor: '#FFFFFF66', borderRadius: 2, justifyContent: 'center' },
  progress: { backgroundColor: lime, height: 3, borderRadius: 2 },
  thumb: { position: 'absolute', width: 18, height: 18, marginLeft: -9, backgroundColor: 'white', borderRadius: 9 },
  value: { minWidth: 39, textAlign: 'right', fontVariant: ['tabular-nums'] },
  icon: { height: 46, width: 46, borderRadius: 23, backgroundColor: '#06080CD9',
    alignItems: 'center', justifyContent: 'center' },
  strip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  option: { flex: 1, alignItems: 'center', gap: 4, minHeight: 68 },
  tile: { width: 48, height: 48, padding: 2, borderWidth: 2, borderRadius: 14, borderColor: 'transparent' },
  chosen: { borderColor: lime },
  preview: { width: '100%', height: '100%', borderRadius: 10, overflow: 'hidden' },
  name: { color: 'white', fontWeight: '600', fontSize: 12, textShadowColor: '#000B', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } }
});
