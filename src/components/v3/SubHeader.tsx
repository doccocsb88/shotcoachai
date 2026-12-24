import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CaretLeft } from 'phosphor-react-native';

import { useNavBarTopInset } from '../../constants/layout';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: ReactNode;
  backDisabled?: boolean;
  withTopInset?: boolean;
}

/**
 * Version 3 SubHeader:
 * Left 44x44 machined circular back button + Title + Monospace telemetry subtitle + Right slot.
 */
export function SubHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
  backDisabled = false,
  withTopInset = true
}: Props) {
  const topInset = useNavBarTopInset();
  const { tokens, isDark, controlShadow } = useV3Theme();

  return (
    <View
      style={[
        styles.container,
        { paddingTop: withTopInset ? topInset + 4 : 8 }
      ]}
    >
      <View style={styles.leftRow}>
        {onBack ? (
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            disabled={backDisabled}
            hitSlop={8}
            onPress={onBack}
            style={({ pressed }) => [
              styles.backButton,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              !isDark && controlShadow,
              backDisabled && styles.disabled,
              pressed && !backDisabled && styles.pressed
            ]}
          >
            <CaretLeft size={18} color={tokens.text} weight="bold" />
          </Pressable>
        ) : null}

        <View style={styles.titleBlock}>
          <Text
            numberOfLines={1}
            style={[styles.title, { color: tokens.text }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={[styles.subtitle, { color: tokens.muted }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    paddingBottom: 10,
    paddingHorizontal: 16,
    zIndex: 20
  },
  leftRow: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 44,
    minWidth: 0
  },
  backButton: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
  },
  titleBlock: {
    flex: 1,
    minWidth: 0
  },
  title: {
    fontSize: 18.5,
    fontWeight: '800',
    letterSpacing: -0.4
  },
  subtitle: {
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    letterSpacing: 0.3,
    marginTop: 2
  },
  rightSlot: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    gap: 6
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }]
  }
});
