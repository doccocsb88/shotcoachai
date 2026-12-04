import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, ViewStyle, View } from 'react-native';

import { colors, radius, shadows, spacing, typography } from '../../constants/theme';

interface Props {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  style?: ViewStyle;
  icon?: ReactNode;
}

export function PrimaryButton({ title, onPress, variant = 'primary', disabled, style, icon }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        variant === 'primary' && styles.primaryShadow,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style
      ]}
    >
      <View style={styles.contentRow}>
        {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
        <Text
          style={[
            styles.text,
            variant === 'primary' && styles.textOnPrimary,
            variant === 'secondary' && styles.textSecondary,
            variant === 'ghost' && styles.textGhost
          ]}
        >
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
    paddingHorizontal: spacing.lg,
    paddingVertical: 15
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  iconWrap: {
    marginRight: 8
  },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill
  },
  primaryShadow: {
    ...shadows.button
  },
  secondary: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    ...shadows.soft
  },
  ghost: {
    backgroundColor: 'transparent',
    borderRadius: radius.pill
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.88
  },
  text: {
    fontSize: typography.button,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  textOnPrimary: {
    color: colors.white
  },
  textSecondary: {
    color: colors.text
  },
  textGhost: {
    color: colors.primary
  }
});
