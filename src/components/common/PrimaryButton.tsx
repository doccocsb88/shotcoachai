import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { getAccentButtonShadow, radius, spacing } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';

interface Props {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  style?: ViewStyle;
  icon?: ReactNode;
}

export function PrimaryButton({
  title,
  onPress,
  variant = 'primary',
  disabled,
  style,
  icon
}: Props) {
  const { tokens, controlShadow } = useV3Theme();

  const variantStyle: ViewStyle =
    variant === 'primary'
      ? {
          backgroundColor: tokens.accent,
          borderRadius: radius.pill,
          ...getAccentButtonShadow(tokens.accent, {
            height: 8,
            opacity: 0.22,
            radius: 14,
            androidElevation: 2
          })
        }
      : variant === 'secondary'
        ? {
            backgroundColor: tokens.chipBg,
            borderColor: tokens.chipBorder,
            borderRadius: radius.pill,
            borderWidth: 1,
            ...controlShadow
          }
        : {
            backgroundColor: 'transparent',
            borderRadius: radius.pill
          };

  const textColor =
    variant === 'primary'
      ? tokens.onAccent
      : variant === 'secondary'
        ? tokens.text
        : tokens.accentText;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        variantStyle,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style
      ]}
    >
      <View style={styles.contentRow}>
        {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
        <Text style={[styles.text, { color: textColor }]}>{title}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12
  },
  contentRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center'
  },
  iconWrap: {
    marginRight: 8
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }]
  },
  text: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2
  }
});
