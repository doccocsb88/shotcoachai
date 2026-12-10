import { CommonActions, createNavigationContainerRef, StackActions } from '@react-navigation/native';

import { AppRouteName, MainTabsParamList, RootStackParamList } from './navigationTypes';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

export function getCurrentRouteName(): AppRouteName {
  if (!navigationRef.isReady()) {
    return 'Home';
  }
  return (navigationRef.getCurrentRoute()?.name as AppRouteName) ?? 'Home';
}

export function navigateToTab(screen: keyof MainTabsParamList) {
  if (!navigationRef.isReady()) {
    return;
  }
  if (hasScreenInStack('MainTabs')) {
    navigationRef.dispatch(
      CommonActions.navigate({
        name: 'MainTabs',
        params: { screen },
        pop: true
      })
    );
    return;
  }
  navigationRef.reset({
    index: 0,
    routes: [{ name: 'MainTabs', state: { index: 0, routes: [{ name: screen }] } }]
  });
}

export function resetToHome() {
  navigateToTab('Home');
}

export function navigate<RouteName extends keyof RootStackParamList>(
  ...args: undefined extends RootStackParamList[RouteName]
    ? [screen: RouteName] | [screen: RouteName, params: RootStackParamList[RouteName]]
    : [screen: RouteName, params: RootStackParamList[RouteName]]
) {
  if (!navigationRef.isReady()) {
    return;
  }
  // @ts-expect-error React Navigation overload typing
  navigationRef.navigate(...args);
}

export function push<RouteName extends keyof RootStackParamList>(
  ...args: undefined extends RootStackParamList[RouteName]
    ? [screen: RouteName] | [screen: RouteName, params: RootStackParamList[RouteName]]
    : [screen: RouteName, params: RootStackParamList[RouteName]]
) {
  if (!navigationRef.isReady()) {
    return;
  }
  navigationRef.dispatch(StackActions.push(args[0], args[1]));
}

export function replace<RouteName extends keyof RootStackParamList>(
  ...args: undefined extends RootStackParamList[RouteName]
    ? [screen: RouteName] | [screen: RouteName, params: RootStackParamList[RouteName]]
    : [screen: RouteName, params: RootStackParamList[RouteName]]
) {
  if (!navigationRef.isReady()) {
    return;
  }
  navigationRef.dispatch(StackActions.replace(args[0], args[1]));
}

export function popToTop() {
  if (!navigationRef.isReady()) {
    return;
  }
  if (navigationRef.canGoBack()) {
    navigationRef.dispatch(StackActions.popToTop());
  }
}

export function hasScreenInStack(screen: keyof RootStackParamList): boolean {
  if (!navigationRef.isReady()) {
    return false;
  }
  return navigationRef.getState()?.routes?.some(route => route.name === screen) ?? false;
}

export function findNearestScreenBefore<T extends keyof RootStackParamList>(
  currentScreen: keyof RootStackParamList,
  candidates: readonly T[]
): T | null {
  if (!navigationRef.isReady()) {
    return null;
  }
  const routes = navigationRef.getState()?.routes ?? [];
  let currentIndex = -1;
  for (let i = routes.length - 1; i >= 0; i -= 1) {
    if (routes[i]?.name === currentScreen) {
      currentIndex = i;
      break;
    }
  }
  const searchStart = currentIndex >= 0 ? currentIndex - 1 : routes.length - 1;
  for (let i = searchStart; i >= 0; i -= 1) {
    const name = routes[i]?.name as keyof RootStackParamList | undefined;
    if (name && (candidates as readonly (keyof RootStackParamList)[]).includes(name)) {
      return name as T;
    }
  }
  return null;
}

export function popToScreen<RouteName extends keyof RootStackParamList>(
  screen: RouteName,
  params?: RootStackParamList[RouteName],
  options?: { merge?: boolean }
): boolean {
  if (!navigationRef.isReady()) {
    return false;
  }
  if (!hasScreenInStack(screen)) {
    return false;
  }
  navigationRef.dispatch(StackActions.popTo(screen, params, options));
  return true;
}

export function goBack() {
  if (!navigationRef.isReady() || !navigationRef.canGoBack()) {
    return;
  }
  navigationRef.goBack();
}
