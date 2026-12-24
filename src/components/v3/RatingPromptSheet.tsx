import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { CheckCircle, Star } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DoubleBezel } from './DoubleBezel';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { RatingManager, RatingPromptRequest } from '../../services/rating/RatingManager';
import { useReduceMotion } from '../../utils/useReduceMotion';

const APP_ICON_SOURCE = require('../../../assets/app-icon.png');

export function RatingPromptSheet() {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, isDark } = useV3Theme();
  const reduceMotion = useReduceMotion() ?? false;
  const [request, setRequest] = useState<RatingPromptRequest | null>(() =>
    RatingManager.getActiveRequest()
  );
  const [mounted, setMounted] = useState(Boolean(request));
  const renderedRequestRef = useRef<RatingPromptRequest | null>(request);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(40)).current;
  const sheetOpacity = useRef(new Animated.Value(0)).current;

  if (request) {
    renderedRequestRef.current = request;
  }

  useEffect(() => {
    return RatingManager.subscribe(next => {
      setRequest(next);
    });
  }, []);

  useEffect(() => {
    if (request) {
      setMounted(true);
      if (reduceMotion) {
        backdropOpacity.setValue(1);
        sheetOpacity.setValue(1);
        sheetTranslateY.setValue(0);
        return;
      }
      backdropOpacity.setValue(0);
      sheetTranslateY.setValue(44);
      sheetOpacity.setValue(0);

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true
        }),
        Animated.timing(sheetOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true
        }),
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          damping: 20,
          stiffness: 230,
          mass: 0.9,
          useNativeDriver: true
        })
      ]).start();
      return;
    }

    if (!mounted) return;

    if (reduceMotion) {
      setMounted(false);
      renderedRequestRef.current = null;
      return;
    }

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true
      }),
      Animated.timing(sheetOpacity, {
        toValue: 0,
        duration: 170,
        useNativeDriver: true
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 36,
        duration: 180,
        useNativeDriver: true
      })
    ]).start(({ finished }) => {
      if (finished) {
        setMounted(false);
        renderedRequestRef.current = null;
      }
    });
  }, [backdropOpacity, mounted, reduceMotion, request, sheetOpacity, sheetTranslateY]);

  const activeData = request ?? renderedRequestRef.current;
  if (!mounted || !activeData) {
    return null;
  }

  const hasPhotoThumbnail = Boolean(activeData.photoUri);

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        void RatingManager.dismissPrompt();
      }}
    >
      <View style={styles.modalRoot} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.backdrop,
            {
              backgroundColor: isDark ? 'rgba(2, 6, 12, 0.64)' : 'rgba(15, 23, 42, 0.44)',
              opacity: backdropOpacity
            }
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('rating.dismissA11y')}
            style={StyleSheet.absoluteFill}
            onPress={() => {
              void RatingManager.dismissPrompt();
            }}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheetContainer,
            {
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              opacity: sheetOpacity,
              transform: [{ translateY: sheetTranslateY }]
            }
          ]}
        >
          <DoubleBezel style={styles.bezelOuter} coreStyle={styles.bezelCore}>
            <BlurView
              intensity={isDark ? 42 : 68}
              tint={isDark ? 'dark' : 'light'}
              style={[
                styles.sheetInner,
                {
                  backgroundColor: isDark
                    ? 'rgba(18, 25, 36, 0.86)'
                    : 'rgba(255, 255, 255, 0.88)'
                }
              ]}
            >
              <View style={[styles.grabber, { backgroundColor: tokens.tertiary }]} />

              <View
                style={[
                  styles.delightStrip,
                  {
                    backgroundColor: tokens.chipBg,
                    borderColor: tokens.chipBorder
                  }
                ]}
              >
                <View style={styles.thumbWrap}>
                  <Image
                    source={hasPhotoThumbnail ? { uri: activeData.photoUri } : APP_ICON_SOURCE}
                    style={[styles.thumbImg, { borderColor: tokens.cardBorder }]}
                    resizeMode="cover"
                  />
                  {hasPhotoThumbnail ? (
                    <Image
                      source={APP_ICON_SOURCE}
                      style={[styles.miniIconBadge, { borderColor: tokens.core }]}
                      resizeMode="cover"
                    />
                  ) : null}
                </View>

                <View style={styles.delightTextCol}>
                  <View
                    style={[
                      styles.badgePill,
                      {
                        backgroundColor: isDark
                          ? 'rgba(52, 211, 153, 0.16)'
                          : 'rgba(16, 185, 129, 0.14)'
                      }
                    ]}
                  >
                    <CheckCircle size={12} color={tokens.success} weight="fill" />
                    <Text style={[styles.badgeText, { color: tokens.success }]}>
                      {activeData.actionBadgeKey ? t(activeData.actionBadgeKey) : activeData.actionBadge}
                    </Text>
                  </View>

                  <Text numberOfLines={1} style={[styles.captionText, { color: tokens.muted }]}>
                    {t('rating.fullResSuffix', { caption: activeData.caption })}
                  </Text>
                </View>
              </View>

              <View style={styles.copyBlock}>
                <Text style={[styles.titleText, { color: tokens.text }]}>
                  {t('rating.title')}
                </Text>
                <Text style={[styles.subtitleText, { color: tokens.muted }]}>
                  {t('rating.subtitle')}
                </Text>
              </View>

              <View style={styles.actionsBlock}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void RatingManager.confirmRate();
                  }}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: tokens.accent },
                    pressed && styles.pressed
                  ]}
                >
                  <Star size={16} color={tokens.onAccent} weight="fill" />
                  <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                    {t('rating.cta')}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void RatingManager.dismissPrompt();
                  }}
                  style={({ pressed }) => [
                    styles.ghostBtn,
                    pressed && { backgroundColor: tokens.chipBg }
                  ]}
                >
                  <Text style={[styles.ghostBtnText, { color: tokens.muted }]}>
                    {t('rating.later')}
                  </Text>
                </Pressable>
              </View>
            </BlurView>
          </DoubleBezel>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject
  },
  sheetContainer: {
    paddingHorizontal: 14
  },
  bezelOuter: {
    borderRadius: 28
  },
  bezelCore: {
    borderRadius: 23
  },
  sheetInner: {
    gap: 14,
    paddingBottom: 16,
    paddingHorizontal: 18,
    paddingTop: 10
  },
  grabber: {
    alignSelf: 'center',
    borderRadius: 999,
    height: 4,
    opacity: 0.35,
    width: 36
  },
  delightStrip: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 11,
    paddingVertical: 9
  },
  thumbWrap: {
    height: 44,
    position: 'relative',
    width: 44
  },
  thumbImg: {
    borderRadius: 11,
    borderWidth: 1,
    height: 44,
    width: 44
  },
  miniIconBadge: {
    borderRadius: 6,
    borderWidth: 1.5,
    bottom: -4,
    height: 20,
    position: 'absolute',
    right: -4,
    width: 20
  },
  delightTextCol: {
    flex: 1,
    gap: 4,
    minWidth: 0
  },
  badgePill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  captionText: {
    fontSize: 12,
    fontWeight: '600'
  },
  copyBlock: {
    gap: 5
  },
  titleText: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 24
  },
  subtitleText: {
    fontSize: 13.5,
    lineHeight: 19
  },
  actionsBlock: {
    gap: 6
  },
  primaryBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 15,
    flexDirection: 'row',
    gap: 8,
    height: 48,
    justifyContent: 'center'
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  ghostBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 13,
    height: 44,
    justifyContent: 'center'
  },
  ghostBtnText: {
    fontSize: 13.5,
    fontWeight: '600'
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }]
  }
});
