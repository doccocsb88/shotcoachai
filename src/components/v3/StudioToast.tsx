import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStudioThemeStore, useV3Theme } from '../../core/store/studioThemeStore';
import { useReduceMotion } from '../../utils/useReduceMotion';

/**
 * Transient top optical toast matching `#phone-toast` in ShotCoach V3 Demo.
 */
export function StudioToast() {
  const insets = useSafeAreaInsets();
  const { tokens } = useV3Theme();
  const reduceMotion = useReduceMotion() ?? false;
  const message = useStudioThemeStore(state => state.toastMessage);
  const toastKey = useStudioThemeStore(state => state.toastKey);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-8)).current;

  useEffect(() => {
    if (!message) {
      if (reduceMotion) {
        opacity.setValue(0);
        translateY.setValue(0);
        return;
      }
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

    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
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
  }, [message, opacity, reduceMotion, toastKey, translateY]);

  if (!message) {
    return null;
  }

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[
        styles.wrapper,
        {
          top: insets.top + 10,
          opacity,
          transform: [{ translateY }]
        }
      ]}
    >
      <View
        style={[
          styles.pill,
          {
            backgroundColor: tokens.core,
            borderColor: tokens.cardBorder
          }
        ]}
      >
        <View style={[styles.dot, { backgroundColor: tokens.success }]} />
        <Text numberOfLines={1} style={[styles.text, { color: tokens.text }]}>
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
        shadowOpacity: 0.24,
        shadowRadius: 16
      },
      default: {
        elevation: 5,
        shadowColor: 'rgba(0, 0, 0, 0.35)'
      }
    })
  },
  dot: {
    borderRadius: 4,
    height: 7,
    width: 7
  },
  text: {
    fontSize: 12.5,
    fontWeight: '700'
  }
});
