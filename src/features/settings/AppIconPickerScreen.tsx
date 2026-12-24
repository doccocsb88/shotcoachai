import { useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { CheckCircle } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OpticalApertureSpinner } from '../../components/common/OpticalApertureSpinner';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import {
  APP_ICON_CATALOG,
  type AppIconCategory,
  type AppIconId,
  type AppIconOption,
  getAppIconOption
} from '../../services/app-icon/appIconCatalog';
import { AppIconService } from '../../services/app-icon/AppIconService';
import { toSafeActionMessage } from '../../services/errors/appError';
import { useI18n } from '../../i18n';
import { TrackingManager } from '../../services/tracking/TrackingManager';

interface Props {
  activeIconId: AppIconId;
  onSelectSuccess: (nextIconId: AppIconId) => void;
  onBack: () => void;
}

const ICON_SECTIONS: Array<{
  category: AppIconCategory;
  title: string;
  subtitle: string;
}> = [
  {
    category: 'pose_coach',
    title: 'Pose & Live Coach',
    subtitle: 'Framing guides & silhouette viewfinders'
  },
  {
    category: 'optical',
    title: 'Optical Hardware',
    subtitle: 'Machined lens & Liquid Glass apertures'
  }
];

export function AppIconPickerScreen({
  activeIconId,
  onSelectSuccess,
  onBack
}: Props) {
  const { t } = useI18n();
  const { tokens, cardShadow, showToast } = useV3Theme();
  const insets = useSafeAreaInsets();
  const [switchingId, setSwitchingId] = useState<AppIconId | null>(null);

  const activeOption = getAppIconOption(activeIconId);
  const nativeReady = AppIconService.hasNativeModule();

  const getLocalizedIconCopy = (id: AppIconId) => ({
    title: t(`appIcon.item.${id}.title` as const),
    subtitle: t(`appIcon.item.${id}.sub` as const)
  });

  const activeCopy = getLocalizedIconCopy(activeOption.id);

  const handleSelectIcon = async (option: AppIconOption) => {
    if (switchingId || option.id === activeIconId) {
      return;
    }

    setSwitchingId(option.id);
    try {
      const applied = await AppIconService.setAppIcon(option.id);
      void TrackingManager.settings.appIconChanged(applied);
      onSelectSuccess(applied);
      showToast(t('appIcon.toast', { title: getLocalizedIconCopy(option.id).title }));
    } catch (error) {
      Alert.alert(
        t('appIcon.failTitle'),
        toSafeActionMessage(error, t('appIcon.failBody'))
      );
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: tokens.bg }]}>
      <SubHeader
        title={t('appIcon.title')}
        subtitle={t('appIcon.subtitle')}
        onBack={() => {
          void TrackingManager.screen.view('settings');
          onBack();
        }}
        backDisabled={switchingId !== null}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 }
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Active Icon Hero Card */}
        <DoubleBezel coreStyle={styles.heroCore}>
          <View
            style={[
              styles.heroPreviewWrap,
              {
                borderColor: tokens.cardBorder
              },
              cardShadow
            ]}
          >
            <Image source={activeOption.preview} style={styles.heroPreviewImg} />
          </View>

          <View style={styles.heroTextCol}>
            <View
              style={[
                styles.activePill,
                {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accentBorder
                }
              ]}
            >
              <Text style={[styles.activePillText, { color: tokens.accentText }]}>
                {t('appIcon.activeBadge')}
              </Text>
            </View>

            <Text numberOfLines={1} style={[styles.heroTitle, { color: tokens.text }]}>
              {activeCopy.title}
            </Text>
            <Text numberOfLines={2} style={[styles.heroSubtitle, { color: tokens.muted }]}>
              {activeCopy.subtitle}
            </Text>
            <Text style={[styles.heroCategory, { color: tokens.tertiary }]}>
              {activeOption.category === 'pose_coach'
                ? t('appIcon.sectionPoseTitle')
                : t('appIcon.sectionOpticalTitle')}
            </Text>
          </View>
        </DoubleBezel>

        {!nativeReady ? (
          <View
            style={[
              styles.nativeNoticeCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.accentBorder
              },
              cardShadow
            ]}
          >
            <Text style={[styles.nativeNoticeTitle, { color: tokens.accentText }]}>
              {t('appIcon.heroActiveLabel')}
            </Text>
            <Text style={[styles.nativeNoticeText, { color: tokens.muted }]}>
              {t('appIcon.simulatorNotice')}
            </Text>
          </View>
        ) : null}

        {/* Curated Icon Grid Sections */}
        {ICON_SECTIONS.map(section => {
          const items = APP_ICON_CATALOG.filter(
            item => item.category === section.category
          );
          return (
            <View key={section.category} style={styles.sectionBlock}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: tokens.text }]}>
                  {section.category === 'pose_coach'
                    ? t('appIcon.sectionPoseTitle')
                    : t('appIcon.sectionOpticalTitle')}
                </Text>
                <Text style={[styles.sectionSubtitle, { color: tokens.muted }]}>
                  {section.category === 'pose_coach'
                    ? t('appIcon.sectionPoseSub')
                    : t('appIcon.sectionOpticalSub')}
                </Text>
              </View>

              <View style={styles.grid}>
                {items.map(item => {
                  const isActive = item.id === activeIconId;
                  const isSwitching = switchingId === item.id;
                  const itemCopy = getLocalizedIconCopy(item.id);
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isActive, busy: isSwitching }}
                      disabled={switchingId !== null}
                      onPress={() => {
                        void handleSelectIcon(item);
                      }}
                      style={({ pressed }) => [
                        styles.gridCard,
                        {
                          backgroundColor: isActive ? tokens.accentSoft : tokens.card,
                          borderColor: isActive ? tokens.accent : tokens.cardBorder
                        },
                        !isActive && cardShadow,
                        pressed && switchingId === null && styles.pressed
                      ]}
                    >
                      <View style={styles.cardTopRow}>
                        <View
                          style={[
                            styles.cardPreviewWrap,
                            { borderColor: tokens.cardBorder }
                          ]}
                        >
                          <Image source={item.preview} style={styles.cardPreviewImg} />
                        </View>

                        <View style={styles.cardStatusCol}>
                          {isSwitching ? (
                            <OpticalApertureSpinner
                              size={22}
                              color={tokens.accent}
                              showOuterRing={false}
                            />
                          ) : isActive ? (
                            <CheckCircle
                              size={20}
                              color={tokens.accent}
                              weight="fill"
                            />
                          ) : item.isDefault ? (
                            <View
                              style={[
                                styles.defaultBadge,
                                {
                                  backgroundColor: tokens.chipBg,
                                  borderColor: tokens.chipBorder
                                }
                              ]}
                            >
                              <Text
                                style={[
                                  styles.defaultBadgeText,
                                  { color: tokens.muted }
                                ]}
                              >
                                {t('appIcon.defaultBadge')}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.cardTextBlock}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.cardTitle,
                            { color: isActive ? tokens.accentText : tokens.text }
                          ]}
                        >
                          {itemCopy.title}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={[styles.cardSubtitle, { color: tokens.muted }]}
                        >
                          {itemCopy.subtitle}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}

        <Text style={[styles.footerNote, { color: tokens.tertiary }]}>
          {Platform.OS === 'ios'
            ? t('appIcon.footnoteIos')
            : t('appIcon.footnoteAndroid')}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  scrollContent: {
    gap: 18,
    paddingBottom: 40,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  heroCore: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    padding: 14
  },
  heroPreviewWrap: {
    borderCurve: 'continuous',
    borderRadius: 17,
    borderWidth: 1,
    height: 72,
    overflow: 'hidden',
    width: 72
  },
  heroPreviewImg: {
    height: '100%',
    width: '100%'
  },
  heroTextCol: {
    flex: 1,
    gap: 3,
    minWidth: 0
  },
  activePill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  activePillText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.25,
    marginTop: 2
  },
  heroSubtitle: {
    fontSize: 12.5,
    lineHeight: 17
  },
  heroCategory: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginTop: 2
  },
  nativeNoticeCard: {
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  nativeNoticeTitle: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  nativeNoticeText: {
    fontSize: 12,
    lineHeight: 16.5
  },
  sectionBlock: {
    gap: 10
  },
  sectionHeader: {
    gap: 2,
    paddingHorizontal: 2
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  sectionSubtitle: {
    fontSize: 12
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  gridCard: {
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1.5,
    gap: 12,
    padding: 12,
    width: '48.4%'
  },
  cardTopRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  cardPreviewWrap: {
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    height: 68,
    overflow: 'hidden',
    width: 68
  },
  cardPreviewImg: {
    height: '100%',
    width: '100%'
  },
  cardStatusCol: {
    alignItems: 'flex-end',
    minHeight: 22
  },
  defaultBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  defaultBadgeText: {
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '700'
  },
  cardTextBlock: {
    gap: 3
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.15
  },
  cardSubtitle: {
    fontSize: 11.5,
    lineHeight: 15.5
  },
  footerNote: {
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 6,
    textAlign: 'center'
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.975 }]
  }
});
