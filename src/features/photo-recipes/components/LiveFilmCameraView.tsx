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

import { LocalFilmRecipeParams } from '../../../services/photo-recipes/localFilmRecipeParams';

export type LiveFilmFacing = 'back' | 'front';
export type LiveFilmFlashMode = 'off' | 'on' | 'auto';

export interface LiveFilmCameraReadyEvent {
  available: boolean;
  simulated?: boolean;
  hasUltrawide?: boolean;
  minZoom?: number;
  maxZoom?: number;
  supportsExposureCompensation?: boolean;
  minEv?: number;
  maxEv?: number;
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
