import { NativeModules, Platform } from 'react-native';

import { type AppIconId, isAppIconId } from './appIconCatalog';

interface NativeAppIconModule {
  isSupported(): Promise<boolean>;
  getCurrentIcon(): Promise<string>;
  setIcon(iconId: string | null): Promise<string>;
}

const nativeAppIconModule = NativeModules.AppIconModule as NativeAppIconModule | undefined;

export const AppIconService = {
  hasNativeModule(): boolean {
    return Boolean(nativeAppIconModule);
  },

  async isSupported(): Promise<boolean> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return false;
    }
    if (!nativeAppIconModule) {
      return true;
    }
    try {
      return await nativeAppIconModule.isSupported();
    } catch {
      return false;
    }
  },

  async getCurrentAppIcon(): Promise<AppIconId> {
    if (!nativeAppIconModule) {
      return 'default';
    }
    try {
      const current = await nativeAppIconModule.getCurrentIcon();
      return isAppIconId(current) ? current : 'default';
    } catch {
      return 'default';
    }
  },

  async setAppIcon(iconId: AppIconId): Promise<AppIconId> {
    if (!nativeAppIconModule) {
      throw new Error(
        'Please rebuild the native app (Xcode / npx expo run:ios or android) once to enable native App Icon switching.'
      );
    }
    const applied = await nativeAppIconModule.setIcon(iconId === 'default' ? null : iconId);
    return isAppIconId(applied) ? applied : iconId;
  }
};
