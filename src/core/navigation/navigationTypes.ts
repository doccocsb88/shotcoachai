import { NavigatorScreenParams } from '@react-navigation/native';

import { PaywallType } from '../../features/paywall/PaywallScreen';
import { PhotoAiToolId } from '../../models/photoAiTool';
import { TrackingScreenName } from '../../services/tracking/trackingTypes';

export type ScreenName = TrackingScreenName;

export type CameraIntent =
  | { type: 'coach' }
  | { type: 'tool'; toolId: PhotoAiToolId }
  | { type: 'recipe'; recipeId: string };

export type CameraViewMode = 'coach' | 'pose';

export type CameraSource = 'home' | 'recipeList';
export type PoseBrowseSource = 'home' | 'collection';
export type LaunchPaywallSource = 'onboarding' | 'app_open';

export type MainTabsParamList = {
  Home: undefined;
  PosesTab: undefined;
  FilmsTab: undefined;
  SavedTab: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabsParamList> | undefined;
  Camera: {
    intent: CameraIntent;
    source: CameraSource;
    initialMode?: CameraViewMode;
    referenceImageUri?: string | null;
  };
  PoseAssist: undefined;
  Preview: undefined;
  Analyzing: undefined;
  AnalysisResult: {
    openedFromHistory?: boolean;
  };
  GeneratedResult: {
    suggestionIndex?: number;
    openedFromHistory?: boolean;
    canReturnToAnalysis?: boolean;
  };
  FilmStudio: {
    initialRecipeId: string | null;
    initialIntensity?: number;
    source?: 'gallery' | 'camera' | 'preview';
  };
  LiveFilmCamera: {
    initialRecipeId: string | null;
  };
  RecipeList: {
    source?: 'home';
  };
  RecipeDetail: {
    recipeId: string;
    returnToGeneratedResult?: boolean;
  };
  PoseCollection: {
    source?: 'home' | 'collection';
  };
  PoseCollectionDetail: {
    collectionId: string;
    initialPoseId?: string;
    browseSource?: PoseBrowseSource;
  };
  PoseCapturePreview: {
    photoUri: string;
  };
  PoseReferenceCamera: undefined;
  PoseMatchReview: undefined;
  Paywall: {
    paywallType: PaywallType;
    source?: string;
  };
  ImageViewer: undefined;
};

export type RootStackParams = NavigatorScreenParams<RootStackParamList>;
export type AppRouteName = keyof RootStackParamList | keyof MainTabsParamList;

export function routeNameToTrackingScreen(
  routeName: AppRouteName,
  params?: unknown
): TrackingScreenName {
  if (
    routeName === 'Camera' &&
    params &&
    typeof params === 'object' &&
    'initialMode' in params &&
    (params as { initialMode?: unknown }).initialMode === 'pose'
  ) {
    return 'camera_pose';
  }

  const mapping: Record<AppRouteName, TrackingScreenName> = {
    MainTabs: 'home',
    Home: 'home',
    PosesTab: 'pose_collection',
    FilmsTab: 'recipe_list',
    SavedTab: 'history',
    Camera: 'camera_coach',
    PoseAssist: 'pose_collection',
    Preview: 'photo_preview',
    Analyzing: 'analyzing',
    AnalysisResult: 'analysis_result',
    GeneratedResult: 'generated_result',
    FilmStudio: 'film_studio',
    LiveFilmCamera: 'live_film_camera',
    RecipeList: 'recipe_list',
    RecipeDetail: 'recipe_detail',
    PoseCollection: 'pose_collection',
    PoseCollectionDetail: 'pose_collection_detail',
    PoseCapturePreview: 'pose_capture_preview',
    PoseReferenceCamera: 'pose_reference_camera',
    PoseMatchReview: 'pose_match_review',
    Paywall: 'paywall',
    ImageViewer: 'image_viewer'
  };
  return mapping[routeName];
}
