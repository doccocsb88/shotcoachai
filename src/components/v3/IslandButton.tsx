import { ReactNode } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from 'react-native';
import { ArrowRight } from 'phosphor-react-native';

import { getAccentButtonShadow } from '../../constants/theme';
import { OpticalApertureSpinner } from '../common/OpticalApertureSpinner';
import { useV3Theme } from '../../core/store/studioThemeStore';

interface Props {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Version 3 Button-in-Button ("btn-island"):
 * Solid accent capsule with a recessed circular arrow island on the right.
 */
export function IslandButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  leadingIcon,
  trailingIcon,
  compact = false,
  style
}: Props) {
  const { tokens } = useV3Theme();
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact ? styles.buttonCompact : styles.buttonRegular,
        {
          backgroundColor: tokens.accent
        },
        getAccentButtonShadow(tokens.accent, {
          height: 8,
          opacity: 0.22,
          radius: 14,
          androidElevation: 2
        }),
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style
      ]}
    >
      <View style={styles.labelRow}>
        {leadingIcon ? <View style={styles.leadingIcon}>{leadingIcon}</View> : null}
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            compact ? styles.labelCompact : styles.labelRegular,
            { color: tokens.onAccent }
          ]}
        >
          {title}
        </Text>
      </View>

      <View
        style={[
          styles.island,
          compact ? styles.islandCompact : styles.islandRegular
        ]}
      >
        {loading ? (
          <OpticalApertureSpinner
            size={compact ? 18 : 20}
            color={tokens.onAccent}
            tone="onAccent"
            showOuterRing={false}
          />
        ) : (
          trailingIcon ?? (
            <ArrowRight
              size={compact ? 14 : 16}
              color={tokens.onAccent}
              weight="bold"
            />
          )
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  buttonRegular: {
    minHeight: 48,
    paddingLeft: 20,
    paddingRight: 7,
    paddingVertical: 6
  },
  buttonCompact: {
    minHeight: 44,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6
  },
  labelRow: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    marginRight: 8,
    minWidth: 0
  },
  leadingIcon: {
    marginRight: 7
  },
  label: {
    fontWeight: '800',
    letterSpacing: -0.2
  },
  labelRegular: {
    fontSize: 14
  },
  labelCompact: {
    fontSize: 13
  },
  island: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
    borderRadius: 999,
    flexShrink: 0,
    justifyContent: 'center'
  },
  islandRegular: {
    height: 32,
    width: 32
  },
  islandCompact: {
    height: 28,
    width: 28
  },
  disabled: {
    opacity: 0.48
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.975 }]
  }
});
