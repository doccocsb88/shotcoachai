import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStudioThemeStore } from '../../core/store/studioThemeStore';

/**
 * Transient top optical toast matching `#phone-toast` in ShotCoach V3 Demo.
 */
export function StudioToast() {
  const insets = useSafeAreaInsets();
  const message = useStudioThemeStore(state => state.toastMessage);
  const toastKey = useStudioThemeStore(state => state.toastKey);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-8)).current;

  useEffect(() => {
    if (!message) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true
        }),
        Animated.timing(translateY, {
          toValue: -8,
          duration: 180,
          useNativeDriver: true
        })
      ]).start();
      return;
    }

    opacity.setValue(0);
    translateY.setValue(-8);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true
      }),
      Animated.spring(translateY, {
        toValue: 0,
        damping: 18,
        stiffness: 220,
        useNativeDriver: true
      })
    ]).start();
  }, [message, opacity, toastKey, translateY]);

  if (!message) {
    return null;
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrapper,
        {
          top: insets.top + 10,
          opacity,
          transform: [{ translateY }]
        }
      ]}
    >
      <View style={styles.pill}>
        <View style={styles.dot} />
        <Text numberOfLines={1} style={styles.text}>
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    left: 20,
    position: 'absolute',
    right: 20,
    zIndex: 9999
  },
  pill: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 9,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 16
      },
      default: {
        elevation: 5,
        shadowColor: 'rgba(0, 0, 0, 0.4)'
      }
    })
  },
  dot: {
    backgroundColor: '#34D399',
    borderRadius: 4,
    height: 7,
    width: 7
  },
  text: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700'
  }
});
