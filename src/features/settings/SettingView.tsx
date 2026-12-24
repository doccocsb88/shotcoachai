import { ReactNode, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowCounterClockwise,
  ArrowRight,
  ArrowsClockwise,
  Bug,
  CaretRight,
  Coins,
  CreditCard,
  Crown,
  EnvelopeSimple,
  FileText,
  GridNine,
  type Icon as PhosphorIcon,
  Palette,
  ShareNetwork,
  ShieldCheck,
  Star,
  Vibrate
} from 'phosphor-react-native';

import { StudioToast } from '../../components/v3/StudioToast';
import { SubHeader } from '../../components/v3/SubHeader';
import { SUPPORT_EMAIL, type LegalDocumentKey } from '../../constants/legal';
import {
  monoFont,
  V3_PALETTE_META,
  type V3PaletteId
} from '../../constants/theme';
import {
  type OpticalPrefKey,
  useV3Theme
} from '../../core/store/studioThemeStore';
import { toSafeActionMessage } from '../../services/errors/appError';
import { triggerControlHaptic } from '../camera/cameraHaptics';
import {
  type AppIconId,
  getAppIconOption
} from '../../services/app-icon/appIconCatalog';
import { AppIconService } from '../../services/app-icon/AppIconService';
import { AdsManager } from '../../services/ads/AdsManager';
import {
  isPrivacyOptionsRequired,
  openPrivacyOptionsForm,
  previewUmpConsentForDebug,
  refreshPrivacyOptionsRequired
} from '../../services/ads/mobileAds';
import {
  type PaywallDesignVariant,
  type PaywallRemoteConfig,
  RemoteConfigService
} from '../../services/firebase/remoteConfigService';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { PurchaseService } from '../../services/purchase/PurchaseService';
import { RatingManager } from '../../services/rating/RatingManager';
import { clearAiProcessingConsent } from '../../services/storage/aiProcessingConsentStorage';
import {
  clearOnboardingComplete,
  getOnboardingVariantOverride,
  type OnboardingVariant,
  setOnboardingVariantOverride
} from '../../services/storage/onboardingStorage';
import {
  getPaywallDesignOverride,
  setPaywallDesignOverride
} from '../../services/storage/paywallStorage';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { isDebugUsageEnvironment } from '../../services/user/usageLimits';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { useI18n, type LanguagePreference, type SupportedLocale } from '../../i18n';
import { AppIconPickerScreen } from './AppIconPickerScreen';

const APP_STORE_ID = '6773058480';
const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

export type LegalDocument = {
  title: string;
  documentKey: LegalDocumentKey;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  onOpenPaywall: (source?: 'settings_banner' | 'settings_row') => void;
  onOpenLegal: (document: LegalDocument) => void;
  onResetFlow?: () => void | Promise<void>;
  children?: ReactNode;
};

const PALETTE_IDS: V3PaletteId[] = [
  'obsidian_lime',
  'silver_cobalt',
  'pewter_crimson',
  'gunmetal_cyan',
  'carbon_emerald'
];

const OPTICAL_TOGGLES: Array<{
  key: OpticalPrefKey;
  titleKey: 'settings.prefGridTitle' | 'settings.prefHapticTitle';
  subtitleKey: 'settings.prefGridSub' | 'settings.prefHapticSub';
  icon: PhosphorIcon;
}> = [
  {
    key: 'prefGrid',
    titleKey: 'settings.prefGridTitle',
    subtitleKey: 'settings.prefGridSub',
    icon: GridNine
  },
  {
    key: 'prefHaptic',
    titleKey: 'settings.prefHapticTitle',
    subtitleKey: 'settings.prefHapticSub',
    icon: Vibrate
  }
];

const LANGUAGE_OPTIONS: Array<{
  id: LanguagePreference;
  labelKey: 'settings.languageAuto' | 'settings.languageEn' | 'settings.languageJa' | 'settings.languageKo';
}> = [
  { id: 'system', labelKey: 'settings.languageAuto' },
  { id: 'en', labelKey: 'settings.languageEn' },
  { id: 'ja', labelKey: 'settings.languageJa' },
  { id: 'ko', labelKey: 'settings.languageKo' }
];

function getThemeShortLabelKey(
  paletteId: V3PaletteId
):
  | 'settings.theme.obsidian_lime'
  | 'settings.theme.silver_cobalt'
  | 'settings.theme.pewter_crimson'
  | 'settings.theme.gunmetal_cyan'
  | 'settings.theme.carbon_emerald' {
  switch (paletteId) {
    case 'obsidian_lime':
      return 'settings.theme.obsidian_lime';
    case 'silver_cobalt':
      return 'settings.theme.silver_cobalt';
    case 'pewter_crimson':
      return 'settings.theme.pewter_crimson';
    case 'gunmetal_cyan':
      return 'settings.theme.gunmetal_cyan';
    case 'carbon_emerald':
      return 'settings.theme.carbon_emerald';
  }
}

