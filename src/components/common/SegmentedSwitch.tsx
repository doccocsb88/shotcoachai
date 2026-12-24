import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';

export function SegmentedSwitch<T extends string>({
  value,
  options,
  onChange
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (next: T) => void;
}) {
  const { tokens } = useV3Theme();

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: tokens.chipBg,
          borderColor: tokens.chipBorder
        }
      ]}
      accessibilityRole="tablist"
    >
      {options.map(option => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.item,
              active && { backgroundColor: tokens.accent },
              pressed && styles.pressed
            ]}
          >
            <Text
              style={[
                styles.label,
                { color: active ? tokens.onAccent : tokens.muted }
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    padding: 4
  },
  item: {
    alignItems: 'center',
    borderRadius: 999,
    flex: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 6
  },
  label: {
    fontSize: 12.5,
    fontWeight: '800'
  },
  pressed: {
    opacity: 0.78
  }
});
