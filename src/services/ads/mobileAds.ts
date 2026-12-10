import { Platform } from 'react-native';
import {
  getTrackingPermissionsAsync,
  PermissionStatus,
  requestTrackingPermissionsAsync
} from 'expo-tracking-transparency';
import mobileAds, {
  AdsConsent,
  type AdsConsentInfo,
  AdsConsentPrivacyOptionsRequirementStatus,
  AdsConsentStatus
} from 'react-native-google-mobile-ads';

import { TrackingManager } from '../tracking/TrackingManager';
import { AttTrackingStatus } from '../tracking/trackingTypes';
import { AdsManager } from './AdsManager';

let mobileAdsInitPromise: Promise<void> | null = null;
let trackingRequestPromise: Promise<PermissionStatus> | null = null;
let privacyOptionsRequired = false;
let lastAttGranted = Platform.OS !== 'ios';

function toAttTrackingStatus(status: PermissionStatus): AttTrackingStatus {
  if (status === PermissionStatus.GRANTED) return 'authorized';
  if (status === PermissionStatus.DENIED) return 'denied';
  return 'not_determined';
}

async function syncConsentState(
  consentInfo: AdsConsentInfo | null,
  attGranted: boolean
): Promise<{ canRequestAds: boolean; nonPersonalizedOnly: boolean }> {
  privacyOptionsRequired =
    consentInfo?.privacyOptionsRequirementStatus ===
    AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;

  const canRequestAds = consentInfo ? consentInfo.canRequestAds : true;

  if (consentInfo?.status === AdsConsentStatus.NOT_REQUIRED) {
    void TrackingManager.identity.setConsent({
      ad_storage: true,
      analytics_storage: true,
      ad_user_data: true,
      ad_personalization: attGranted
    });
    return { canRequestAds, nonPersonalizedOnly: !attGranted };
  }

  const choices = await AdsConsent.getUserChoices().catch(() => null);
  if (choices) {
    const hasStorage = choices.storeAndAccessInformationOnDevice;
    const personalized = choices.selectPersonalisedAds && attGranted;
    const adUserData = hasStorage && choices.measureAdPerformance;
    void TrackingManager.identity.setConsent({
      ad_storage: hasStorage,
      analytics_storage: hasStorage,
      ad_user_data: adUserData,
      ad_personalization: personalized
    });
    return { canRequestAds, nonPersonalizedOnly: !personalized };
  }

  return { canRequestAds, nonPersonalizedOnly: true };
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

function ensureMobileAdsInitialized(nonPersonalizedOnly: boolean): Promise<void> {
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

export async function initializeGoogleMobileAds(): Promise<void> {
  let consentInfo: AdsConsentInfo | null = null;

  try {
    consentInfo = await AdsConsent.gatherConsent();
  } catch (error) {
    if (__DEV__) {
      console.warn('UMP AdsConsent failed, falling back to non-personalized if needed:', error);
    }
  }

  if (Platform.OS === 'ios') {
    const attStatus = await requestIdfaTrackingPermission();
    lastAttGranted = attStatus === PermissionStatus.GRANTED;
  } else {
    lastAttGranted = true;
    void TrackingManager.identity.setUserProperties({ att_status: 'na_android' });
  }

  const { canRequestAds, nonPersonalizedOnly } = await syncConsentState(
    consentInfo,
    lastAttGranted
  );

  if (!canRequestAds) {
    return;
  }

  return ensureMobileAdsInitialized(nonPersonalizedOnly);
}

export function isPrivacyOptionsRequired(): boolean {
  return privacyOptionsRequired;
}

export async function refreshPrivacyOptionsRequired(): Promise<boolean> {
  try {
    const info = await AdsConsent.getConsentInfo();
    privacyOptionsRequired =
      info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  } catch {
    // Keep last known value if UMP info is unavailable
  }
  return privacyOptionsRequired;
}

export async function openPrivacyOptionsForm(): Promise<boolean> {
  const updatedInfo = await AdsConsent.showPrivacyOptionsForm();
  const { canRequestAds, nonPersonalizedOnly } = await syncConsentState(
    updatedInfo,
    lastAttGranted
  );

  if (canRequestAds) {
    if (mobileAdsInitPromise) {
      AdsManager.updateConsent({ nonPersonalizedOnly });
    } else {
      await ensureMobileAdsInitialized(nonPersonalizedOnly);
    }
  }
  return true;
}

export async function prepareAdsTrackingForOnboarding(): Promise<void> {
  await initializeGoogleMobileAds();
}
