import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Aperture } from 'phosphor-react-native';

import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';

export function LoadingScreen() {
  const { tokens } = useV3Theme();

  return (
    <View style={[styles.container, { backgroundColor: tokens.bg }]}>
      <DoubleBezel coreStyle={styles.cardCore}>
        <View style={[styles.iconBox, { backgroundColor: tokens.accent }]}>
          <Aperture size={28} color={tokens.onAccent} weight="bold" />
        </View>

        <View style={styles.brandRow}>
          <Text style={[styles.logo, { color: tokens.text }]}>ShotCoach</Text>
          <View style={[styles.dot, { backgroundColor: tokens.accent }]} />
        </View>

        <Text style={[styles.codeLabel, { color: tokens.muted }]}>
          OPTICAL AI STUDIO · v3.0
        </Text>

        <ActivityIndicator
          size="small"
          color={tokens.accent}
          style={styles.spinner}
        />
      </DoubleBezel>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 32
  },
  cardCore: {
    alignItems: 'center',
    minWidth: 230,
    paddingHorizontal: 28,
    paddingVertical: 28
  },
  iconBox: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    height: 54,
    justifyContent: 'center',
    marginBottom: 14,
    width: 54
  },
  brandRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  logo: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6
  },
  dot: {
    borderRadius: 3.5,
    height: 7,
    width: 7
  },
  codeLabel: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 4
  },
  spinner: {
    marginTop: 20
  }
});
