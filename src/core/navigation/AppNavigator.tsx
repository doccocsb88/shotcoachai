import { useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { NavigationContainer, type NavigationState } from '@react-navigation/native';
import { enableScreens } from 'react-native-screens';

import { AppWebView } from '../../components/common/AppWebView';
import { useForcePortraitOverlay } from '../../features/camera/useCameraScreenOrientation';
import { PaywallScreen } from '../../features/paywall/PaywallScreen';
import { FilmPhotoSourceSheet } from '../../features/photo-recipes/components/FilmPhotoSourceSheet';
import { SettingView } from '../../features/settings/SettingView';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { useV3Theme } from '../store/studioThemeStore';
import { AppNavigationProvider, useAppNavigation } from './AppNavigationProvider';
import { navigationRef } from './navigationRef';
import { RootStackNavigator } from './RootStackNavigator';
import {
  type AppRouteName,
  routeNameToTrackingScreen,
  type LaunchPaywallSource
} from './navigationTypes';

enableScreens();

function getActiveRoute(
  state: NavigationState | undefined
): { name: AppRouteName; params?: unknown } {
  if (!state) {
    return { name: 'Home' };
  }
  const route = state.routes[state.index];
  if (route.state) {
    return getActiveRoute(route.state as NavigationState);
  }
  return {
    name: route.name as AppRouteName,
    params: route.params
  };
}

function NavigationOverlays({ onResetFlow }: { onResetFlow?: () => void | Promise<void> }) {
  const navigation = useAppNavigation();
  const [accessState, setAccessState] = useState<UserAccessState>(() => UserManager.getState());

  useForcePortraitOverlay(
    navigation.paywallOpen || navigation.menuOpen || navigation.legalDocument !== null
  );

  useEffect(() => UserManager.subscribe(setAccessState), []);

  useEffect(() => {
    if (navigation.paywallOpen) {
      void TrackingManager.screen.view('paywall');
      return;
    }
    if (navigation.legalDocument !== null) {
      void TrackingManager.screen.view('legal_webview');
      return;
    }
    if (navigation.menuOpen) {
      void TrackingManager.screen.view('settings');
      return;
    }
    if (navigationRef.isReady()) {
      const route = navigationRef.getCurrentRoute();
      if (route) {
        void TrackingManager.screen.view(
          routeNameToTrackingScreen(route.name as AppRouteName, route.params)
        );
      }
    }
  }, [navigation.legalDocument, navigation.menuOpen, navigation.paywallOpen]);

  return (
    <>
      <SettingView
        visible={navigation.menuOpen}
        onClose={navigation.closeMenu}
        onOpenPaywall={navigation.openPaywallFromSettings}
        onOpenLegal={navigation.openLegalFromSettings}
        onResetFlow={onResetFlow}
      >
        <AppWebView
          title={navigation.legalDocument?.title ?? ''}
          documentKey={navigation.legalDocument?.documentKey}
          visible={navigation.menuOpen && navigation.legalDocument !== null}
          onClose={navigation.closeLegalDocument}
        />
        <Modal
          animationType="slide"
          visible={navigation.menuOpen && navigation.paywallOpen}
          onRequestClose={() => navigation.closePaywall('system_back')}
          statusBarTranslucent
          transparent
        >
          <PaywallScreen
            onBack={navigation.closePaywall}
            paywallType={navigation.paywallType}
            paywallSource={navigation.paywallSource}
            triggerItemId={navigation.paywallTriggerItemId}
          />
        </Modal>
      </SettingView>
      <AppWebView
        title={navigation.legalDocument?.title ?? ''}
        documentKey={navigation.legalDocument?.documentKey}
        visible={!navigation.menuOpen && navigation.legalDocument !== null}
        onClose={navigation.closeLegalDocument}
      />
      <Modal
        animationType="slide"
        visible={navigation.paywallOpen && !navigation.menuOpen}
        onRequestClose={() => navigation.closePaywall('system_back')}
        statusBarTranslucent
        transparent
      >
        <PaywallScreen
          onBack={navigation.closePaywall}
          paywallType={navigation.paywallType}
          paywallSource={navigation.paywallSource}
          triggerItemId={navigation.paywallTriggerItemId}
        />
      </Modal>
      <FilmPhotoSourceSheet
        recipe={navigation.filmSourceSheetRecipe}
        isPremium={accessState.isPremium}
        onClose={navigation.closeFilmSourceSheet}
        onChooseLibrary={recipe =>
          void navigation.openFilmStudioWithGallery(recipe, navigation.filmSourceSheetOrigin)
        }
        onShootCamera={recipe =>
          navigation.openFilmStudioWithCamera(recipe, navigation.filmSourceSheetOrigin)
        }
        onInspectSpecs={recipe => {
          const detailSource =
            navigation.filmSourceSheetOrigin === 'home_recipe' ? 'home' : 'recipe_list';
          navigation.closeFilmSourceSheet();
          navigation.openRecipeDetail(recipe, detailSource);
        }}
      />
    </>
  );
}

function AppNavigationShell({
  launchPaywallSource,
  onResetFlow
}: {
  launchPaywallSource?: LaunchPaywallSource | null;
  onResetFlow?: () => void | Promise<void>;
}) {
  const { tokens } = useV3Theme();

  return (
    <AppNavigationProvider launchPaywallSource={launchPaywallSource}>
      <View style={[styles.navigationShell, { backgroundColor: tokens.bg }]}>
        <RootStackNavigator />
      </View>
      <NavigationOverlays onResetFlow={onResetFlow} />
    </AppNavigationProvider>
  );
}

export function AppNavigator({
  launchPaywallSource = null,
  onResetFlow
}: {
  launchPaywallSource?: LaunchPaywallSource | null;
  onResetFlow?: () => void | Promise<void>;
}) {
  const handleStateChange = useCallback((state: NavigationState | undefined) => {
    const active = getActiveRoute(state);
    void TrackingManager.screen.view(routeNameToTrackingScreen(active.name, active.params));
    console.log('[ShotCoach][Navigator][screen-changed]', { routeName: active.name });
  }, []);

  const handleReady = useCallback(() => {
    if (!navigationRef.isReady()) {
      return;
    }
    const route = navigationRef.getCurrentRoute();
    const routeName = (route?.name as AppRouteName | undefined) ?? 'Home';
    void TrackingManager.screen.view(routeNameToTrackingScreen(routeName, route?.params));
  }, []);

  return (
    <NavigationContainer ref={navigationRef} onStateChange={handleStateChange} onReady={handleReady}>
      <AppNavigationShell launchPaywallSource={launchPaywallSource} onResetFlow={onResetFlow} />
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  navigationShell: {
    flex: 1
  }
});
