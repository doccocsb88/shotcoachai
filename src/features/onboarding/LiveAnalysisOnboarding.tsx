import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CoachDemo } from './CoachDemo';
import { ArrowRight, CaretLeft } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraDemo } from './CameraDemo';
import { VIEWFINDER_STEP_COUNT } from './viewfinderOnboardingData';

const lime = '#C6FF3D';

interface Props {
  step: number;
  reduceMotion: boolean;
  onSkip: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function LiveAnalysisOnboarding({
  step, reduceMotion, onSkip, onBack, onContinue
}: Props) {
  const { top, bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 750;
  const coach = step === 0;
  const posing = step === 1;
  const title = coach ? 'See what you miss.' : posing ? 'Match the pose.' : 'Find your film.';
  const body = coach ? 'Take a test shot. Use the AI reference to adjust your angle and pose, then shoot again.' :
    posing ? 'Line up with the pose guide and shoot. The outline stays out of your photo.' :
      'Preview a film, adjust its strength, then shoot with that look.';
  const heroHeight = Math.min(width * (posing ? 1.56 : 1.46), height * (posing ? 0.69 : 0.66));
  return (
    <View style={s.root}>
      <ScrollView bounces={false} contentContainerStyle={s.scroll}>
        {coach ? (
          <CoachDemo top={top + 56} height={heroHeight} reduceMotion={reduceMotion} />
        ) : (
          <CameraDemo key={step} posing={posing} reduceMotion={reduceMotion} top={top + 2}
            width={width} height={heroHeight} />
        )}
        <View pointerEvents="none" style={{ height: heroHeight }} />
        <View style={[s.header, { top: top + 2 }]}>
          {coach ? <Text style={s.brand}>ShotCoach<Text style={{ color: lime }}>.</Text></Text> : (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={s.action}>
              <CaretLeft color="white" weight="bold" size={19} />
              <Text style={s.label}>Back</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={onSkip} style={s.action}>
            <Text style={s.label}>Skip</Text>
          </Pressable>
        </View>
        <View style={[s.footer, { paddingBottom: Math.max(16, bottom) }]}>
          <View style={[s.copy, { paddingVertical: compact ? 6 : 14 }]}>
            <Text style={[s.title, { fontSize: Math.min(39, width * 0.089) }]}>{title}</Text>
            <Text style={s.body}>{body}</Text>
          </View>
          <View accessible accessibilityLabel={`Step ${step + 1} of ${VIEWFINDER_STEP_COUNT}`} style={s.dots}>
            {Array.from({ length: VIEWFINDER_STEP_COUNT }, (_, i) =>
              <View key={i} style={[s.dot, i === step && s.current]} />)}
          </View>
          <Pressable accessibilityRole="button" onPress={onContinue}
            style={({ pressed }) => [s.cta, pressed && { opacity: 0.84 }]}>
            <Text style={s.ctaText}>Continue</Text>
            <ArrowRight color="#101407" size={22} weight="bold" />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#090A09' },
  scroll: { flexGrow: 1, alignItems: 'center' },
  header: { position: 'absolute', left: 22, right: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: 'white', fontSize: 21, fontWeight: '700', letterSpacing: -1 },
  action: { flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', minWidth: 48, minHeight: 48 },
  label: { fontSize: 15, fontWeight: '600', color: 'white', textShadowColor: '#0009', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },
  footer: { flexGrow: 1, justifyContent: 'space-between', width: '100%', maxWidth: 560, paddingHorizontal: 22 },
  copy: { gap: 8, flexGrow: 1, justifyContent: 'center' },
  title: { color: 'white', fontWeight: '700', letterSpacing: -1.3 },
  body: { fontSize: 17, lineHeight: 23, color: '#EBECEA' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 16 },
  dot: { width: 6, height: 6, backgroundColor: '#FFFFFF66', borderRadius: 3 },
  current: { width: 23, backgroundColor: lime },
  cta: { minHeight: 56, borderRadius: 28, backgroundColor: lime, flexDirection: 'row',
    gap: 10, justifyContent: 'center', alignItems: 'center', paddingVertical: 12 },
  ctaText: { fontSize: 17, fontWeight: '700', color: '#101407' }
});
