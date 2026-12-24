import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RatingPromptSheet } from './src/components/v3/RatingPromptSheet';
import { StudioToast } from './src/components/v3/StudioToast';
import { AppNavigator } from './src/core/navigation/AppNavigator';
import { type LaunchPaywallSource } from './src/core/navigation/navigationTypes';
import { V3_THEMES } from './src/constants/theme';
import { useStudioThemeStore, useV3Theme } from './src/core/store/studioThemeStore';
import { useLanguageStore } from './src/i18n';
import { LoadingScreen } from './src/features/onboarding/LoadingScreen';
import { OnboardingScreen } from './src/features/onboarding/OnboardingScreen';
import { ViewfinderOnboardingScreen } from './src/features/onboarding/ViewfinderOnboardingScreen';
import { PaywallScreen } from './src/features/paywall/PaywallScreen';
import {
  hydratePoseCatalogFromCache,
  refreshRemotePoseCatalog
} from './src/features/pose-collection/poseCollectionCatalog';
import { AdsManager } from './src/services/ads/AdsManager';
import { prepareAdsTrackingForOnboarding } from './src/services/ads/mobileAds';
import { FirebaseSession } from './src/services/firebase/firebaseSession';
import { RemoteConfigService } from './src/services/firebase/remoteConfigService';
import { PurchaseService } from './src/services/purchase/PurchaseService';
import { RatingManager } from './src/services/rating/RatingManager';
import { clearAiProcessingConsent } from './src/services/storage/aiProcessingConsentStorage';
import {
  clearOnboardingComplete,
  DEFAULT_ONBOARDING_VARIANT,
  getOnboardingComplete,
  type OnboardingVariant,
  resolveOnboardingVariant,
  setOnboardingComplete
} from './src/services/storage/onboardingStorage';
import {
  hydratePaywallDesignOverride,
  resolvePaywallDesignSync
} from './src/services/storage/paywallStorage';
import { PaywallDismissMethod, TrackingManager } from './src/services/tracking/TrackingManager';
import { UserManager } from './src/services/user/UserManager';
import { withTimeout } from './src/utils/async';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen is already hidden (e.g. Fast Refresh).
});
if (typeof SplashScreen.setOptions === 'function') {
  SplashScreen.setOptions({ duration: 180, fade: true });
}

const FIREBASE_BOOT_TIMEOUT_MS = 5_000;

type AppGate = 'loading' | 'onboarding' | 'onboarding_paywall' | 'main';

