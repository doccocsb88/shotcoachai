import { useCallback, useRef, useState } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import { MagicWand } from 'phosphor-react-native';

import { useStudioThemeStore } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import type {
  LiveFilmCameraReadyEvent,
  LiveFilmSubjectsEvent
} from '../photo-recipes/components/LiveFilmCameraView';
import { triggerControlHaptic } from './cameraHaptics';
import type { CameraRightRailItem } from './CameraRightRail';
import type { SmartCompositionHandle } from './SmartCompositionOverlay';

/**
 * Wires one camera screen to Smart Composition: native props, rail button and overlay ref.
 * `suspended` stops detection without changing the user's saved setting.
 */
export function useSmartComposition(controlsDisabled: boolean, suspended = false) {
  const { t } = useI18n();
  const isOn = useStudioThemeStore(state => state.smartComposition);
  const toggle = useStudioThemeStore(state => state.toggleSmartComposition);
  const showToast = useStudioThemeStore(state => state.showToast);
  const prefHaptic = useStudioThemeStore(state => state.prefHaptic);
  const [isSupported, setIsSupported] = useState(true);
  const overlayRef = useRef<SmartCompositionHandle>(null);

  const enabled = isOn && isSupported && !suspended;

  const onSubjects = useCallback((event: NativeSyntheticEvent<LiveFilmSubjectsEvent>) => {
    overlayRef.current?.handleSubjects(event.nativeEvent.subjects);
  }, []);

  const handleReady = useCallback((event: LiveFilmCameraReadyEvent) => {
    setIsSupported(Boolean(event.supportsSubjectDetection));
  }, []);

  const railItem: CameraRightRailItem = {
    id: 'smart-composition',
    accessibilityLabel: t('camera.smartTitle'),
    active: enabled,
    activeTone: 'soft',
    disabled: controlsDisabled,
    onPress: () => {
      triggerControlHaptic(prefHaptic);
      if (!isSupported) {
        showToast(t('camera.smartUnsupported'));
        return;
      }
      void TrackingManager.studio.cameraAction('smart_composition_toggle', isOn ? 'off' : 'on');
      void toggle();
    },
    renderIcon: color => <MagicWand size={18} color={color} weight={enabled ? 'fill' : 'bold'} />
  };

  return {
    enabled,
    overlayRef,
    railItem,
    handleReady,
    cameraProps: { subjectDetection: enabled, onSubjects }
  };
}
