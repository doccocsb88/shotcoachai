import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X } from 'phosphor-react-native';

import { IslandButton } from '../../../components/v3/IslandButton';
import { radius, spacing } from '../../../constants/theme';
import { useV3Theme } from '../../../core/store/studioThemeStore';
import { useI18n } from '../../../i18n';
import { PoseFraming } from '../../../models/pose';
import { PoseCollectionKind } from '../poseCollectionTypes';

export type CollectionKindFilter = 'all' | PoseCollectionKind;
export type FramingFilter = 'all' | PoseFraming;

export interface KindFilterOption {
  id: CollectionKindFilter;
  label: string;
}

export interface SceneFilterOption {
  id: string;
  label: string;
}

export interface FramingFilterOption {
  id: FramingFilter;
  label: string;
}

export const KIND_FILTERS: KindFilterOption[] = [
  { id: 'all', label: 'All Collections' },
  { id: 'travel', label: 'Travel' },
  { id: 'cafe', label: 'Café' },
  { id: 'night', label: 'Night' },
  { id: 'men', label: 'Men' },
  { id: 'seasonal', label: 'Seasonal' },
  { id: 'girl', label: 'Solo' },
  { id: 'couple', label: 'Couple' }
];

export const FRAMING_FILTERS: FramingFilterOption[] = [
  { id: 'all', label: 'All Framings' },
  { id: 'close_up', label: 'Close Up' },
  { id: 'half_body', label: 'Half Body' },
  { id: 'three_quarter', label: '3/4 Frame' },
  { id: 'full_body', label: 'Full Body' }
];

export function countActiveCollectionFilters(
  selectedKind: CollectionKindFilter,
  selectedScene: string,
  selectedFraming: FramingFilter = 'all'
): number {
  return (
    (selectedKind !== 'all' ? 1 : 0) +
    (selectedScene !== 'all' ? 1 : 0) +
    (selectedFraming !== 'all' ? 1 : 0)
  );
}

interface Props {
  visible: boolean;
  kindFilters?: KindFilterOption[];
  selectedKind: CollectionKindFilter;
  sceneFilters: SceneFilterOption[];
  selectedScene: string;
  selectedFraming?: FramingFilter;
  onClose: () => void;
  onSelectKind: (kind: CollectionKindFilter) => void;
  onSelectScene: (sceneId: string) => void;
  onSelectFraming?: (framing: FramingFilter) => void;
  onClearAll: () => void;
}

