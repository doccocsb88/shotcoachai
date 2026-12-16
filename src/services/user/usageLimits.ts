import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { type LockRemoteConfig, RemoteConfigService } from '../firebase/remoteConfigService';

export function isDebugUsageEnvironment(): boolean {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    return true;
  }

  if (Constants.debugMode) {
    return true;
  }

  return isSimulatorOrEmulator();
}

export function getLockConfig(): LockRemoteConfig {
  return RemoteConfigService.getLockConfig();
}

export function getAiCreditLimit(): number {
  return getLockConfig().ai.limit;
}

export function getNonAiCreditLimit(feature?: 'film' | 'pose'): number {
  const { nonAi } = getLockConfig();
  if (nonAi.poolMode === 'separate' && feature) {
    return feature === 'film' ? nonAi.film.limit : nonAi.pose.limit;
  }
  return nonAi.limit;
}

export function getFreeFilmRecipeCount(): number {
  return getLockConfig().nonAi.film.freeRecipeCount;
}

function isSimulatorOrEmulator(): boolean {
  if (Platform.OS === 'android') {
    const { Fingerprint, Model } = Platform.constants;
    const fingerprint = Fingerprint?.toLowerCase() ?? '';
    const model = Model?.toLowerCase() ?? '';

    return (
      fingerprint.includes('generic') ||
      fingerprint.includes('unknown') ||
      model.includes('sdk') ||
      model.includes('emulator') ||
      model.includes('gphone')
    );
  }

  if (Platform.OS === 'ios') {
    const deviceName = Constants.deviceName?.toLowerCase() ?? '';
    return deviceName.includes('simulator');
  }

  return false;
}
