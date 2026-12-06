import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StudioToast } from './src/components/v3/StudioToast';
import { AppNavigator } from './src/core/navigation/AppNavigator';
import { type LaunchPaywallSource } from './src/core/navigation/navigationTypes';
import { useStudioThemeStore, useV3Theme } from './src/core/store/studioThemeStore';
import { LoadingScreen } from './src/features/onboarding/LoadingScreen';
import { OnboardingScreen } from './src/features/onboarding/OnboardingScreen';
import { prepareAdsTrackingForOnboarding } from './src/services/ads/mobileAds';
import { FirebaseSession } from './src/services/firebase/firebaseSession';
import { getOnboardingComplete, setOnboardingComplete } from './src/services/storage/onboardingStorage';
import { TrackingManager } from './src/services/tracking/TrackingManager';
import { UserManager } from './src/services/user/UserManager';

type AppGate = 'loading' | 'onboarding' | 'main';

function AppRootShell() {
  const { tokens, isDark } = useV3Theme();
  const [gate, setGate] = useState<AppGate>('loading');
  const [launchPaywallSource, setLaunchPaywallSource] = useState<LaunchPaywallSource | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      void TrackingManager.app.open();
      void useStudioThemeStore.getState().hydrateStudioPrefs();
      await new Promise<void>(resolve => {
        setTimeout(resolve, 900);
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
    void TrackingManager.onboarding.completed();
    await setOnboardingComplete();
    await prepareAdsTrackingForOnboarding();
    setLaunchPaywallSource('onboarding');
    setGate('main');
  }, []);

  return (
    <View style={[styles.shell, { backgroundColor: tokens.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {gate === 'loading' ? (
        <LoadingScreen />
      ) : gate === 'onboarding' ? (
        <OnboardingScreen onDone={handleOnboardingDone} />
      ) : (
        <View style={[styles.root, { backgroundColor: tokens.bg }]}>
          <AppNavigator launchPaywallSource={launchPaywallSource} />
        </View>
      )}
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
