import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { ArrowsClockwise, X } from 'phosphor-react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import { triggerControlHaptic } from './cameraHaptics';
import { COMPOSITION_GUIDE_DEMO_IMAGES } from './compositionGuideAssets';
import {
  ACTIVE_COMPOSITION_GUIDES,
  COMPOSITION_GUIDE_CATEGORIES,
  getCompositionGuideSpec,
  getCompositionVariantFlip,
  type ActiveCompositionGuideId,
  type CompositionGuideCategory,
  type CompositionGuideId,
  type CompositionGuideSpec
} from './compositionGuides';
import { CompositionGuideThumbnail } from './CompositionGuideOverlay';

interface CompositionGuidePickerProps {
  visible: boolean;
  selectedGuide: CompositionGuideId;
  variant: number;
  topInset: number;
  bottomInset: number;
  onSelectGuide: (guide: CompositionGuideId) => void;
  onCycleVariant: () => void;
  onClose: () => void;
}

type ActiveGuideSpec = CompositionGuideSpec & { id: ActiveCompositionGuideId };

const COLUMNS = 3;
const GRID_GAP = 8;

/**
 * Floating frosted-glass 3-column real-photo composition guide selector.
 * Each card layers the exact SVG guide over a matching editorial photo.
 */
export function CompositionGuidePicker({
  visible,
  selectedGuide,
  variant,
  topInset,
  bottomInset,
  onSelectGuide,
  onCycleVariant,
  onClose
}: CompositionGuidePickerProps) {
  const { tokens, prefHaptic } = useV3Theme();
  const [category, setCategory] = useState<CompositionGuideCategory>('all');
  const [gridWidth, setGridWidth] = useState(0);

  const activeSpec = useMemo(() => getCompositionGuideSpec(selectedGuide), [selectedGuide]);

  const filteredGuides = useMemo<readonly ActiveGuideSpec[]>(() => {
    if (category === 'all') return ACTIVE_COMPOSITION_GUIDES;
    return ACTIVE_COMPOSITION_GUIDES.filter(item => item.category === category);
  }, [category]);

  const rows = useMemo(() => {
    const result: Array<Array<ActiveGuideSpec | null>> = [];
    for (let i = 0; i < filteredGuides.length; i += COLUMNS) {
      const slice: Array<ActiveGuideSpec | null> = filteredGuides.slice(i, i + COLUMNS);
      while (slice.length < COLUMNS) {
        slice.push(null);
      }
      result.push(slice);
    }
    return result;
  }, [filteredGuides]);

  const handleGridLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = Math.floor(event.nativeEvent.layout.width);
    if (nextWidth > 0) {
      setGridWidth(prev => (Math.abs(prev - nextWidth) >= 1 ? nextWidth : prev));
    }
  }, []);

  if (!visible) {
    return null;
  }

  const tileSize = gridWidth > 0 ? Math.floor((gridWidth - GRID_GAP * (COLUMNS - 1)) / COLUMNS) : 96;
  const isOff = selectedGuide === 'off';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          paddingTop: topInset + 60,
          paddingBottom: bottomInset + 96
        }
      ]}
    >
      <Pressable
        accessibilityLabel="Close composition guide picker"
        accessibilityRole="button"
        onPress={onClose}
        style={styles.backdrop}
      />

      <View style={styles.panelShadow}>
        <View style={styles.panel}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <BlurView
              intensity={Platform.OS === 'ios' ? 48 : 26}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.glassScrim]} />
          </View>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTextCol}>
              <Text numberOfLines={1} style={styles.headerTitle}>
                {activeSpec.title}
              </Text>
              <Text numberOfLines={1} style={styles.headerHint}>
                {activeSpec.hint}
              </Text>
            </View>

            <View style={styles.headerActions}>
              {activeSpec.variantCount > 1 ? (
                <Pressable
                  accessibilityLabel={
                    activeSpec.variantCount === 2 ? 'Flip composition guide' : 'Rotate composition guide'
                  }
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={() => {
                    triggerControlHaptic(prefHaptic);
                    onCycleVariant();
                  }}
                  style={({ pressed }) => [
                    styles.actionPill,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <ArrowsClockwise size={13} color={tokens.accent} weight="bold" />
                  <Text style={[styles.actionPillText, { color: tokens.accent }]}>
                    {activeSpec.variantCount === 2 ? 'Flip' : 'Rotate'}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityLabel="Turn composition guide off"
                accessibilityRole="button"
                accessibilityState={{ selected: isOff }}
                hitSlop={6}
                onPress={() => {
                  triggerControlHaptic(prefHaptic);
                  onSelectGuide('off');
                }}
                style={({ pressed }) => [
                  styles.actionPill,
                  isOff
                    ? {
                        backgroundColor: tokens.accent,
                        borderColor: tokens.accent
                      }
                    : styles.offPillInactive,
                  pressed && styles.pressed
                ]}
              >
                <Text
                  style={[
                    styles.actionPillText,
                    { color: isOff ? tokens.onAccent : 'rgba(255, 255, 255, 0.86)' }
                  ]}
                >
                  Off
                </Text>
              </Pressable>

              <Pressable
                accessibilityLabel="Close picker"
                accessibilityRole="button"
                hitSlop={6}
                onPress={onClose}
                style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
              >
                <X size={15} color="#FFFFFF" weight="bold" />
              </Pressable>
            </View>
          </View>

          {/* Category Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
            style={styles.categoryScroll}
          >
            {COMPOSITION_GUIDE_CATEGORIES.map(tab => {
              const selected = tab.id === category;
              return (
                <Pressable
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    if (tab.id !== category) {
                      triggerControlHaptic(prefHaptic);
                      setCategory(tab.id);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.categoryPill,
                    selected
                      ? {
                          backgroundColor: tokens.accent,
                          borderColor: tokens.accent
                        }
                      : styles.categoryPillInactive,
                    pressed && styles.pressed
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryText,
                      {
                        color: selected ? tokens.onAccent : 'rgba(255, 255, 255, 0.78)',
                        fontWeight: selected ? '800' : '600'
                      }
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.headerDivider} />

          {/* 3-Column Real Photo Card Grid */}
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.gridContent}
          >
            <View onLayout={handleGridLayout} style={styles.gridInner}>
              {rows.map((row, rowIndex) => (
                <View key={`row-${rowIndex}`} style={styles.gridRow}>
                  {row.map((item, colIndex) => {
                    if (!item) {
                      return (
                        <View
                          key={`spacer-${rowIndex}-${colIndex}`}
                          style={styles.cardSpacer}
                        />
                      );
                    }

                    const active = item.id === selectedGuide;
                    const { flipX, flipY } = active
                      ? getCompositionVariantFlip(item.id, variant)
                      : { flipX: false, flipY: false };

                    return (
                      <Pressable
                        key={item.id}
                        accessibilityLabel={item.title}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          triggerControlHaptic(prefHaptic);
                          if (active) {
                            if (item.variantCount > 1) {
                              onCycleVariant();
                            } else {
                              onClose();
                            }
                            return;
                          }
                          onSelectGuide(item.id);
                        }}
                        style={({ pressed }) => [
                          styles.card,
                          active
                            ? {
                                borderColor: tokens.accent,
                                borderWidth: 2
                              }
                            : styles.cardInactive,
                          pressed && styles.cardPressed
                        ]}
                      >
                        <Image
                          source={COMPOSITION_GUIDE_DEMO_IMAGES[item.id]}
                          resizeMode="cover"
                          style={[
                            styles.cardImage,
                            (flipX || flipY) && {
                              transform: [
                                { scaleX: flipX ? -1 : 1 },
                                { scaleY: flipY ? -1 : 1 }
                              ]
                            }
                          ]}
                        />

                        <LinearGradient
                          colors={[
                            'rgba(0, 0, 0, 0.06)',
                            'rgba(0, 0, 0, 0.12)',
                            'rgba(6, 8, 12, 0.84)'
                          ]}
                          locations={[0, 0.54, 1]}
                          pointerEvents="none"
                          style={StyleSheet.absoluteFill}
                        />

                        <View pointerEvents="none" style={styles.svgOverlayWrap}>
                          <CompositionGuideThumbnail
                            overPhoto
                            guide={item.id}
                            variant={active ? variant : 0}
                            size={tileSize}
                            active={active}
                          />
                        </View>

                        {item.variantCount > 1 && active ? (
                          <View pointerEvents="none" style={styles.rotateCornerBadge}>
                            <ArrowsClockwise size={11} color={tokens.accent} weight="bold" />
                          </View>
                        ) : null}

                        <View pointerEvents="none" style={styles.labelWrap}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.cardLabel,
                              { color: active ? tokens.accent : '#FFFFFF' }
                            ]}
                          >
                            {item.label}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    paddingHorizontal: 14,
    zIndex: 35
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.28)'
  },
  panelShadow: {
    alignSelf: 'center',
    maxHeight: '100%',
    maxWidth: 384,
    width: '100%',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.48,
        shadowRadius: 24
      },
      default: {
        elevation: 8
      }
    })
  },
  panel: {
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderCurve: 'continuous',
    borderRadius: 24,
    borderWidth: 1,
    maxHeight: '100%',
    overflow: 'hidden'
  },
  glassScrim: {
    backgroundColor:
      Platform.OS === 'ios' ? 'rgba(8, 11, 17, 0.74)' : 'rgba(10, 13, 20, 0.92)'
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    paddingBottom: 8,
    paddingHorizontal: 14,
    paddingTop: 12
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
    minWidth: 0
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  headerHint: {
    color: 'rgba(255, 255, 255, 0.68)',
    fontSize: 11,
    fontWeight: '500'
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  actionPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    height: 28,
    justifyContent: 'center',
    paddingHorizontal: 9
  },
  offPillInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderColor: 'rgba(255, 255, 255, 0.18)'
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: '800'
  },
  closeBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28
  },
  categoryScroll: {
    flexGrow: 0
  },
  categoryRow: {
    gap: 6,
    paddingBottom: 10,
    paddingHorizontal: 14
  },
  categoryPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 26,
    paddingHorizontal: 11,
    paddingVertical: 3
  },
  categoryPillInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.14)'
  },
  categoryText: {
    fontSize: 11
  },
  headerDivider: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    height: 1
  },
  gridContent: {
    padding: 12
  },
  gridInner: {
    gap: GRID_GAP,
    width: '100%'
  },
  gridRow: {
    flexDirection: 'row',
    gap: GRID_GAP
  },
  card: {
    aspectRatio: 1,
    borderCurve: 'continuous',
    borderRadius: 13,
    flex: 1,
    overflow: 'hidden',
    position: 'relative'
  },
  cardInactive: {
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1
  },
  cardImage: {
    height: '100%',
    left: 0,
    position: 'absolute',
    top: 0,
    width: '100%'
  },
  cardSpacer: {
    flex: 1
  },
  svgOverlayWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center'
  },
  rotateCornerBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 10,
    borderWidth: 1,
    height: 20,
    justifyContent: 'center',
    position: 'absolute',
    right: 5,
    top: 5,
    width: 20
  },
  labelWrap: {
    bottom: 0,
    left: 0,
    paddingBottom: 5,
    paddingHorizontal: 5,
    position: 'absolute',
    right: 0
  },
  cardLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: -0.1,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3
  },
  pressed: {
    opacity: 0.78
  },
  cardPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.96 }]
  }
});
