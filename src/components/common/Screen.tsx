import { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';

interface Props {
  children: ReactNode;
  scroll?: boolean;
  darkSurface?: boolean;
}

export function Screen({ children, scroll = true, darkSurface = false }: Props) {
  const { tokens } = useV3Theme();
  const bg = darkSurface ? tokens.darkSensor : tokens.bg;

  if (!scroll) {
    return <View style={[styles.container, { backgroundColor: bg }]}>{children}</View>;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      style={[styles.container, { backgroundColor: bg }]}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1
  },
  content: {
    padding: 16,
    paddingBottom: 40
  }
});
