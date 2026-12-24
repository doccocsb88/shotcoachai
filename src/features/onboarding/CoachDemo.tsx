import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Check, CornersIn, CornersOut } from 'phosphor-react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { triggerShutterHaptic } from '../camera/cameraHaptics';
import { DemoGradient, DemoShutter } from './DemoCameraControls';
import {
  getLocalizedOnboardingCoachMedia,
  type OnboardingCoachMedia
} from './onboardingLocalizedContent';

const lime = '#C6FF3D';

type CoachPhase = 'test' | 'generate' | 'angle' | 'pose' | 'ghost' | 'reshoot';

// The 24 fps clip freezes at frame 30. Camera movement begins after the reference appears.
const testTime = 30 / 24;
function phaseAt(time: number): CoachPhase {
  if (time >= 6.2) return 'reshoot';
  if (time >= 5.15) return 'ghost';
  if (time >= 3.75) return 'pose';
  if (time >= 52 / 24) return 'angle';
  if (time >= testTime) return 'generate';
  return 'test';
}

type Props = { top: number; height: number; reduceMotion: boolean };

export function CoachDemo(props: Props) {
  const { locale } = useI18n();
  const [take, setTake] = useState(0);
  const media = getLocalizedOnboardingCoachMedia(locale);
  const restart = () => setTake(n => n + 1);
  if (media.clip !== null) {
    return (
      <VideoCoachTake
        key={`${locale}-${take}`}
        {...props}
        media={media}
        clip={media.clip}
        restart={restart}
      />
    );
  }
  return (
    <AnimatedCoachTake
      key={`${locale}-${take}`}
      {...props}
      media={media}
      restart={restart}
    />
  );
}

function CoachDeck({
  top,
  height,
  media,
  still,
  captured,
  before,
  setBefore,
  phase,
  hasReference,
  ghost,
  setGhostChoice,
  shoot
}: {
  top: number;
  height: number;
  media: OnboardingCoachMedia;
  still: boolean;
  captured: boolean;
  before: boolean;
  setBefore: (next: boolean) => void;
  phase: CoachPhase;
  hasReference: boolean;
  ghost: boolean;
  setGhostChoice: (choice: boolean | null) => void;
  shoot: () => void;
}) {
  const { t } = useI18n();
  const localizedGuidance: Record<CoachPhase, string> = {
    test: t('onboarding.demo.testShot'),
    generate: t('onboarding.demo.analyzing'),
    angle: t('onboarding.demo.levelCamera'),
    pose: t('onboarding.demo.turnShoulders'),
    ghost: t('onboarding.demo.matchRef'),
    reshoot: t('onboarding.demo.shootAgain')
  };
  const label = captured
    ? before
      ? t('onboarding.demo.testShotLabel')
      : t('onboarding.demo.yourPhoto')
    : still && phase === 'angle'
      ? t('onboarding.demo.matchRef')
      : localizedGuidance[phase];

  return (
    <>
      {hasReference && !ghost && phase !== 'reshoot' && (
        <Pressable accessibilityRole="button" accessibilityLabel="Preview Ghost overlay"
          style={[s.card, { top }]} onPress={() => setGhostChoice(true)}>
          <Image source={media.reference} style={s.sample} fadeDuration={0} />
          <Text maxFontSizeMultiplier={1.2} style={s.badge}>{t('camera.coachRefBadge')}</Text>
          <View style={s.pill}>
            <CornersOut color="white" weight="bold" size={14} />
            <Text style={s.ghostText}>{t('camera.ghostBadge')}</Text>
          </View>
        </Pressable>
      )}
      {ghost && (
        <Pressable accessibilityRole="button" accessibilityLabel="Collapse Ghost overlay"
          style={[s.collapse, { top }]} onPress={() => setGhostChoice(false)}>
          <CornersIn size={20} color="white" weight="bold" />
        </Pressable>
      )}
      <View style={[s.deck, { top: height - 66 }]} pointerEvents="box-none">
        <View style={s.caption}>
          <Text style={s.demo} maxFontSizeMultiplier={1.15}>DEMO</Text>
          <View style={s.separator} />
          {phase === 'generate' && <ActivityIndicator size="small" color={lime} />}
          {captured && !before && <Check size={16} weight="bold" color={lime} />}
          <Text style={s.guide} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
        </View>
        {captured && (
          <Pressable accessibilityRole="button" accessibilityLabel={before ? 'Show retake' : 'Show test shot'}
            onPress={() => setBefore(!before)} style={s.compare}>
            <View style={s.thumb}>
              <Image style={s.thumbPhoto} source={before ? media.result : media.testShot} fadeDuration={0} />
            </View>
            <Text style={s.small} numberOfLines={1} adjustsFontSizeToFit>
              {before ? t('onboarding.demo.after') : t('onboarding.demo.before')}
            </Text>
          </Pressable>
        )}
        {phase !== 'generate' && (
          <DemoShutter
            replay={captured}
            onPress={shoot}
            label={
              captured
                ? t('onboarding.demo.replay')
                : phase === 'test'
                  ? t('onboarding.demo.simTest')
                  : still && phase === 'angle'
                    ? t('onboarding.demo.matchRef')
                    : t('onboarding.demo.simReshoot')
            }
          />
        )}
      </View>
    </>
  );
}

