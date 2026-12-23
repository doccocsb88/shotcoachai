import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowCounterClockwise } from 'phosphor-react-native';

const lime = '#C6FF3D';

export function DemoGradient() {
  return (
    <LinearGradient colors={['#0406089A', '#04060800', '#04060800', '#0506098F', '#030409B8', '#030409CF']}
      locations={[0, 0.20, 0.44, 0.58, 0.76, 1]} style={StyleSheet.absoluteFill} />
  );
}

export function DemoShutter({ label, replay, onPress }: {
  label: string; replay?: boolean; onPress: () => void;
}) {
  return (
    <Pressable style={({ pressed }) => [s.shutter, pressed && { opacity: 0.7 }]}
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {replay ? <ArrowCounterClockwise color={lime} size={25} weight="bold" /> :
        <View style={s.core}><View style={s.dot} /></View>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  shutter: { width: 56, height: 56, borderRadius: 28, borderWidth: 2.5, borderColor: lime,
    padding: 3, backgroundColor: '#080A0988', alignItems: 'center', justifyContent: 'center' },
  core: { width: '100%', height: '100%', borderRadius: 24, backgroundColor: 'white',
    alignItems: 'center', justifyContent: 'center' },
  dot: { width: 15, height: 15, borderRadius: 8, backgroundColor: lime }
});
