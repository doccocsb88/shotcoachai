import { BlurView } from 'expo-blur';
import { Fragment, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { CaretLeft } from 'phosphor-react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import type { IconRotateStyle } from './useCameraIconRotation';

export type CameraRightRailTone = 'soft' | 'solid' | 'danger';

export interface CameraRightRailItem {
  id: string;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  active?: boolean;
  activeTone?: CameraRightRailTone;
  disabled?: boolean;
  dividerBefore?: boolean;
  renderIcon: (color: string) => ReactNode;
}

interface CameraRightRailProps {
  items: CameraRightRailItem[];
  top: number;
  right?: number;
  iconRotateStyle?: IconRotateStyle;
}

export function CameraRightRail({
  items,
  top,
  right = 14,
  iconRotateStyle
}: CameraRightRailProps) {
  const { tokens } = useV3Theme();

  if (items.length === 0) {
    return null;
  }

  return (
    <View style={[styles.railShadowWrap, { top, right }]} pointerEvents="box-none">
      <View style={styles.railCapsule}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <BlurView
            intensity={Platform.OS === 'ios' ? 40 : 20}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, styles.glassTint]} />
        </View>

        {items.map((item, index) => {
          const tone = item.activeTone ?? 'soft';
          const isDanger = tone === 'danger';
          const isSolidActive = Boolean(item.active) && tone === 'solid';
          const isSoftActive = Boolean(item.active) && tone === 'soft';

          let backgroundColor = 'transparent';
          let borderColor = 'transparent';
          let iconColor = '#FFFFFF';

          if (isDanger) {
            backgroundColor = 'rgba(239, 68, 68, 0.16)';
            borderColor = 'rgba(239, 68, 68, 0.36)';
            iconColor = '#FCA5A5';
          } else if (isSolidActive) {
            backgroundColor = tokens.accent;
            borderColor = tokens.accent;
            iconColor = tokens.onAccent;
          } else if (isSoftActive) {
            backgroundColor = tokens.accentSoft;
            borderColor = tokens.accentBorder;
            iconColor = tokens.accent;
          }

          const hasRestingSurface = isDanger || isSolidActive || isSoftActive;

          return (
            <Fragment key={item.id}>
              {item.dividerBefore && index > 0 ? <View style={styles.divider} /> : null}
              <Pressable
                accessibilityLabel={item.accessibilityLabel}
                accessibilityRole="button"
                accessibilityState={{
                  selected: Boolean(item.active),
                  disabled: Boolean(item.disabled)
                }}
                disabled={item.disabled}
                hitSlop={{ top: 2, bottom: 2, left: 10, right: 10 }}
                onPress={item.onPress}
                onLongPress={item.disabled ? undefined : item.onLongPress}
                style={({ pressed }) => [
                  styles.railButton,
                  { backgroundColor, borderColor },
                  pressed &&
                    !item.disabled && [
                      styles.railButtonPressed,
                      !hasRestingSurface && styles.railButtonPressedInactive
                    ],
                  item.disabled && styles.railButtonDisabled
                ]}
              >
                <Animated.View style={iconRotateStyle}>
                  {item.renderIcon(iconColor)}
                </Animated.View>
              </Pressable>
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

interface CameraBackButtonProps {
  onPress: () => void;
  accessibilityLabel?: string;
  iconRotateStyle?: IconRotateStyle;
}

export function CameraBackButton({
  onPress,
  accessibilityLabel = 'Go back',
  iconRotateStyle
}: CameraBackButtonProps) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.backShadowWrap, pressed && styles.backPressed]}
    >
      <View style={styles.backCapsule}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <BlurView
            intensity={Platform.OS === 'ios' ? 40 : 20}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, styles.glassTint]} />
        </View>
        <Animated.View style={iconRotateStyle}>
          <CaretLeft size={20} color="#FFFFFF" weight="bold" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  railShadowWrap: {
    position: 'absolute',
    zIndex: 25,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.38,
        shadowRadius: 16
      },
      default: {
        elevation: 4
      }
    })
  },
  railCapsule: {
    alignItems: 'center',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 23,
    borderWidth: 1,
    gap: 4,
    overflow: 'hidden',
    paddingHorizontal: 3,
    paddingVertical: 3,
    width: 46
  },
  glassTint: {
    backgroundColor: Platform.OS === 'ios' ? 'rgba(6, 8, 12, 0.44)' : 'rgba(10, 13, 20, 0.78)'
  },
  divider: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    height: 1,
    marginVertical: 2,
    width: 22
  },
  railButton: {
    alignItems: 'center',
    borderRadius: 19,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38
  },
  railButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.91 }]
  },
  railButtonPressedInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)'
  },
  railButtonDisabled: {
    opacity: 0.36
  },
  backShadowWrap: {
    borderRadius: 22,
    height: 44,
    width: 44,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.38,
        shadowRadius: 16
      },
      default: {
        elevation: 4
      }
    })
  },
  backCapsule: {
    alignItems: 'center',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 44
  },
  backPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.94 }]
  }
});