function VideoCoachTake({
  top,
  height,
  reduceMotion,
  media,
  clip,
  restart
}: Props & { media: OnboardingCoachMedia; clip: number; restart: () => void }) {
  const { prefHaptic } = useV3Theme();
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [before, setBefore] = useState(false);
  const [phase, setPhase] = useState<CoachPhase>('test');
  const [ghostChoice, setGhostChoice] = useState<boolean | null>(null);
  const still = reduceMotion || failed;
  const player = useVideoPlayer(reduceMotion ? null : clip, video => {
    video.muted = true;
    video.audioMixingMode = 'mixWithOthers';
    video.timeUpdateEventInterval = 0.15;
  });

  useEffect(() => {
    if (still) {
      setPhase('test');
      setGhostChoice(null);
      return;
    }
    if (captured) return;
    function sync() {
      if (AppState.currentState === 'active') player.play();
      else player.pause();
    }
    const app = AppState.addEventListener('change', sync);
    const status = player.addListener('statusChange', event => {
      if (event.status === 'error') setFailed(true);
    });
    const time = player.addListener('timeUpdate', ({ currentTime }) => setPhase(phaseAt(currentTime)));
    const end = player.addListener('playToEnd', () => setCaptured(true));
    if (player.status === 'error') setFailed(true);
    else sync();
    return () => {
      app.remove();
      status.remove();
      time.remove();
      end.remove();
    };
  }, [captured, player, still]);

  const hasReference = !captured && phase !== 'test' && phase !== 'generate';
  const ghost = hasReference && (ghostChoice ?? phase === 'ghost');
  const comparing = captured && before;
  const showResult = captured || phase === 'reshoot';

  function shoot() {
    if (captured) { restart(); return; }
    triggerShutterHaptic(prefHaptic);
    if (phase === 'test') {
      if (still) setPhase('angle');
      else player.currentTime = testTime;
    } else if (still && phase === 'angle') {
      setGhostChoice(null);
      setPhase('reshoot');
    } else {
      if (!still) player.pause();
      setCaptured(true);
    }
  }

  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible accessibilityRole="image"
        accessibilityLabel={showResult && !before ? 'Retake under the flowers' : 'AI Coach portrait demo'}>
        {!still && !captured && (
          <VideoView style={StyleSheet.absoluteFill} player={player} surfaceType="textureView"
            contentFit="cover" nativeControls={false} onFirstFrameRender={() => setVisible(true)} />
        )}
        {still || captured ? (
          <Image source={showResult ? media.result : media.testShot} style={s.image} fadeDuration={0} />
        ) : !visible && <Image source={media.poster} style={s.image} fadeDuration={0} />}
        {comparing && <Image source={media.testShot} style={s.image} fadeDuration={0} />}
        {ghost && <Image source={media.reference} fadeDuration={0} style={[s.image, { opacity: 0.4 }]} />}
        <DemoGradient />
      </View>
      <CoachDeck
        top={top}
        height={height}
        media={media}
        still={still}
        captured={captured}
        before={before}
        setBefore={setBefore}
        phase={phase}
        hasReference={hasReference}
        ghost={ghost}
        setGhostChoice={setGhostChoice}
        shoot={shoot}
      />
    </>
  );
}

