import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  ClockCounterClockwise,
  FilmStrip,
  House,
  UserFocus
} from 'phosphor-react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';

export type V3DockTab = 'home' | 'poses' | 'films' | 'saved';

interface Props {
  activeTab: V3DockTab;
  onSelectTab: (tab: V3DockTab) => void;
  onPressShutter: () => void;
}

/**
 * Version 3 Floating Frosted Glass Chrome Dock:
 * Studio · Poses · [Center Machined Shutter] · Films · Saved
 */
export function FloatingBottomDock({
  activeTab,
  onSelectTab,
  onPressShutter
}: Props) {
  const insets = useSafeAreaInsets();
  const { tokens, isDark } = useV3Theme();
  const bottomOffset = Math.max(insets.bottom, 12);

  const renderTab = (
    tab: V3DockTab,
    label: string,
    IconComponent: typeof House
  ) => {
    const active = activeTab === tab;
    const color = active ? tokens.accentText : tokens.muted;

    return (
      <Pressable
        key={tab}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          if (!active) {
            onSelectTab(tab);
          }
        }}
        style={({ pressed }) => [styles.dockItem, pressed && styles.pressed]}
      >
        <IconComponent
          size={20}
          color={color}
          weight={active ? 'fill' : 'regular'}
        />
        <Text
          style={[
            styles.dockLabel,
            { color, fontWeight: active ? '800' : '600' }
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <>
      <LinearGradient
        colors={[tokens.fadeTransparent, tokens.fadeFrom]}
        locations={[0, 0.82]}
        pointerEvents="none"
        style={[styles.fadeScrim, { height: bottomOffset + 88 }]}
      />

      <View
        pointerEvents="box-none"
        style={[styles.dockWrapper, { bottom: bottomOffset }]}
      >
        <View
          style={[
            styles.dockShadowWrap,
            {
              shadowColor: isDark ? '#000000' : '#0F172A',
              shadowOpacity: isDark ? 0.62 : 0.15
            }
          ]}
        >
          <BlurView
            intensity={48}
            tint={isDark ? 'dark' : 'light'}
            style={[
              styles.dockGlass,
              {
                backgroundColor: tokens.dockBg,
                borderColor: tokens.dockBorder
              }
            ]}
          >
            {renderTab('home', 'Studio', House)}
            {renderTab('poses', 'Poses', UserFocus)}

            <View style={styles.shutterSlot} pointerEvents="box-none">
              <View style={styles.shutterPlaceholder} />
            </View>

            {renderTab('films', 'Films', FilmStrip)}
            {renderTab('saved', 'Saved', ClockCounterClockwise)}
          </BlurView>

          <Pressable
            accessibilityLabel="Launch Live Camera"
            accessibilityRole="button"
            onPress={onPressShutter}
            style={({ pressed }) => [
              styles.shutterButton,
              {
                backgroundColor: tokens.accent,
                borderColor: tokens.bg,
                shadowColor: tokens.accent
              },
              pressed && styles.shutterPressed
            ]}
          >
            <Camera size={23} color={tokens.onAccent} weight="bold" />
          </Pressable>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fadeScrim: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    zIndex: 20
  },
  dockWrapper: {
    left: 14,
    position: 'absolute',
    right: 14,
    zIndex: 30
  },
  dockShadowWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowOffset: { width: 0, height: 14 },
    shadowRadius: 24,
    elevation: 10
  },
  dockGlass: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    height: 62,
    justifyContent: 'space-around',
    overflow: 'hidden',
    paddingHorizontal: 8,
    width: '100%'
  },
  dockItem: {
    alignItems: 'center',
    flex: 1,
    gap: 3,
    justifyContent: 'center',
    minHeight: 46
  },
  dockLabel: {
    fontSize: 11,
    letterSpacing: -0.1
  },
  shutterSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 62
  },
  shutterPlaceholder: {
    height: 44,
    width: 54
  },
  shutterButton: {
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 3,
    height: 56,
    justifyContent: 'center',
    position: 'absolute',
    top: -14,
    width: 56,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 14,
    elevation: 8
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }]
  },
  shutterPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.94 }]
  }
});