function getSystemLocaleName(locale: SupportedLocale): string {
  switch (locale) {
    case 'ja':
      return '日本語';
    case 'ko':
      return '한국어';
    default:
      return 'English';
  }
}

export function SettingView({
  visible,
  onClose,
  onOpenPaywall,
  onOpenLegal,
  onResetFlow,
  children
}: Props) {
  const { t, preference, systemLocale, setLanguagePreference } = useI18n();
  const {
    palette,
    tokens,
    isDark,
    cardShadow,
    prefGrid,
    prefHaptic,
    setPalette,
    togglePref,
    showToast
  } = useV3Theme();
  const insets = useSafeAreaInsets();
  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const [appIconPickerOpen, setAppIconPickerOpen] = useState(false);
  const [activeIconId, setActiveIconId] = useState<AppIconId>('default');
  const [appIconSupported, setAppIconSupported] = useState(
    Platform.OS === 'ios' || Platform.OS === 'android'
  );
  const [onboardingOverride, setOnboardingOverride] = useState<OnboardingVariant | null>(null);
  const [paywallDesignOverride, setPaywallDesignOverrideState] =
    useState<PaywallDesignVariant | null>(null);
  const [remoteOnboardingVersion, setRemoteOnboardingVersion] = useState(() =>
    RemoteConfigService.getOnboardingVersion()
  );
  const [remotePaywallConfig, setRemotePaywallConfig] = useState<PaywallRemoteConfig>(() =>
    RemoteConfigService.getPaywallConfig()
  );
  const [showPrivacyOptions, setShowPrivacyOptions] = useState<boolean>(() =>
    isPrivacyOptionsRequired()
  );

  useEffect(() => {
    let mounted = true;
    const unsubscribe = UserManager.subscribe(setAccessState);
    if (visible) {
      setRemoteOnboardingVersion(RemoteConfigService.getOnboardingVersion());
      setRemotePaywallConfig(RemoteConfigService.getPaywallConfig());
      void Promise.all([
        AppIconService.isSupported(),
        AppIconService.getCurrentAppIcon(),
        getOnboardingVariantOverride(),
        getPaywallDesignOverride()
      ]).then(([supported, currentIcon, savedOverride, savedPaywallOverride]) => {
        if (!mounted) return;
        setAppIconSupported(supported);
        setActiveIconId(currentIcon);
        setOnboardingOverride(savedOverride);
        setPaywallDesignOverrideState(savedPaywallOverride);
      });
      void refreshPrivacyOptionsRequired().then(required => {
        if (mounted) {
          setShowPrivacyOptions(required);
        }
      });
    } else {
      setAppIconPickerOpen(false);
    }
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [visible]);

  const activeAppIcon = getAppIconOption(activeIconId);

  const prefValues: Record<OpticalPrefKey, boolean> = {
    prefGrid,
    prefHaptic
  };

  const openUrl = async (url: string, fallbackUrl?: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      if (fallbackUrl) {
        try {
          await Linking.openURL(fallbackUrl);
          return;
        } catch {
          // Show one user-facing failure after fallback fails too.
        }
      }
      Alert.alert(t('errors.openLinkTitle'), t('errors.openLinkBody'));
    }
  };

  const openSubscriptionManager = async () => {
    if (Platform.OS === 'ios') {
      try {
        await PurchaseService.manageSubscriptions();
        return;
      } catch {
        // Fall back to App Store URL
      }
    }

    const url =
      Platform.OS === 'ios'
        ? 'itms-apps://apps.apple.com/account/subscriptions'
        : 'https://play.google.com/store/account/subscriptions?package=co.q7labs.shotcoachai';
    await openUrl(url);
  };

  const openReview = async () => {
    await RatingManager.openManualReview();
  };

  const shareApp = async () => {
    const url =
      Platform.OS === 'ios'
        ? APP_STORE_URL
        : 'https://play.google.com/store/apps/details?id=co.q7labs.shotcoachai';
    await Share.share({
      message: t('settings.shareMessage', { url }),
      url
    });
  };

  const remainingAi = Math.max(0, accessState.aiCreditsLimit - accessState.aiCreditsUsed);
  const nonAiLimit =
    accessState.nonAiPoolMode === 'separate'
      ? accessState.nonAiFilmCreditsLimit + accessState.nonAiPoseCreditsLimit
      : accessState.nonAiCreditsLimit;
  const remainingNonAi = UserManager.remainingNonAiCredits();
  const adsSnapshot = AdsManager.getDebugSnapshot();
  const lockConfig = RemoteConfigService.getLockConfig();
  const showDebugSection = isDebugUsageEnvironment();
  const [restoringPurchases, setRestoringPurchases] = useState(false);

  const handleRestorePurchases = async () => {
    if (restoringPurchases) return;
    setRestoringPurchases(true);
    void TrackingManager.paywall.restoreStart();
    try {
      const result = await PurchaseService.restore();
      if (result.activeEntitlements.length > 0) {
        UserManager.applyEntitlements(result.activeEntitlements);
        await UserManager.refresh({ force: true });
        void TrackingManager.paywall.restoreResult('restored', {
          entitlementCount: result.activeEntitlements.length,
          activePlanId: UserManager.getState().activePlanId
        });
        showToast(t('settings.restoreSuccessToast'));
        Alert.alert(t('settings.restoreSuccessTitle'), t('settings.restoreSuccessBody'));
      } else {
        void TrackingManager.paywall.restoreResult('empty', { entitlementCount: 0 });
        Alert.alert(t('settings.restoreEmptyTitle'), t('settings.restoreEmptyBody'));
      }
    } catch (error) {
      void TrackingManager.paywall.restoreResult('failed', { error });
      Alert.alert(
        t('settings.restoreFailedTitle'),
        toSafeActionMessage(error, t('settings.restoreFailedBody'))
      );
    } finally {
      setRestoringPurchases(false);
    }
  };

  const handleResetCredits = async () => {
    try {
      await UserManager.resetCredits();
      showToast('Credits reset to full');
    } catch {
      Alert.alert('Reset failed', 'Could not reset credits right now.');
    }
  };

  const handleResetFlow = async () => {
    onClose();
    try {
      if (onResetFlow) {
        await onResetFlow();
      } else {
        await Promise.all([clearOnboardingComplete(), clearAiProcessingConsent()]);
      }
    } catch {
      Alert.alert('Reset failed', 'Could not reset onboarding flow.');
    }
  };

  const handleOpenPrivacyOptions = async () => {
    void TrackingManager.settings.action('privacy_options');
    try {
      await openPrivacyOptionsForm();
      setShowPrivacyOptions(isPrivacyOptionsRequired());
    } catch {
      Alert.alert(t('settings.privacyErrorTitle'), t('settings.privacyErrorBody'));
    }
  };

  const handlePreviewUmpConsent = (region: 'EEA' | 'REGULATED_US_STATE') => {
    onClose();
    setTimeout(() => {
      void previewUmpConsentForDebug(region)
        .then(info => {
          setShowPrivacyOptions(isPrivacyOptionsRequired());
          if (info) {
            showToast(`UMP ${region}: ${info.status}`);
          }
        })
        .catch(error => {
          Alert.alert(
            'UMP Debug Error',
            error instanceof Error ? error.message : String(error)
          );
        });
    }, 350);
  };

  const supportRows: Array<{
    key: string;
    label: string;
    icon: PhosphorIcon;
    accent?: boolean;
    onPress: () => void;
  }> = [
    {
      key: 'store',
      label: t('settings.rowStore'),
      icon: Crown,
      accent: true,
      onPress: () => {
        void TrackingManager.settings.action('store');
        onOpenPaywall('settings_row');
      }
    },
    {
      key: 'manage_sub',
      label: t('settings.rowManageSub'),
      icon: CreditCard,
      onPress: () => {
        void TrackingManager.settings.action('manage_subscription');
        void openSubscriptionManager();
      }
    },
    {
      key: 'restore',
      label: restoringPurchases ? t('settings.rowRestoring') : t('settings.rowRestore'),
      icon: ArrowCounterClockwise,
      onPress: () => {
        void handleRestorePurchases();
      }
    },
    {
      key: 'rate',
      label:
        Platform.OS === 'ios'
          ? t('settings.rowRateIos')
          : t('settings.rowRateAndroid'),
      icon: Star,
      onPress: () => {
        void TrackingManager.settings.action('review');
        void openReview();
      }
    },
    {
      key: 'share',
      label: t('settings.rowShare'),
      icon: ShareNetwork,
      onPress: () => {
        void TrackingManager.settings.action('share');
        void shareApp();
      }
    },
    {
      key: 'contact',
      label: t('settings.rowContact'),
      icon: EnvelopeSimple,
      onPress: () => {
        void TrackingManager.settings.action('contact');
        void openUrl(`mailto:${SUPPORT_EMAIL}`);
      }
    },
    ...(showPrivacyOptions
      ? [
          {
            key: 'privacy_options',
            label: t('settings.rowPrivacyOptions'),
            icon: ShieldCheck,
            onPress: () => {
              void handleOpenPrivacyOptions();
            }
          }
        ]
      : []),
    {
      key: 'privacy_policy',
      label: t('legal.privacyPolicy'),
      icon: ShieldCheck,
      onPress: () => {
        void TrackingManager.settings.action('privacy_policy');
        onOpenLegal({
          title: t('legal.privacyPolicy'),
          documentKey: 'privacyPolicy'
        });
      }
    },
    {
      key: 'terms_of_use',
      label: t('legal.termsOfUse'),
      icon: FileText,
      onPress: () => {
        void TrackingManager.settings.action('terms_of_use');
        onOpenLegal({
          title: t('legal.termsOfUse'),
          documentKey: 'termsOfUse'
        });
      }
    }
  ];

  return (
    <Modal
      animationType="slide"
      transparent={false}
      visible={visible}
      onRequestClose={() => {
        if (appIconPickerOpen) {
          setAppIconPickerOpen(false);
          return;
        }
        onClose();
      }}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        {appIconPickerOpen ? (
          <AppIconPickerScreen
            activeIconId={activeIconId}
            onSelectSuccess={nextId => {
              setActiveIconId(nextId);
            }}
            onBack={() => {
              setAppIconPickerOpen(false);
            }}
          />
        ) : (
          <>
            <SubHeader
              title={t('settings.title')}
              subtitle={t('settings.subtitle')}
              onBack={onClose}
            />

            <ScrollView
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: Math.max(insets.bottom, 16) + 28 }
              ]}
              showsVerticalScrollIndicator={false}
            >
          {/* Paywall V2-Matched ShotCoach PRO Banner */}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void TrackingManager.settings.action('store');
              onOpenPaywall('settings_banner');
            }}
            style={({ pressed }) => [
              styles.proBanner,
              {
                borderColor: isDark ? tokens.accentBorder : '#262926'
              },
              pressed && styles.pressedCard
            ]}
          >
            <View style={styles.proBannerTextCol}>
              <View style={styles.proBrandRow}>
                <Text style={styles.proBrandWord}>
                  ShotCoach<Text style={styles.proBrandDot}>.</Text>
                </Text>
                <View style={styles.proLimeBadge}>
                  <Text style={styles.proLimeBadgeText}>
                    {accessState.isPremium ? t('common.proActive') : t('common.pro')}
                  </Text>
                </View>
                {!accessState.isPremium ? (
                  <Text style={styles.proQuotaText}>
                    {t('settings.proQuota', { ai: remainingAi, nonAi: remainingNonAi })}
                  </Text>
                ) : null}
              </View>

              <Text style={styles.proBannerTitle}>
                {accessState.isPremium
                  ? t('settings.proBannerTitleActive')
                  : t('settings.proBannerTitleFree')}
              </Text>
              <Text style={styles.proBannerSub}>
                {t('settings.proBannerSub', { count: PHOTO_RECIPES.length })}
              </Text>
            </View>

            <View style={styles.proArrowCircle}>
              <ArrowRight size={15} color="#090A09" weight="bold" />
            </View>
          </Pressable>

          {/* Language Selector */}
          <View
            style={[
              styles.machinedCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              !isDark && cardShadow
            ]}
          >
            <View style={styles.finishHeader}>
              <Text style={[styles.cardSectionTitle, { color: tokens.text }]}>
                {t('settings.languageTitle')}
              </Text>
              {preference === 'system' ? (
                <Text style={[styles.liveSyncText, { color: tokens.muted }]}>
                  {t('settings.languageSystemSub', { lang: getSystemLocaleName(systemLocale) })}
                </Text>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              {LANGUAGE_OPTIONS.map(opt => {
                const active = preference === opt.id;
                const label = t(opt.labelKey);
                return (
                  <Pressable
                    key={opt.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    onPress={() => {
                      triggerControlHaptic(prefHaptic);
                      void setLanguagePreference(opt.id);
                      const resolvedName =
                        opt.id === 'system'
                          ? getSystemLocaleName(systemLocale)
                          : getSystemLocaleName(opt.id);
                      const toastMsg =
                        opt.id === 'ja'
                          ? '言語：日本語'
                          : opt.id === 'ko'
                            ? '언어: 한국어'
                            : opt.id === 'en'
                              ? 'Language: English'
                              : t('settings.languageToast', { lang: resolvedName });
                      showToast(toastMsg);
                    }}
                    style={({ pressed }) => [
                      {
                        flex: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                        minHeight: 38,
                        borderRadius: 12,
                        borderWidth: active ? 1.5 : 1,
                        paddingHorizontal: 6,
                        backgroundColor: active ? tokens.accentSoft : tokens.chipBg,
                        borderColor: active ? tokens.accent : tokens.chipBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 12,
                        fontWeight: active ? '800' : '600',
                        color: active ? tokens.accentText : tokens.text
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 5-THEME CAMERA BODY FINISH PICKER */}
          <View
            style={[
              styles.machinedCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              !isDark && cardShadow
            ]}
          >
            <View style={styles.finishHeader}>
              <View style={styles.finishHeaderTitleRow}>
                <Palette size={15} color={tokens.accentText} weight="bold" />
                <Text style={[styles.cardSectionTitle, { color: tokens.text }]}>
                  {t('settings.finishTitle')}
                </Text>
              </View>
              <Text style={[styles.liveSyncText, { color: tokens.accentText }]}>
                {t('settings.finishLiveSync')}
              </Text>
            </View>

            <View style={styles.finishGrid}>
              {PALETTE_IDS.map(pid => {
                const p = V3_PALETTE_META[pid];
                const active = palette === pid;
                const shortLabel = t(getThemeShortLabelKey(pid));
                return (
                  <Pressable
                    key={pid}
                    accessibilityRole="radio"
                    accessibilityLabel={p.name}
                    accessibilityState={{ checked: active }}
                    onPress={() => {
                      void setPalette(pid);
                      void TrackingManager.settings.themeChanged(pid);
                      showToast(t('settings.finishToast', { name: shortLabel }));
                    }}
                    style={({ pressed }) => [
                      styles.finishOption,
                      pressed && styles.pressed
                    ]}
                  >
                    <View
                      style={[
                        styles.finishSwatchBox,
                        {
                          backgroundColor: p.swatchBg,
                          borderColor: active ? tokens.accent : tokens.cardBorder,
                          borderWidth: active ? 2 : 1
                        }
                      ]}
                    >
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: p.accent }
                        ]}
                      />
                    </View>

                    <Text
                      numberOfLines={1}
                      style={[
                        styles.finishOptionLabel,
                        {
                          color: active ? tokens.accentText : tokens.muted,
                          fontWeight: active ? '800' : '600'
                        }
                      ]}
                    >
                      {shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* App Icon Switcher Entry */}
          {appIconSupported ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void TrackingManager.settings.action('app_icon');
                void TrackingManager.screen.view('app_icon_picker');
                setAppIconPickerOpen(true);
              }}
              style={({ pressed }) => [
                styles.machinedListCard,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow,
                pressed && styles.pressedCard
              ]}
            >
              <View style={styles.appIconRow}>
                <View
                  style={[
                    styles.appIconThumbWrap,
                    { borderColor: tokens.cardBorder }
                  ]}
                >
                  <Image
                    source={activeAppIcon.preview}
                    style={styles.appIconThumbImg}
                  />
                </View>

                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    {t('settings.appIcon')}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.rowSubtitle, { color: tokens.muted }]}
                  >
                    {t(`appIcon.item.${activeAppIcon.id}.title` as const)}
                  </Text>
                </View>

                <CaretRight size={15} color={tokens.muted} weight="bold" />
              </View>
            </Pressable>
          ) : null}

          {/* Optical Viewfinder Toggles */}
          <View
            style={[
              styles.machinedListCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              cardShadow
            ]}
          >
            {OPTICAL_TOGGLES.map((item, idx) => {
              const checked = prefValues[item.key];
              const isLast = idx === OPTICAL_TOGGLES.length - 1;
              const IconComponent = item.icon;
              const title = t(item.titleKey);
              const subtitle = t(item.subtitleKey);
              return (
                <View
                  key={item.key}
                  style={[
                    styles.toggleRow,
                    !isLast && {
                      borderBottomColor: tokens.cardBorder,
                      borderBottomWidth: StyleSheet.hairlineWidth
                    }
                  ]}
                >
                  <View
                    style={[
                      styles.optionIconWrap,
                      checked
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
                    <IconComponent
                      size={17}
                      color={checked ? tokens.accentText : tokens.muted}
                      weight="duotone"
                    />
                  </View>

                  <View style={styles.toggleTextCol}>
                    <Text style={[styles.rowTitle, { color: tokens.text }]}>
                      {title}
                    </Text>
                    <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                      {subtitle}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="switch"
                    accessibilityLabel={title}
                    accessibilityState={{ checked }}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    onPress={() => {
                      triggerControlHaptic(prefValues.prefHaptic);
                      void togglePref(item.key);
                      void TrackingManager.settings.prefToggled(item.key, !checked);
                    }}
                    style={[
                      styles.switchTrack,
                      checked
                        ? {
                            backgroundColor: tokens.accent,
                            borderColor: tokens.accent,
                            justifyContent: 'flex-end'
                          }
                        : {
                            backgroundColor: tokens.chipBg,
                            borderColor: tokens.chipBorder,
                            justifyContent: 'flex-start'
                          }
                    ]}
                  >
                    <View style={styles.switchThumb} />
                  </Pressable>
                </View>
              );
            })}
          </View>

          {/* Support & Legal */}
          <View
            style={[
              styles.machinedListCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              cardShadow
            ]}
          >
            {supportRows.map((row, idx) => {
              const isLast = idx === supportRows.length - 1;
              const IconComponent = row.icon;
              return (
                <Pressable
                  key={row.key}
                  accessibilityRole="button"
                  onPress={row.onPress}
                  style={({ pressed }) => [
                    styles.supportRow,
                    !isLast && {
                      borderBottomColor: tokens.cardBorder,
                      borderBottomWidth: StyleSheet.hairlineWidth
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <View
                    style={[
                      styles.optionIconWrap,
                      row.accent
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
                    <IconComponent
                      size={17}
                      color={row.accent ? tokens.accentText : tokens.text}
                      weight="duotone"
                    />
                  </View>
                  <Text style={[styles.supportRowText, { color: tokens.text }]}>
                    {row.label}
                  </Text>
                  <CaretRight size={15} color={tokens.muted} weight="bold" />
                </Pressable>
              );
            })}
          </View>

          {/* Debug Tools (DEV / Simulator / Emulator only) */}
          {showDebugSection ? (
            <View
              style={[
                styles.machinedListCard,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow
              ]}
            >
              <View
                style={[
                  styles.debugHeaderRow,
                  {
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth
                  }
                ]}
              >
                <View style={styles.debugHeaderTitleRow}>
                  <Bug size={15} color={tokens.accentText} weight="bold" />
                  <Text style={[styles.cardSectionTitle, { color: tokens.text }]}>
                    Debug Tools
                  </Text>
                </View>

                <View
                  style={[
                    styles.debugDevPill,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  ]}
                >
                  <Text style={[styles.debugDevPillText, { color: tokens.accentText }]}>
                    DEV ONLY
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void handleResetCredits();
                }}
                style={({ pressed }) => [
                  styles.toggleRow,
                  {
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth
                  },
                  pressed && styles.pressed
                ]}
              >
                <View
                  style={[
                    styles.optionIconWrap,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <Coins size={17} color={tokens.text} weight="duotone" />
                </View>

                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    Reset Credits
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    {`AI ${remainingAi}/${accessState.aiCreditsLimit} (${accessState.aiResetPeriod}) · Studio ${remainingNonAi}/${nonAiLimit} (${accessState.nonAiResetPeriod})`}
                  </Text>
                </View>

                <View
                  style={[
                    styles.debugActionPill,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  ]}
                >
                  <ArrowCounterClockwise
                    size={12}
                    color={tokens.accentText}
                    weight="bold"
                  />
                  <Text style={[styles.debugActionText, { color: tokens.accentText }]}>
                    Reset
                  </Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void RemoteConfigService.ensureReady({ forceFetch: true })
                    .then(() => UserManager.refresh({ force: true }))
                    .then(() => {
                      setRemoteOnboardingVersion(RemoteConfigService.getOnboardingVersion());
                      setRemotePaywallConfig(RemoteConfigService.getPaywallConfig());
                      showToast('Remote Config refreshed');
                    });
                }}
                style={({ pressed }) => [
                  styles.toggleRow,
                  {
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth
                  },
                  pressed && styles.pressed
                ]}
              >
                <View
                  style={[
                    styles.optionIconWrap,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <ArrowsClockwise size={17} color={tokens.text} weight="duotone" />
                </View>

                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    Ads &amp; Lock Remote Config
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    {`Ads: ${adsSnapshot.enabled ? 'ON' : 'OFF'} · ${adsSnapshot.enabledPlacementCount}/${adsSnapshot.totalPlacementCount} placements · ${adsSnapshot.sessionShowCount}/${adsSnapshot.maxPerSession || '∞'} shown · ${adsSnapshot.cooldownSec}s | Lock: ${lockConfig.nonAi.poolMode}/${lockConfig.nonAi.film.mode}/${lockConfig.nonAi.pose.mode}`}
                  </Text>
                </View>

                <View
                  style={[
                    styles.debugActionPill,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <Text style={[styles.debugActionText, { color: tokens.text }]}>
                    Sync
                  </Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  RatingManager.previewPromptForDebug();
                }}
                style={({ pressed }) => [
                  styles.toggleRow,
                  {
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth
                  },
                  pressed && styles.pressed
                ]}
              >
                <View
                  style={[
                    styles.optionIconWrap,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <Star size={17} color={tokens.text} weight="duotone" />
                </View>

                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    Preview Rating Sheet
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    Show Option A Optical Delight rating prompt immediately
                  </Text>
                </View>

                <View
                  style={[
                    styles.debugActionPill,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  ]}
                >
                  <Text style={[styles.debugActionText, { color: tokens.accentText }]}>
                    Preview
                  </Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void RatingManager.resetStateForDebug().then(() => {
                    showToast('Rating state & cooldown reset');
                  });
                }}
                style={({ pressed }) => [
                  styles.toggleRow,
                  {
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth
                  },
                  pressed && styles.pressed
                ]}
              >
                <View
                  style={[
                    styles.optionIconWrap,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <ArrowCounterClockwise size={17} color={tokens.text} weight="duotone" />
                </View>

                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    Reset Rating Cooldown
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    Clear save counts, dismiss cooldown &amp; session gate
                  </Text>
                </View>

                <View
                  style={[
                    styles.debugActionPill,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <ArrowCounterClockwise size={12} color={tokens.text} weight="bold" />
                  <Text style={[styles.debugActionText, { color: tokens.text }]}>
                    Reset
                  </Text>
                </View>
              </Pressable>

              <View
                style={[
                  styles.toggleRow,
                  {
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth
                  }
                ]}
              >
                <View style={{ gap: 2 }}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    Onboarding Flow
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    {`Remote onboarding_version = ${remoteOnboardingVersion} (${{ 1: 'Classic', 2: 'B-03', 3: 'V3 Motion', 4: 'V4 Live Analysis' }[remoteOnboardingVersion]})`}
                  </Text>
                </View>

                <View style={[styles.debugSegmentRow, { flexWrap: 'wrap' }]}>
                  {(
                    [
                      { id: null, label: 'Remote', toast: 'Onboarding: Remote Config' },
                      { id: 'live_analysis', label: 'V4', toast: 'Onboarding: V4 Live Analysis' },
                      { id: 'viewfinder_motion', label: 'V3', toast: 'Onboarding: V3 Motion' },
                      { id: 'viewfinder_b03', label: 'B-03', toast: 'Onboarding: B-03 Viewfinder' },
                      { id: 'classic', label: 'Classic', toast: 'Onboarding: Classic' }
                    ] as const
                  ).map(option => {
                    const active = onboardingOverride === option.id;
                    return (
                      <Pressable
                        key={option.label}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        onPress={() => {
                          setOnboardingOverride(option.id);
                          void setOnboardingVariantOverride(option.id);
                          showToast(option.toast);
                        }}
                        style={({ pressed }) => [
                          styles.debugActionPill,
                          active
                            ? {
                                backgroundColor: tokens.accentSoft,
                                borderColor: tokens.accentBorder
                              }
                            : {
                                backgroundColor: tokens.chipBg,
                                borderColor: tokens.chipBorder
                              },
                          pressed && styles.pressed
                        ]}
                      >
                        <Text
                          style={[
                            styles.debugActionText,
                            { color: active ? tokens.accentText : tokens.muted }
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View
                style={[
                  styles.toggleRow,
                  {
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    gap: 8
                  }
                ]}
              >
                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    Paywall Plans
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    {`Remote paywall_configV2 = ${remotePaywallConfig.name} (${remotePaywallConfig.design.toUpperCase()} · ${remotePaywallConfig.items.join(', ')})`}
                  </Text>
                </View>

                <View style={[styles.debugSegmentRow, { flexWrap: 'wrap' }]}>
                  {(
                    [
                      { id: null, label: 'Remote', toast: 'Paywall: Remote Config' },
                      { id: 'v2', label: 'V2', toast: 'Paywall: V2 Cinematic Dark' },
                      { id: 'v1', label: 'V1', toast: 'Paywall: V1 Classic' }
                    ] as const
                  ).map(option => {
                    const active = paywallDesignOverride === option.id;
                    return (
                      <Pressable
                        key={option.label}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        onPress={() => {
                          setPaywallDesignOverrideState(option.id);
                          void setPaywallDesignOverride(option.id);
                          showToast(option.toast);
                        }}
                        style={({ pressed }) => [
                          styles.debugActionPill,
                          active
                            ? {
                                backgroundColor: tokens.accentSoft,
                                borderColor: tokens.accentBorder
                              }
                            : {
                                backgroundColor: tokens.chipBg,
                                borderColor: tokens.chipBorder
                              },
                          pressed && styles.pressed
                        ]}
                      >
                        <Text
                          style={[
                            styles.debugActionText,
                            { color: active ? tokens.accentText : tokens.muted }
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Preview Paywall"
                    onPress={() => {
                      onOpenPaywall('settings_row');
                    }}
                    style={({ pressed }) => [
                      styles.debugActionPill,
                      {
                        backgroundColor: tokens.chipBg,
                        borderColor: tokens.chipBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={[styles.debugActionText, { color: tokens.text }]}>
                      Preview
                    </Text>
                  </Pressable>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void handleResetFlow();
                }}
                style={({ pressed }) => [
                  styles.toggleRow,
                  {
                    borderBottomColor: tokens.cardBorder,
                    borderBottomWidth: StyleSheet.hairlineWidth
                  },
                  pressed && styles.pressed
                ]}
              >
                <View
                  style={[
                    styles.optionIconWrap,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <ArrowsClockwise size={17} color={tokens.text} weight="duotone" />
                </View>

                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    Reset Flow
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    Clear onboarding &amp; AI consent, restart from Step 1
                  </Text>
                </View>

                <View
                  style={[
                    styles.debugActionPill,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <ArrowCounterClockwise size={12} color={tokens.text} weight="bold" />
                  <Text style={[styles.debugActionText, { color: tokens.text }]}>
                    Restart
                  </Text>
                </View>
              </Pressable>

              <View style={styles.toggleRow}>
                <View
                  style={[
                    styles.optionIconWrap,
                    {
                      backgroundColor: tokens.chipBg,
                      borderColor: tokens.chipBorder
                    }
                  ]}
                >
                  <ShieldCheck size={17} color={tokens.text} weight="duotone" />
                </View>

                <View style={styles.toggleTextCol}>
                  <Text style={[styles.rowTitle, { color: tokens.text }]}>
                    UMP Consent Popup
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: tokens.muted }]}>
                    Reset UMP &amp; show GDPR (EEA) or US form
                  </Text>
                </View>

                <View style={styles.debugSegmentRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      handlePreviewUmpConsent('EEA');
                    }}
                    style={({ pressed }) => [
                      styles.debugActionPill,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accentBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={[styles.debugActionText, { color: tokens.accentText }]}>
                      GDPR
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      handlePreviewUmpConsent('REGULATED_US_STATE');
                    }}
                    style={({ pressed }) => [
                      styles.debugActionPill,
                      {
                        backgroundColor: tokens.chipBg,
                        borderColor: tokens.chipBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={[styles.debugActionText, { color: tokens.text }]}>
                      US
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
            </ScrollView>
          </>
        )}

        <StudioToast />
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  scrollContent: {
    gap: 16,
    paddingBottom: 40,
    paddingHorizontal: 16,
    paddingTop: 4
  },
  proBanner: {
    alignItems: 'center',
    backgroundColor: '#111411',
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    padding: 15
  },
  proBannerTextCol: {
    flex: 1,
    minWidth: 0
  },
  proBrandRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7
  },
  proBrandWord: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.4
  },
  proBrandDot: {
    color: '#C6FF3D'
  },
  proLimeBadge: {
    backgroundColor: '#C6FF3D',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  proLimeBadgeText: {
    color: '#090A09',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800'
  },
  proQuotaText: {
    color: 'rgba(255, 255, 255, 0.68)',
    fontFamily: monoFont,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '700'
  },
  proBannerTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 7
  },
  proBannerSub: {
    color: 'rgba(255, 255, 255, 0.74)',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2
  },
  proArrowCircle: {
    alignItems: 'center',
    backgroundColor: '#C6FF3D',
    borderRadius: 17,
    height: 34,
    justifyContent: 'center',
    width: 34
  },
  machinedCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    padding: 14
  },
  finishHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  finishHeaderTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7
  },
  cardSectionTitle: {
    fontSize: 13,
    fontWeight: '800'
  },
  liveSyncText: {
    fontFamily: monoFont,
    fontSize: 11.5,
    fontWeight: '700'
  },
  finishGrid: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between'
  },
  finishOption: {
    alignItems: 'center',
    flex: 1,
    gap: 6,
    minHeight: 44
  },
  finishSwatchBox: {
    alignItems: 'center',
    aspectRatio: 1,
    borderCurve: 'continuous',
    borderRadius: 16,
    justifyContent: 'center',
    maxWidth: 48,
    width: '100%'
  },
  swatchDot: {
    borderRadius: 10,
    height: 18,
    width: 18
  },
  finishOptionLabel: {
    fontSize: 11,
    textAlign: 'center'
  },
  machinedListCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden'
  },
  appIconRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  appIconThumbWrap: {
    borderCurve: 'continuous',
    borderRadius: 11,
    borderWidth: 1,
    height: 44,
    overflow: 'hidden',
    width: 44
  },
  appIconThumbImg: {
    height: '100%',
    width: '100%'
  },
  optionIconWrap: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 10,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    width: 34
  },
  toggleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13
  },
  toggleTextCol: {
    flex: 1,
    gap: 2
  },
  rowTitle: {
    fontSize: 13,
    fontWeight: '800'
  },
  rowSubtitle: {
    fontSize: 12,
    lineHeight: 16
  },
  switchTrack: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    height: 26,
    paddingHorizontal: 2,
    width: 46
  },
  switchThumb: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    height: 20,
    width: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2
  },
  supportRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  supportRowText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700'
  },
  debugHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  debugHeaderTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7
  },
  debugDevPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  debugDevPillText: {
    fontFamily: monoFont,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  debugActionPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  debugActionText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800'
  },
  debugSegmentRow: {
    flexDirection: 'row',
    gap: 6
  },
  pressed: {
    opacity: 0.72
  },
  pressedCard: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }]
  }
});