function AppRootShell() {
  const { tokens, isDark } = useV3Theme();
  const [gate, setGate] = useState<AppGate>('loading');
  const [onboardingVariant, setOnboardingVariant] = useState<OnboardingVariant>(
    DEFAULT_ONBOARDING_VARIANT
  );
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);
  const [launchPaywallSource, setLaunchPaywallSource] = useState<LaunchPaywallSource | null>(null);
  const onboardingCompletedRef = useRef(false);
  const splashLayoutReadyRef = useRef(false);
  const themeHydratedRef = useRef(false);
  const didHideNativeSplashRef = useRef(false);

  const hideNativeSplash = useCallback(() => {
    if (didHideNativeSplashRef.current) return;
    didHideNativeSplashRef.current = true;
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  const tryHideNativeSplash = useCallback(() => {
    if (splashLayoutReadyRef.current && themeHydratedRef.current) {
      hideNativeSplash();
    }
  }, [hideNativeSplash]);

  const handleSplashLayoutReady = useCallback(() => {
    splashLayoutReadyRef.current = true;
    tryHideNativeSplash();
  }, [tryHideNativeSplash]);

  const handleSplashExitComplete = useCallback(() => {
    setShowSplashOverlay(false);
  }, []);

  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      hideNativeSplash();
    }, 350);

    void Promise.all([
      useStudioThemeStore.getState().hydrateStudioPrefs(),
      useLanguageStore.getState().hydrateLanguagePref()
    ]).finally(() => {
      themeHydratedRef.current = true;
      tryHideNativeSplash();
    });

    return () => {
      clearTimeout(fallbackTimer);
    };
  }, [hideNativeSplash, tryHideNativeSplash]);

  useEffect(() => {
    RatingManager.setOnboardingActive(gate !== 'main');
  }, [gate]);

  useEffect(() => {
    if (gate === 'loading') {
      void TrackingManager.screen.view('splash');
    } else if (gate === 'onboarding') {
      void TrackingManager.screen.view('onboarding');
    } else if (gate === 'onboarding_paywall') {
      void TrackingManager.screen.view('paywall');
    }
  }, [gate]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        // Kick off Firebase Auth/AppCheck in the background; AI calls await it lazily.
        void withTimeout(FirebaseSession.ensureReady(), FIREBASE_BOOT_TIMEOUT_MS).catch(error => {
          console.warn('[FirebaseSession] bootstrap failed', error);
        });

        const [onboardingComplete] = await Promise.all([
          getOnboardingComplete(),
          new Promise<void>(resolve => {
            setTimeout(resolve, 650);
          }),
          RemoteConfigService.ensureReady()
            .catch(error => {
              console.warn('[RemoteConfig] bootstrap failed', error);
            })
            .then(() =>
              UserManager.ensureReady().catch(error => {
                console.warn('[UserManager] bootstrap failed', error);
              })
            ),
          hydratePoseCatalogFromCache().catch(() => {}),
          hydratePaywallDesignOverride().catch(() => {}),
          RatingManager.ensureHydrated().catch(error => {
            console.warn('[RatingManager] bootstrap failed', error);
          })
        ]);
        void refreshRemotePoseCatalog(false);
        if (!cancelled) {
          const resolvedVariant = await resolveOnboardingVariant(
            RemoteConfigService.getOnboardingVariant()
          );
          if (cancelled) return;
          setOnboardingVariant(resolvedVariant);
          const accessState = UserManager.getState();
          void TrackingManager.identity.setUserProperties({
            onboarding_status: onboardingComplete ? 'completed' : 'not_started'
          });
          void TrackingManager.session.ready({
            onboardingDone: onboardingComplete,
            isPremium: accessState.isPremium,
            billingReady: PurchaseService.isAvailable,
            freeCapturesUsed: accessState.aiCreditsUsed
          });
          if (!accessState.isPremium && Platform.OS === 'android') {
            PurchaseService.prewarmProducts(RemoteConfigService.getPaywallProductIds());
          }
          if (onboardingComplete) {
            setLaunchPaywallSource(accessState.isPremium ? null : 'app_open');
            void prepareAdsTrackingForOnboarding();
            setGate('main');
          } else {
            AdsManager.markOnboardingSession();
            setGate('onboarding');
          }
        }
      } catch {
        if (!cancelled) {
          void TrackingManager.identity.setUserProperties({
            onboarding_status: 'not_started'
          });
          AdsManager.markOnboardingSession();
          setGate('onboarding');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOnboardingDone = useCallback(
    async (
      reason: 'completed' | 'skipped' = 'completed',
      meta?: { stepsViewedCount: number; durationSec: number }
    ) => {
      if (!onboardingCompletedRef.current) {
        onboardingCompletedRef.current = true;
        if (reason === 'skipped') {
          void TrackingManager.identity.setUserProperties({ onboarding_status: 'skipped' });
        } else {
          void TrackingManager.onboarding.complete(
            meta?.stepsViewedCount ?? 3,
            meta?.durationSec ?? 0
          );
        }
        await setOnboardingComplete();
        await prepareAdsTrackingForOnboarding();
      }

      if (UserManager.getState().isPremium) {
        setLaunchPaywallSource(null);
        setGate('main');
        return;
      }

      setLaunchPaywallSource(null);
      setGate('onboarding_paywall');
    },
    []
  );

  const handleOnboardingPaywallDone = useCallback((dismissMethod?: PaywallDismissMethod) => {
    void TrackingManager.paywall.dismiss(dismissMethod ?? 'close_x');
    AdsManager.markPaywallDismissed();
    setLaunchPaywallSource(null);
    setGate('main');
    void UserManager.refresh({ force: true });
  }, []);

  const handleResetFlow = useCallback(async () => {
    await Promise.all([
      clearOnboardingComplete(),
      clearAiProcessingConsent(),
      RemoteConfigService.ensureReady({ forceFetch: __DEV__ }).catch(error => {
        console.warn('[RemoteConfig] refresh failed', error);
      })
    ]);
    const nextVariant = await resolveOnboardingVariant(RemoteConfigService.getOnboardingVariant());
    onboardingCompletedRef.current = false;
    setOnboardingVariant(nextVariant);
    AdsManager.markOnboardingSession();
    void TrackingManager.identity.setUserProperties({ onboarding_status: 'not_started' });
    setLaunchPaywallSource(null);
    setGate('onboarding');
  }, []);

  const isViewfinderOnboarding =
    gate === 'onboarding' && onboardingVariant !== 'classic';
  const isPaywallV2 =
    gate === 'onboarding_paywall' &&
    resolvePaywallDesignSync(RemoteConfigService.getPaywallDesign()) === 'v2';
  const shellBg = isPaywallV2
    ? '#090A09'
    : isViewfinderOnboarding
      ? isDark
        ? tokens.bg
        : V3_THEMES.gunmetal_cyan.bg
      : tokens.bg;

  return (
    <View style={[styles.shell, { backgroundColor: shellBg }]}>
      <StatusBar style={isViewfinderOnboarding || isPaywallV2 || isDark ? 'light' : 'dark'} />
      {gate === 'onboarding' ? (
        onboardingVariant === 'classic' ? (
          <OnboardingScreen onDone={handleOnboardingDone} />
        ) : (
          <ViewfinderOnboardingScreen
            motion={onboardingVariant === 'viewfinder_motion' || onboardingVariant === 'live_analysis'}
            liveAnalysis={onboardingVariant === 'live_analysis'}
            onDone={handleOnboardingDone}
          />
        )
      ) : gate === 'onboarding_paywall' ? (
        <PaywallScreen
          paywallType="DirectStore"
          paywallSource="onboarding"
          source="onboarding"
          onBack={handleOnboardingPaywallDone}
        />
      ) : gate === 'main' ? (
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          <AppNavigator
            launchPaywallSource={launchPaywallSource}
            onResetFlow={handleResetFlow}
          />
        </View>
      ) : null}
      {showSplashOverlay ? (
        <LoadingScreen
          onReady={handleSplashLayoutReady}
          exiting={gate !== 'loading'}
          onExitComplete={handleSplashExitComplete}
        />
      ) : null}
      <StudioToast />
      <RatingPromptSheet />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppRootShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  /** Single flex root so children with flex:1 get a bounded parent on iOS. */
  shell: {
    flex: 1
  },
  root: {
    flex: 1
  }
});