function AnimatedCoachTake({
  top,
  height,
  reduceMotion,
  media,
  restart
}: Props & { media: OnboardingCoachMedia; restart: () => void }) {
  const { prefHaptic } = useV3Theme();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [captured, setCaptured] = useState(false);
  const [before, setBefore] = useState(false);
  const [phase, setPhase] = useState<CoachPhase>('test');
  const [ghostChoice, setGhostChoice] = useState<boolean | null>(null);
  const [fastForwarded, setFastForwarded] = useState(false);

  const camTilt = useRef(new Animated.Value(reduceMotion ? 0 : -2.2)).current;
  const camScale = useRef(new Animated.Value(reduceMotion ? 1 : 1.06)).current;
  const camShiftX = useRef(new Animated.Value(reduceMotion ? 0 : 10)).current;
  const resultOpacity = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      setPhase('test');
      setGhostChoice(null);
      return;
    }
    if (captured || !appActive) {
      animRef.current?.stop();
      return;
    }

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const schedule = (ms: number, fn: () => void) => {
      timers.push(setTimeout(fn, ms));
    };

    const runFromGenerate = (baseDelay: number) => {
      if (baseDelay > 0) {
        schedule(baseDelay, () => setPhase('generate'));
      } else {
        setPhase('generate');
      }
      schedule(baseDelay + 900, () => {
        setPhase('angle');
        animRef.current?.stop();
        const level = Animated.parallel([
          Animated.timing(camTilt, {
            toValue: 0,
            duration: 1200,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(camScale, {
            toValue: 1.09,
            duration: 1200,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true
          })
        ]);
        animRef.current = level;
        level.start();
      });
      schedule(baseDelay + 2400, () => {
        setPhase('pose');
        animRef.current?.stop();
        const reveal = Animated.parallel([
          Animated.timing(resultOpacity, {
            toValue: 1,
            duration: 950,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(camScale, {
            toValue: 1.02,
            duration: 1100,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(camShiftX, {
            toValue: 0,
            duration: 1100,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          })
        ]);
        animRef.current = reveal;
        reveal.start();
      });
      schedule(baseDelay + 3800, () => {
        setPhase('ghost');
        animRef.current?.stop();
        const settle = Animated.timing(camScale, {
          toValue: 1,
          duration: 850,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        });
        animRef.current = settle;
        settle.start();
      });
      schedule(baseDelay + 4900, () => setPhase('reshoot'));
      schedule(baseDelay + 5850, () => setCaptured(true));
    };

    if (fastForwarded) {
      runFromGenerate(0);
    } else {
      camTilt.setValue(-2.2);
      camScale.setValue(1.06);
      camShiftX.setValue(10);
      resultOpacity.setValue(0);
      setPhase('test');
      const breathe = Animated.timing(camScale, {
        toValue: 1.08,
        duration: 1200,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true
      });
      animRef.current = breathe;
      breathe.start();
      runFromGenerate(1250);
    }

    return () => {
      timers.forEach(clearTimeout);
      animRef.current?.stop();
    };
  }, [appActive, camScale, camShiftX, camTilt, captured, fastForwarded, reduceMotion, resultOpacity]);

  const hasReference = !captured && phase !== 'test' && phase !== 'generate';
  const ghost = hasReference && (ghostChoice ?? phase === 'ghost');
  const comparing = captured && before;
  const showFinalStill = reduceMotion || captured;

  const rotate = camTilt.interpolate({
    inputRange: [-5, 5],
    outputRange: ['-5deg', '5deg']
  });

  function shoot() {
    if (captured) { restart(); return; }
    triggerShutterHaptic(prefHaptic);
    if (phase === 'test') {
      if (reduceMotion) setPhase('angle');
      else setFastForwarded(true);
    } else if (reduceMotion && phase === 'angle') {
      setGhostChoice(null);
      setPhase('reshoot');
    } else {
      animRef.current?.stop();
      setCaptured(true);
    }
  }

  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible accessibilityRole="image"
        accessibilityLabel={(showFinalStill ? captured || phase === 'reshoot' : phase === 'reshoot') && !before ? 'Retake under the flowers' : 'AI Coach portrait demo'}>
        {showFinalStill ? (
          <Image
            source={captured || phase === 'reshoot' ? media.result : media.testShot}
            style={s.image}
            fadeDuration={0}
          />
        ) : (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  { scale: camScale },
                  { translateX: camShiftX },
                  { rotate }
                ]
              }
            ]}
          >
            <Image source={media.testShot} style={s.image} fadeDuration={0} />
            <Animated.Image
              source={media.result}
              fadeDuration={0}
              style={[s.image, { opacity: resultOpacity }]}
            />
          </Animated.View>
        )}
        {comparing && <Image source={media.testShot} style={s.image} fadeDuration={0} />}
        {ghost && <Image source={media.reference} fadeDuration={0} style={[s.image, { opacity: 0.4 }]} />}
        <DemoGradient />
      </View>
      <CoachDeck
        top={top}
        height={height}
        media={media}
        still={reduceMotion}
        captured={captured}
        before={before}
        setBefore={setBefore}
        phase={phase}
        hasReference={hasReference}
        ghost={ghost}
        setGhostChoice={setGhostChoice}
        shoot={shoot}
      />
    </>
  );
}

