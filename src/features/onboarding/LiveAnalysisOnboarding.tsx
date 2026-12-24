import { Platform, Pressable, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CoachDemo } from './CoachDemo';
import { ArrowRight, CaretLeft } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraDemo } from './CameraDemo';
import { VIEWFINDER_STEP_COUNT } from './viewfinderOnboardingData';
import { useI18n } from '../../i18n';

const lime = '#C6FF3D';

interface Props {
  step: number;
  reduceMotion: boolean | null;
  onSkip: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function LiveAnalysisOnboarding({
  step, reduceMotion, onSkip, onBack, onContinue
}: Props) {
  const { t, locale } = useI18n();
  const { top, bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const topInset =
    Platform.OS === 'ios' ? top : Math.max(top, StatusBar.currentHeight ?? 0);
  const bottomInset = Math.max(16, bottom);
  const compact = height < 750;
  const isLastStep = step >= VIEWFINDER_STEP_COUNT - 1;
  const coach = step === 0;
  const posing = step === 1;
  const title = coach
    ? t('onboarding.live.titleCoach')
    : posing
      ? t('onboarding.live.titlePose')
      : t('onboarding.live.titleFilm');
  const body = coach
    ? t('onboarding.live.bodyCoach')
    : posing
      ? t('onboarding.live.bodyPose')
      : t('onboarding.live.bodyFilm');
  const footerReserve = compact ? 236 : 252;
  const heroHeight = Math.max(
    280,
    Math.min(width * (posing ? 1.56 : 1.46), height - footerReserve - bottomInset)
  );
  return (
    <View style={s.root}>
      <View style={[s.stage, { height: heroHeight }]}>
        {reduceMotion === null ? null : coach ? (
          <CoachDemo key={locale} top={topInset + 56} height={heroHeight} reduceMotion={reduceMotion} />
        ) : (
          <CameraDemo key={`${locale}-${step}`} posing={posing} reduceMotion={reduceMotion} top={topInset + 2}
            width={width} height={heroHeight} />
        )}
        <View style={[s.header, { top: topInset + 2 }]}>
          {coach ? <Text style={s.brand}>ShotCoach<Text style={{ color: lime }}>.</Text></Text> : (
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} style={s.action}>
              <CaretLeft color="white" weight="bold" size={19} />
              <Text style={s.label}>{t('common.back')}</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.skip')} onPress={onSkip} style={s.action}>
            <Text style={s.label}>{t('onboarding.skip')}</Text>
          </Pressable>
        </View>
      </View>
      <View style={[s.footer, { paddingBottom: bottomInset }]}>
        <View style={[s.copy, { paddingVertical: compact ? 6 : 12 }]}>
          <Text style={[s.title, { fontSize: Math.min(compact ? 32 : 39, width * 0.089) }]}>{title}</Text>
          <Text style={[s.body, compact && s.bodyCompact]}>{body}</Text>
        </View>
        <View accessible accessibilityLabel={`Step ${step + 1} of ${VIEWFINDER_STEP_COUNT}`} style={s.dots}>
          {Array.from({ length: VIEWFINDER_STEP_COUNT }, (_, i) =>
            <View key={i} style={[s.dot, i === step && s.current]} />)}
        </View>
        <Pressable accessibilityRole="button" onPress={onContinue}
          style={({ pressed }) => [s.cta, pressed && { opacity: 0.84 }]}>
          <Text style={s.ctaText}>
            {isLastStep ? t('onboarding.getStarted') : t('common.continue')}
          </Text>
          <ArrowRight color="#101407" size={22} weight="bold" />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#090A09', alignItems: 'center' },
  stage: { width: '100%', overflow: 'hidden' },
  header: { position: 'absolute', left: 22, right: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: 'white', fontSize: 21, fontWeight: '700', letterSpacing: -1 },
  action: { flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', minWidth: 48, minHeight: 48 },
  label: { fontSize: 15, fontWeight: '600', color: 'white', textShadowColor: '#0009', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },
  footer: { flex: 1, justifyContent: 'space-between', width: '100%', maxWidth: 560, paddingHorizontal: 22 },
  copy: { gap: 8, flexShrink: 1, justifyContent: 'center' },
  title: { color: 'white', fontWeight: '700', letterSpacing: -1.3 },
  body: { fontSize: 17, lineHeight: 23, color: '#EBECEA' },
  bodyCompact: { fontSize: 15, lineHeight: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 12 },
  dot: { width: 6, height: 6, backgroundColor: '#FFFFFF66', borderRadius: 3 },
  current: { width: 23, backgroundColor: lime },
  cta: { minHeight: 56, borderRadius: 28, backgroundColor: lime, flexDirection: 'row',
    gap: 10, justifyContent: 'center', alignItems: 'center', paddingVertical: 12 },
  ctaText: { fontSize: 17, fontWeight: '700', color: '#101407' }
});
