import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CaretLeft } from 'phosphor-react-native';

import { useNavBarTopInset } from '../../constants/layout';
import { colors, spacing, typography } from '../../constants/theme';

const sideSlotMinWidth = 64;

interface Props {
  title: string;
  /** Shown on the left (e.g. `Back`, `Done`). */
  leadingLabel: string;
  onLeadingPress: () => void;
  trailingLabel?: string;
  trailingColor?: string;
  onTrailingPress?: () => void;
}

/**
 * Top bar: leading action on the left, title visually centered.
 */
export function ScreenNavBar({ title, leadingLabel, onLeadingPress, trailingLabel, trailingColor, onTrailingPress }: Props) {
  const navBarTopInset = useNavBarTopInset();
  const isBackAction = leadingLabel.toLowerCase() === 'back';

  return (
    <View style={[styles.bar, { paddingTop: navBarTopInset, minHeight: navBarTopInset + 54 }]}>
      <View style={styles.sideSlot}>
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={onLeadingPress}
          style={({ pressed }) => [styles.leadingPressable, pressed && styles.pressed]}
        >
          {isBackAction ? <CaretLeft size={18} color={colors.primary} weight="bold" /> : null}
          <Text style={styles.leadingLabel}>{leadingLabel}</Text>
        </Pressable>
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.sideSlot, styles.sideSlotRight]}>
        {trailingLabel && onTrailingPress && (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={onTrailingPress}
            style={({ pressed }) => [styles.trailingPressable, pressed && styles.pressed]}
          >
            <Text style={[styles.trailingLabel, trailingColor ? { color: trailingColor } : undefined]}>{trailingLabel}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: spacing.md
  },
  sideSlot: {
    minWidth: sideSlotMinWidth
  },
  leadingPressable: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 2,
    paddingVertical: 6
  },
  leadingLabel: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700'
  },
  sideSlotRight: {
    alignItems: 'flex-end'
  },
  trailingPressable: {
    alignSelf: 'flex-end',
    paddingVertical: 6
  },
  trailingLabel: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700'
  },
  title: {
    color: colors.text,
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center'
  },
  pressed: {
    opacity: 0.65
  }
});
