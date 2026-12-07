import { Platform } from 'react-native';
import {
  getTrackingPermissionsAsync,
  PermissionStatus,
  requestTrackingPermissionsAsync
} from 'expo-tracking-transparency';
import mobileAds, { AdsConsent } from 'react-native-google-mobile-ads';

import { TrackingManager } from '../tracking/TrackingManager';
import { AttTrackingStatus } from '../tracking/trackingTypes';
import { AdsManager } from './AdsManager';

let mobileAdsInitPromise: Promise<void> | null = null;
let trackingRequestPromise: Promise<PermissionStatus> | null = null;

function toAttTrackingStatus(status: PermissionStatus): AttTrackingStatus {
  if (status === PermissionStatus.GRANTED) return 'authorized';
  if (status === PermissionStatus.DENIED) return 'denied';
  return 'not_determined';
}

export async function requestIdfaTrackingPermission(): Promise<PermissionStatus> {
  if (Platform.OS !== 'ios') {
    void TrackingManager.identity.setUserProperties({ att_status: 'na_android' });
    return PermissionStatus.GRANTED;
  }

  if (!trackingRequestPromise) {
    trackingRequestPromise = (async () => {
      const current = await getTrackingPermissionsAsync();
      if (current.status !== PermissionStatus.UNDETERMINED) {
        void TrackingManager.ads.attStatus(current.status);
        void TrackingManager.identity.setUserProperties({
          att_status: toAttTrackingStatus(current.status)
        });
        return current.status;
      }

      const requested = await requestTrackingPermissionsAsync();
      void TrackingManager.ads.attRequested(requested.status);
      void TrackingManager.identity.setUserProperties({
        att_status: toAttTrackingStatus(requested.status)
      });
      return requested.status;
    })();
  }

  return trackingRequestPromise;
}

export async function initializeGoogleMobileAds(): Promise<void> {
  let canRequestAds = true;
  let nonPersonalizedOnly = false;

  try {
    const consentInfo = await AdsConsent.gatherConsent();
    canRequestAds = consentInfo.canRequestAds;
    const choices = await AdsConsent.getUserChoices().catch(() => null);
    if (choices && !choices.selectPersonalisedAds) {
      nonPersonalizedOnly = true;
    }
  } catch (error) {
    if (__DEV__) {
      console.warn('UMP AdsConsent failed, falling back to non-personalized if needed:', error);
    }
  }

  if (Platform.OS === 'ios') {
    const attStatus = await requestIdfaTrackingPermission();
    if (attStatus !== PermissionStatus.GRANTED) {
      nonPersonalizedOnly = true;
    }
  } else {
    void TrackingManager.identity.setUserProperties({ att_status: 'na_android' });
  }

  if (!canRequestAds) {
    return;
  }

  if (!mobileAdsInitPromise) {
    mobileAdsInitPromise = mobileAds()
      .initialize()
      .then(() => {
        AdsManager.initialize({ nonPersonalizedOnly });
      })
      .catch(error => {
        mobileAdsInitPromise = null;
        if (__DEV__) {
          console.warn('Google Mobile Ads failed to initialize', error);
        }
      });
  }

  return mobileAdsInitPromise;
}

export async function prepareAdsTrackingForOnboarding(): Promise<void> {
  await initializeGoogleMobileAds();
}
