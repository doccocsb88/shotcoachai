import { Pressable, StyleSheet, Text } from 'react-native';

import { SubHeader } from '../v3/SubHeader';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';

interface Props {
  title: string;
  subtitle?: string;
  leadingLabel: string;
  onLeadingPress: () => void;
  trailingLabel?: string;
  trailingColor?: string;
  onTrailingPress?: () => void;
}

export function ScreenNavBar({
  title,
  subtitle,
  leadingLabel,
  onLeadingPress,
  trailingLabel,
  trailingColor,
  onTrailingPress
}: Props) {
  const { t } = useI18n();
  const { tokens } = useV3Theme();
  const isDone = leadingLabel.toLowerCase() === 'done';

  return (
    <SubHeader
      title={title}
      subtitle={subtitle}
      onBack={onLeadingPress}
      rightSlot={
        trailingLabel && onTrailingPress ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={onTrailingPress}
            style={({ pressed }) => [
              styles.trailingPill,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              },
              pressed && styles.pressed
            ]}
          >
            <Text
              style={[
                styles.trailingLabel,
                { color: trailingColor ?? tokens.accentText }
              ]}
            >
              {trailingLabel}
            </Text>
          </Pressable>
        ) : isDone ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={onLeadingPress}
            style={({ pressed }) => [
              styles.trailingPill,
              {
                backgroundColor: tokens.chipBg,
                borderColor: tokens.chipBorder
              },
              pressed && styles.pressed
            ]}
          >
            <Text style={[styles.trailingLabel, { color: tokens.text }]}>
              {t('common.done')}
            </Text>
          </Pressable>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  trailingPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  trailingLabel: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  pressed: {
    opacity: 0.72
  }
});
