import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StudioToast } from './src/components/v3/StudioToast';
import { AppNavigator } from './src/core/navigation/AppNavigator';
import { type LaunchPaywallSource } from './src/core/navigation/navigationTypes';
import { useStudioThemeStore, useV3Theme } from './src/core/store/studioThemeStore';
import { LoadingScreen } from './src/features/onboarding/LoadingScreen';
import { OnboardingScreen } from './src/features/onboarding/OnboardingScreen';
import { PaywallScreen } from './src/features/paywall/PaywallScreen';
import { prepareAdsTrackingForOnboarding } from './src/services/ads/mobileAds';
import { FirebaseSession } from './src/services/firebase/firebaseSession';
import { clearAiProcessingConsent } from './src/services/storage/aiProcessingConsentStorage';
import {
  clearOnboardingComplete,
  getOnboardingComplete,
  setOnboardingComplete
} from './src/services/storage/onboardingStorage';
import { TrackingManager } from './src/services/tracking/TrackingManager';
import { UserManager } from './src/services/user/UserManager';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen is already hidden (e.g. Fast Refresh).
});
if (typeof SplashScreen.setOptions === 'function') {
  SplashScreen.setOptions({ duration: 180, fade: true });
}

type AppGate = 'loading' | 'onboarding' | 'onboarding_paywall' | 'main';

function AppRootShell() {
  const { tokens, isDark } = useV3Theme();
  const [gate, setGate] = useState<AppGate>('loading');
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

    void useStudioThemeStore
      .getState()
      .hydrateStudioPrefs()
      .finally(() => {
        themeHydratedRef.current = true;
        tryHideNativeSplash();
      });

    return () => {
      clearTimeout(fallbackTimer);
    };
  }, [hideNativeSplash, tryHideNativeSplash]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      void TrackingManager.app.open();
      void useStudioThemeStore.getState().hydrateStudioPrefs();
      await new Promise<void>(resolve => {
        setTimeout(resolve, 1050);
      });
      if (cancelled) return;
      try {
        const [onboardingComplete] = await Promise.all([
          getOnboardingComplete(),
          useStudioThemeStore.getState().hydrateStudioPrefs(),
          FirebaseSession.ensureReady().catch(error => {
            console.warn('[FirebaseSession] bootstrap failed', error);
          }),
          UserManager.ensureReady().catch(error => {
            console.warn('[UserManager] bootstrap failed', error);
          })
        ]);
        if (!cancelled) {
          if (onboardingComplete) {
            setLaunchPaywallSource(UserManager.getState().isPremium ? null : 'app_open');
            void prepareAdsTrackingForOnboarding();
            setGate('main');
          } else {
            setGate('onboarding');
          }
        }
      } catch {
        if (!cancelled) {
          setGate('onboarding');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOnboardingDone = useCallback(async () => {
    if (!onboardingCompletedRef.current) {
      onboardingCompletedRef.current = true;
      void TrackingManager.onboarding.completed();
      await setOnboardingComplete();
      await prepareAdsTrackingForOnboarding();
    }

    if (UserManager.getState().isPremium) {
      setLaunchPaywallSource(null);
      setGate('main');
      return;
    }

    void TrackingManager.paywall.opened('onboarding', 'DirectStore');
    setLaunchPaywallSource(null);
    setGate('onboarding_paywall');
  }, []);

  const handleOnboardingPaywallDone = useCallback(() => {
    setLaunchPaywallSource(null);
    setGate('main');
    void UserManager.refresh();
  }, []);

  const handleResetFlow = useCallback(async () => {
    await Promise.all([clearOnboardingComplete(), clearAiProcessingConsent()]);
    onboardingCompletedRef.current = false;
    setLaunchPaywallSource(null);
    setGate('onboarding');
  }, []);

  return (
    <View style={[styles.shell, { backgroundColor: tokens.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {gate === 'onboarding' ? (
        <OnboardingScreen onDone={handleOnboardingDone} />
      ) : gate === 'onboarding_paywall' ? (
        <PaywallScreen
          paywallType="DirectStore"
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
