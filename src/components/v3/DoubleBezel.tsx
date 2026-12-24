import { ReactNode } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';

interface Props {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  coreStyle?: StyleProp<ViewStyle>;
}

/**
 * Version 3 Double-Bezel Enclosure:
 * Recessed outer tray + elevated optical inner core.
 */
export function DoubleBezel({ children, style, coreStyle }: Props) {
  const { tokens, isDark, cardShadow } = useV3Theme();
  const useCoreShadow = Platform.OS !== 'android' || isDark;

  if (tokens.id === 'obsidian_lime') {
    return (
      <View
        style={[
          styles.obsidianCard,
          {
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder
          },
          style,
          coreStyle
        ]}
      >
        {children}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.tray,
        {
          backgroundColor: tokens.tray,
          borderColor: tokens.trayBorder
        },
        style
      ]}
    >
      <View
        style={[
          styles.core,
          {
            backgroundColor: tokens.core,
            borderColor: tokens.coreInset
          },
          useCoreShadow
            ? cardShadow
            : {
                borderColor: tokens.cardBorder,
                borderWidth: StyleSheet.hairlineWidth
              },
          coreStyle
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    borderCurve: 'continuous',
    borderRadius: 26,
    borderWidth: 1,
    padding: 5
  },
  core: {
    borderCurve: 'continuous',
    borderRadius: 21,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative'
  },
  obsidianCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative'
  }
});
