import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  type BottomTabBarProps,
  createBottomTabNavigator
} from '@react-navigation/bottom-tabs';

import { FloatingBottomDock, type V3DockTab } from '../../components/v3/FloatingBottomDock';
import { HistoryScreen } from '../../features/history/HistoryScreen';
import { HomeScreen } from '../../features/home/HomeScreen';
import { RecipeListScreen } from '../../features/photo-recipes/RecipeListScreen';
import { PoseCollectionScreen } from '../../features/pose-collection/PoseCollectionScreen';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { useV3Theme } from '../store/studioThemeStore';
import { useAppNavigation } from './AppNavigationProvider';
import { MainTabsParamList } from './navigationTypes';

const Tab = createBottomTabNavigator<MainTabsParamList>();

const ROUTE_TO_TAB: Record<keyof MainTabsParamList, V3DockTab> = {
  Home: 'home',
  PosesTab: 'poses',
  FilmsTab: 'films',
  SavedTab: 'saved'
};

const TAB_TO_ROUTE: Record<V3DockTab, keyof MainTabsParamList> = {
  home: 'Home',
  poses: 'PosesTab',
  films: 'FilmsTab',
  saved: 'SavedTab'
};

function HomeTabScreen() {
  const navigation = useAppNavigation();
  return (
    <HomeScreen
      onOpenCamera={navigation.openCamera}
      onImportPhoto={navigation.importPhotoToStudio}
      onOpenMenu={() => {
        void TrackingManager.settings.open();
        navigation.openMenu();
      }}
      onOpenPaywall={() => navigation.openPaywall('Store', 'home_pro_pill')}
      onOpenRecipeList={() => navigation.selectDockTab('films', 'cta')}
      onOpenRecipeDetail={recipe => navigation.openRecipeEntry(recipe, 'home')}
      onOpenPoseCollection={() => navigation.selectDockTab('poses', 'cta')}
      onOpenPose={navigation.openFeaturedPose}
    />
  );
}

function PosesTabScreen() {
  const navigation = useAppNavigation();
  return (
    <PoseCollectionScreen
      hasBottomDock
      onOpenCollection={navigation.openPoseCollectionDetail}
      onOpenPose={pose => navigation.openPoseFromBrowse(pose, 'collection')}
      onOpenPoseReferenceCamera={navigation.openPoseReferenceCamera}
    />
  );
}

function FilmsTabScreen() {
  const navigation = useAppNavigation();
  return (
    <RecipeListScreen
      hasBottomDock
      onSelectRecipe={recipe => navigation.openRecipeEntry(recipe, 'recipe_list')}
      onQuickImportPhoto={recipe => void navigation.openFilmStudioWithGallery(recipe, 'recipe_list')}
      onOpenPaywall={() => navigation.openPaywall('Store', 'locked_recipe')}
    />
  );
}

function SavedTabScreen() {
  const navigation = useAppNavigation();
  return (
    <HistoryScreen
      hasBottomDock
      onOpenResult={navigation.openResultFromHistory}
      onOpenCoachCamera={() => navigation.openCamera({ type: 'coach' }, 'home', 'history')}
      onOpenDarkroom={() => {
        void navigation.importPhotoToStudio('enhance_photo', 'history');
      }}
      onOpenFilms={() => navigation.selectDockTab('films', 'cta')}
    />
  );
}

function MainTabsBar({ state, navigation: tabNavigation }: BottomTabBarProps) {
  const appNavigation = useAppNavigation();
  const activeRouteName = state.routes[state.index]?.name as keyof MainTabsParamList | undefined;
  const activeTab: V3DockTab = activeRouteName ? ROUTE_TO_TAB[activeRouteName] : 'home';

  const handleSelectTab = useCallback(
    (tab: V3DockTab) => {
      const targetRouteName = TAB_TO_ROUTE[tab];
      const targetIndex = state.routes.findIndex(route => route.name === targetRouteName);
      const targetRoute = targetIndex >= 0 ? state.routes[targetIndex] : undefined;

      if (targetRoute) {
        const event = tabNavigation.emit({
          type: 'tabPress',
          target: targetRoute.key,
          canPreventDefault: true
        });
        if (state.index !== targetIndex && !event.defaultPrevented) {
          appNavigation.selectDockTab(tab, 'dock');
        }
        return;
      }

      if (activeTab !== tab) {
        appNavigation.selectDockTab(tab, 'dock');
      }
    },
    [activeTab, appNavigation, state.index, state.routes, tabNavigation]
  );

  const handlePressShutter = useCallback(() => {
    if (activeTab === 'home') {
      void TrackingManager.home.click('dock_shutter');
    }
    appNavigation.openCamera({ type: 'coach' }, 'home', 'dock_shutter');
  }, [activeTab, appNavigation]);

  return (
    <View pointerEvents="box-none" style={styles.tabBarOverlay}>
      <FloatingBottomDock
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onPressShutter={handlePressShutter}
      />
    </View>
  );
}

export function MainTabsNavigator() {
  const { tokens } = useV3Theme();
  const renderTabBar = useCallback((props: BottomTabBarProps) => <MainTabsBar {...props} />, []);

  return (
    <Tab.Navigator
      initialRouteName="Home"
      backBehavior="initialRoute"
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
        lazy: true,
        animation: 'fade',
        sceneStyle: {
          backgroundColor: tokens.bg
        }
      }}
    >
      <Tab.Screen name="Home" component={HomeTabScreen} />
      <Tab.Screen name="PosesTab" component={PosesTabScreen} />
      <Tab.Screen name="FilmsTab" component={FilmsTabScreen} />
      <Tab.Screen name="SavedTab" component={SavedTabScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBarOverlay: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0
  }
});
