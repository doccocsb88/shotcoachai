import {
  forwardRef,
  useImperativeHandle,
  useRef,
  type ComponentRef
} from 'react';
import {
  findNodeHandle,
  NativeModules,
  Platform,
  requireNativeComponent,
  UIManager,
  type NativeSyntheticEvent,
  type ViewProps
} from 'react-native';

import {
  LocalFilmRecipeParams,
  normalizeRecipeForLocalEngine
} from '../../../services/photo-recipes/localFilmRecipeParams';
import { PHOTO_RECIPES } from '../../../services/photo-recipes/photoRecipeLibrary';
import type { CameraSubject } from '../../camera/powerPointLock';

export type LiveFilmFacing = 'back' | 'front';
export type LiveFilmFlashMode = 'off' | 'on' | 'auto';

export interface LiveFilmCameraReadyEvent {
  available: boolean;
  simulated?: boolean;
  hasUltrawide?: boolean;
  minZoom?: number;
  maxZoom?: number;
  /** Native magnification of the first telephoto lens; 0 when the phone has none. */
  telephotoZoom?: number;
  supportsExposureCompensation?: boolean;
  minEv?: number;
  maxEv?: number;
  supportsSubjectDetection?: boolean;
}

export interface LiveFilmSubjectsEvent {
  subjects: CameraSubject[];
}

export interface LiveFilmCameraErrorEvent {
  message: string;
}

export interface LiveFilmCaptureResult {
  uri: string;
  width: number;
  height: number;
}

export interface LiveFilmCameraViewHandle {
  capturePhoto: (flash: LiveFilmFlashMode) => Promise<LiveFilmCaptureResult>;
  focusAtPoint: (x: number, y: number) => Promise<boolean>;
}

interface NativeLiveFilmCameraProps extends ViewProps {
  recipeParams: LocalFilmRecipeParams;
  facing: LiveFilmFacing;
  flash: LiveFilmFlashMode;
  zoom: number;
  exposureBias?: number;
  active: boolean;
  /** Save only what the viewfinder shows. Off keeps the full sensor frame. */
  cropToPreview?: boolean;
  /** Stream on-device face/body boxes through `onSubjects` (~10 Hz, only while something is seen). */
  subjectDetection?: boolean;
  onSubjects?: (event: NativeSyntheticEvent<LiveFilmSubjectsEvent>) => void;
  onCameraReady?: (event: NativeSyntheticEvent<LiveFilmCameraReadyEvent>) => void;
  onCameraError?: (event: NativeSyntheticEvent<LiveFilmCameraErrorEvent>) => void;
}

interface NativeLiveFilmCameraModule {
  capturePhoto?: (
    viewTag: number,
    flash: LiveFilmFlashMode
  ) => Promise<LiveFilmCaptureResult>;
  focusAtPoint?: (viewTag: number, x: number, y: number) => Promise<boolean>;
}

const VIEW_NAME = 'LiveFilmCameraView';

/** Zero intensity shows the ungraded sensor image, for cameras without a film look. */
export const PASSTHROUGH_RECIPE_PARAMS = normalizeRecipeForLocalEngine(PHOTO_RECIPES[0], {
  intensity: 0,
  seed: 0,
  exposureBias: 0
});

const nativeModule = NativeModules.LiveFilmCameraModule as
  | NativeLiveFilmCameraModule
  | undefined;

let cachedNativeView: ReturnType<typeof requireNativeComponent<NativeLiveFilmCameraProps>> | null =
  null;

function getNativeView() {
  if (!cachedNativeView) {
    cachedNativeView = requireNativeComponent<NativeLiveFilmCameraProps>(VIEW_NAME);
  }
  return cachedNativeView;
}

export function isLiveFilmCameraAvailable(): boolean {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return false;
  }
  const hasViewConfig = UIManager.getViewManagerConfig(VIEW_NAME) != null;
  return hasViewConfig && Boolean(nativeModule?.capturePhoto);
}

export type LiveFilmCameraViewProps = NativeLiveFilmCameraProps;

export const LiveFilmCameraView = forwardRef<
  LiveFilmCameraViewHandle,
  LiveFilmCameraViewProps
>(function LiveFilmCameraView(props, ref) {
  const nativeRef = useRef<ComponentRef<ReturnType<typeof getNativeView>>>(null);

  useImperativeHandle(
    ref,
    () => ({
      async capturePhoto(flash: LiveFilmFlashMode) {
        const tag = findNodeHandle(nativeRef.current);
        if (!tag || !nativeModule?.capturePhoto) {
          throw new Error('Live film camera view is not mounted.');
        }
        return nativeModule.capturePhoto(tag, flash);
      },
      async focusAtPoint(x: number, y: number) {
        const tag = findNodeHandle(nativeRef.current);
        if (!tag || !nativeModule?.focusAtPoint) {
          return false;
        }
        return nativeModule.focusAtPoint(tag, x, y);
      }
    }),
    []
  );

  if (!isLiveFilmCameraAvailable()) {
    return null;
  }

  const NativeView = getNativeView();
  return <NativeView ref={nativeRef} {...props} />;
});