const s = StyleSheet.create({
  image: { ...StyleSheet.absoluteFillObject, height: '100%', width: '100%' },
  card: { position: 'absolute', width: '32%', maxWidth: 160, aspectRatio: 0.66,
    right: 18, backgroundColor: '#151715', borderWidth: 1.5, borderColor: lime,
    borderRadius: 16, overflow: 'hidden', padding: 7, justifyContent: 'space-between' },
  sample: { position: 'absolute', top: 0, left: 0, width: '100%', height: '141%' },
  badge: { alignSelf: 'flex-start', borderRadius: 12, overflow: 'hidden', paddingHorizontal: 7,
    paddingVertical: 3, fontSize: 10, fontWeight: '800', color: '#101407', backgroundColor: lime },
  pill: { minHeight: 32, borderRadius: 16, backgroundColor: '#06080CCF', flexDirection: 'row',
    gap: 5, alignItems: 'center', justifyContent: 'center', borderColor: '#FFFFFF45', borderWidth: 1 },
  ghostText: { color: 'white', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  collapse: { position: 'absolute', right: 18, width: 48, height: 48, alignItems: 'center',
    justifyContent: 'center', borderRadius: 24, backgroundColor: '#06080CBF' },
  deck: { position: 'absolute', left: '4%', right: '4%', gap: 12, flexDirection: 'row',
    height: 56, alignItems: 'center', justifyContent: 'space-between' },
  caption: { flexDirection: 'row', gap: 8, paddingHorizontal: 13, minHeight: 40, borderRadius: 20,
    alignItems: 'center', flexShrink: 1, backgroundColor: '#06080CDB', borderWidth: 1, borderColor: '#FFFFFF38' },
  demo: { fontWeight: '800', fontSize: 10, letterSpacing: 1, color: lime },
  separator: { height: 13, width: 1, backgroundColor: '#FFFFFF55' },
  guide: { color: 'white', fontSize: 14, fontWeight: '600', flexShrink: 1 },
  compare: { alignItems: 'center', gap: 2, minWidth: 48, marginLeft: 'auto' },
  thumbPhoto: { width: '100%', height: '213%', top: '-12%' },
  thumb: { overflow: 'hidden', width: 40, height: 40, borderRadius: 10, borderColor: 'white', borderWidth: 1.5 },
  small: { fontSize: 12, color: 'white', fontWeight: '600' }
});