export function PoseCatalogFiltersSheet({
  visible,
  kindFilters = KIND_FILTERS,
  selectedKind,
  sceneFilters,
  selectedScene,
  selectedFraming = 'all',
  onClose,
  onSelectKind,
  onSelectScene,
  onSelectFraming,
  onClearAll
}: Props) {
  const { t } = useI18n();
  const { tokens } = useV3Theme();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(420)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const activeFilterCount = useMemo(
    () => countActiveCollectionFilters(selectedKind, selectedScene, selectedFraming),
    [selectedFraming, selectedKind, selectedScene]
  );

  const closeWithAnimation = useCallback(() => {
    Animated.timing(translateY, {
      duration: 180,
      toValue: 420,
      useNativeDriver: true
    }).start(() => onCloseRef.current());
  }, [translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          gestureState.dy > 8 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderMove: (_, gestureState) => {
          translateY.setValue(Math.max(0, gestureState.dy));
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 90 || gestureState.vy > 0.9) {
            closeWithAnimation();
            return;
          }
          Animated.spring(translateY, {
            damping: 18,
            stiffness: 180,
            toValue: 0,
            useNativeDriver: true
          }).start();
        }
      }),
    [closeWithAnimation, translateY]
  );

  useEffect(() => {
    if (!visible) return;
    translateY.setValue(420);
    Animated.spring(translateY, {
      damping: 20,
      stiffness: 180,
      toValue: 0,
      useNativeDriver: true
    }).start();
  }, [translateY, visible]);

  return (
    <Modal
      animationType="none"
      transparent
      visible={visible}
      onRequestClose={closeWithAnimation}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          accessibilityLabel="Close filters"
          accessibilityRole="button"
          onPress={closeWithAnimation}
          style={styles.backdrop}
        />
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.cardBorder,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
              transform: [{ translateY }]
            }
          ]}
        >
          <View {...panResponder.panHandlers} style={styles.dragArea}>
            <View style={[styles.handle, { backgroundColor: tokens.cardBorder }]} />
          </View>
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: tokens.text }]}>{t('poses.filterTitle')}</Text>
              <Text style={[styles.subtitle, { color: tokens.muted }]}>
                {activeFilterCount === 0 ? t('common.all') : `${activeFilterCount}`}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('poses.filterClearAll')}
                onPress={onClearAll}
                style={styles.clearButton}
              >
                <Text style={[styles.clearButtonText, { color: tokens.accentText }]}>
                  {t('poses.filterClearAll')}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                onPress={closeWithAnimation}
                style={[
                  styles.closeButton,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  }
                ]}
              >
                <X size={16} color={tokens.text} weight="bold" />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <Text style={[styles.sectionTitle, { color: tokens.text }]}>
              {t('poses.filterCategory')}
            </Text>
            <View style={styles.chipRow}>
              {kindFilters.map(filter => {
                const selected = filter.id === selectedKind;
                return (
                  <Pressable
                    key={filter.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => onSelectKind(filter.id)}
                    style={[
                      styles.chip,
                      selected
                        ? {
                            backgroundColor: tokens.accentSoft,
                            borderColor: tokens.accentBorder
                          }
                        : {
                            backgroundColor: tokens.chipBg,
                            borderColor: tokens.chipBorder
                          }
                    ]}
                  >
                    {selected ? (
                      <Check size={13} color={tokens.accentText} weight="bold" />
                    ) : null}
                    <Text
                      style={[
                        styles.chipLabel,
                        { color: selected ? tokens.accentText : tokens.muted }
                      ]}
                    >
                      {filter.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {onSelectFraming ? (
              <>
                <Text style={[styles.sectionTitle, { color: tokens.text }]}>
                  {t('poses.filterFraming')}
                </Text>
                <View style={styles.chipRow}>
                  {FRAMING_FILTERS.map(framing => {
                    const selected = framing.id === selectedFraming;
                    return (
                      <Pressable
                        key={framing.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => onSelectFraming(framing.id)}
                        style={[
                          styles.chip,
                          selected
                            ? {
                                backgroundColor: tokens.accentSoft,
                                borderColor: tokens.accentBorder
                              }
                            : {
                                backgroundColor: tokens.chipBg,
                                borderColor: tokens.chipBorder
                              }
                        ]}
                      >
                        {selected ? (
                          <Check size={13} color={tokens.accentText} weight="bold" />
                        ) : null}
                        <Text
                          style={[
                            styles.chipLabel,
                            { color: selected ? tokens.accentText : tokens.muted }
                          ]}
                        >
                          {framing.id === 'all'
                            ? t('poses.frameAll')
                            : framing.id === 'close_up'
                              ? t('poses.frameCloseUp')
                              : framing.id === 'half_body'
                                ? t('poses.frameHalfBody')
                                : framing.id === 'three_quarter'
                                  ? t('poses.frameThreeQuarter')
                                  : t('poses.frameFullBody')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            <Text style={[styles.sectionTitle, { color: tokens.text }]}>
              {t('poses.filterScene')}
            </Text>
            <View style={styles.chipRow}>
              {sceneFilters.map(scene => {
                const selected = scene.id === selectedScene;
                return (
                  <Pressable
                    key={scene.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => onSelectScene(scene.id)}
                    style={[
                      styles.chip,
                      selected
                        ? {
                            backgroundColor: tokens.accentSoft,
                            borderColor: tokens.accentBorder
                          }
                        : {
                            backgroundColor: tokens.chipBg,
                            borderColor: tokens.chipBorder
                          }
                    ]}
                  >
                    {selected ? (
                      <Check size={13} color={tokens.accentText} weight="bold" />
                    ) : null}
                    <Text
                      style={[
                        styles.chipLabel,
                        { color: selected ? tokens.accentText : tokens.muted }
                      ]}
                    >
                      {scene.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.footerWrap}>
            <IslandButton title={t('poses.filterApply')} onPress={closeWithAnimation} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 8, 12, 0.56)'
  },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    maxHeight: '76%'
  },
  dragArea: {
    alignItems: 'center',
    paddingTop: 10
  },
  handle: {
    borderRadius: radius.pill,
    height: 4,
    width: 40
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 8
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  title: {
    fontSize: 18,
    fontWeight: '800'
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 2
  },
  clearButton: {
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 10
  },
  clearButtonText: {
    fontSize: 13.5,
    fontWeight: '800'
  },
  closeButton: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  content: {
    paddingBottom: 12,
    paddingHorizontal: 18,
    paddingTop: 14
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 10
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  chip: {
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 14
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700'
  },
  footerWrap: {
    paddingHorizontal: 18,
    paddingTop: 8
  }
});
