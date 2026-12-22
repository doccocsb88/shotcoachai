import { RouteProp, useRoute } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AnalyzingScreen } from '../../features/analysis/AnalyzingScreen';
import { CameraScreen } from '../../features/camera/CameraScreen';
import { PhotoPreviewScreen } from '../../features/photo-preview/PhotoPreviewScreen';
import { FilmStudioScreen } from '../../features/photo-recipes/FilmStudioScreen';
import { LiveFilmCameraScreen } from '../../features/photo-recipes/LiveFilmCameraScreen';
import { RecipeDetailScreen } from '../../features/photo-recipes/RecipeDetailScreen';
import { RecipeListScreen } from '../../features/photo-recipes/RecipeListScreen';
import { PoseAssistScreen } from '../../features/pose-assist/PoseAssistScreen';
import { PoseCapturePreviewScreen } from '../../features/pose-collection/PoseCapturePreviewScreen';
import { PoseCollectionDetailScreen } from '../../features/pose-collection/PoseCollectionDetailScreen';
import { PoseCollectionScreen } from '../../features/pose-collection/PoseCollectionScreen';
import { PoseMatchReviewScreen } from '../../features/pose-reference/PoseMatchReviewScreen';
import { PoseReferenceCameraScreen } from '../../features/pose-reference/PoseReferenceCameraScreen';
import { AnalysisResultScreen } from '../../features/result/AnalysisResultScreen';
import { GeneratedResultScreen } from '../../features/result/GeneratedResultScreen';
import { ImageResultView } from '../../features/result/ImageResultView';
import { AdsManager } from '../../services/ads/AdsManager';
import { getPhotoRecipe } from '../../services/photo-recipes/photoRecipeLibrary';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { useAnalysisStore } from '../store/analysisStore';
import { useV3Theme } from '../store/studioThemeStore';
import { useAppNavigation } from './AppNavigationProvider';
import { getRecipeFromResult } from './createFlowResult';
import { MainTabsNavigator } from './MainTabsNavigator';
import { goBack, navigate } from './navigationRef';
import { RootStackParamList } from './navigationTypes';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** iOS default for slide_from_bottom is 500ms — shorter for camera open/close. */
const cameraScreenStackOptions = {
  gestureEnabled: false,
  animation: 'slide_from_bottom' as const,
  animationDuration: 300,
  // Keep stack container black behind dark camera modal transitions so the
  // light theme background never flashes during presentation or dismissal.
  contentStyle: { backgroundColor: '#000000', flex: 1 }
};

function CameraRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Camera'>>();

  return (
    <CameraScreen
      onBack={() => {
        TrackingManager.studio.clearFlow();
        goBack();
      }}
      onPhotoSelected={navigation.handlePhotoSelected}
      onCoachReferenceCreated={navigation.handleCoachReferenceCreated}
      onClearCoachReference={navigation.clearCoachReference}
      onCoachGalleryResultReady={navigation.openCoachDirectResult}
      onOpenPaywall={(source, itemId) =>
        navigation.openPaywall('DirectStore', source ?? 'capture_limit_camera', itemId)
      }
      viewMode={navigation.cameraViewMode}
      pose={navigation.selectedPose}
      poseList={navigation.activePoseList}
      onSelectViewMode={mode => {
        if (mode === 'pose') {
          navigation.switchCameraToPose();
        } else {
          navigation.switchPoseToCoachCamera();
        }
      }}
      onPoseChange={navigation.setSelectedPose}
      onOpenPoseCollections={() =>
        navigation.openPoseCollection(navigation.cameraViewMode === 'pose' ? 'collection' : 'home')
      }
      referenceImageUri={
        route.params.intent?.type === 'coach'
          ? navigation.coachReferenceUri
          : route.params.referenceImageUri
      }
      intent={route.params.intent}
    />
  );
}

function PoseAssistRouteScreen() {
  const navigation = useAppNavigation();
  return <PoseAssistScreen onBack={goBack} onContinue={navigation.openSelectedPreviewFlow} />;
}

function PreviewRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <PhotoPreviewScreen
      onBack={goBack}
      onChangePhoto={navigation.changePreviewPhoto}
      onAnalyze={navigation.openSelectedPreviewFlow}
      onOpenRecipes={() => {
        if (shouldUseLocalFilmEngine() && useAnalysisStore.getState().currentPhoto) {
          navigation.openFilmStudioWithCurrentPhoto();
          return;
        }
        navigation.openRecipeList('home');
      }}
      onOpenPaywall={toolId => navigation.openPaywall('Store', 'locked_tool', toolId)}
      initialStep="instructions"
    />
  );
}

function AnalyzingRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <AnalyzingScreen
      onComplete={navigation.openAnalysisResult}
      onBack={goBack}
      onCancel={navigation.goHome}
    />
  );
}

function AnalysisResultRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'AnalysisResult'>>();
  const openedFromHistory = route.params?.openedFromHistory ?? false;
  const result = navigation.currentResult;

  if (!result) {
    return null;
  }

  return (
    <AnalysisResultScreen
      result={result}
      onOpenPaywall={index =>
        navigation.openPaywall('Store', 'locked_direction', index !== undefined ? String(index) : undefined)
      }
      onBack={openedFromHistory ? goBack : navigation.goHome}
      onSelectSuggestion={index => navigation.openGeneratedResult(index, undefined, openedFromHistory)}
    />
  );
}

function GeneratedResultRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'GeneratedResult'>>();
  const result = navigation.currentResult;

  if (!result) {
    return null;
  }

  const suggestionIndex = route.params?.suggestionIndex ?? 0;
  const openedFromHistory = route.params?.openedFromHistory ?? false;
  const canReturnToAnalysis = route.params?.canReturnToAnalysis ?? !openedFromHistory;

  return (
    <GeneratedResultScreen
      result={result}
      suggestionIndex={suggestionIndex}
      onBack={navigation.handleGeneratedResultBack}
      onBackToAnalysis={() => navigate('AnalysisResult', { openedFromHistory })}
      onRetake={navigation.openRetakeCapture}
      onOpenRecipeDetail={getRecipeFromResult(result) ? navigation.openCurrentRecipeDetail : undefined}
      openedFromHistory={openedFromHistory}
      canReturnToAnalysis={canReturnToAnalysis}
    />
  );
}

function FilmStudioRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'FilmStudio'>>();

  return (
    <FilmStudioScreen
      initialRecipeId={route.params.initialRecipeId}
      initialIntensity={route.params.initialIntensity}
      source={route.params.source}
      onBack={() => {
        void AdsManager.showInterstitialIfAppropriate('film_studio_exit').finally(() => {
          TrackingManager.studio.clearFlow();
          goBack();
        });
      }}
      onRetakeCamera={navigation.retakeCameraFromFilmStudio}
      onPickNewPhoto={recipeId => navigation.pickGalleryPhotoForFilmStudio(recipeId)}
      onOpenPaywall={recipeId => navigation.openPaywall('Store', 'film_capture_limit', recipeId)}
    />
  );
}

function LiveFilmCameraRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'LiveFilmCamera'>>();

  return (
    <LiveFilmCameraScreen
      initialRecipeId={route.params.initialRecipeId}
      onBack={() => {
        TrackingManager.studio.clearFlow();
        goBack();
      }}
      onPhotoCaptured={navigation.openFilmStudioFromLiveCamera}
      onPickGalleryPhoto={recipeId => navigation.pickGalleryPhotoForFilmStudio(recipeId)}
      onOpenPaywall={recipeId => navigation.openPaywall('Store', 'film_capture_limit', recipeId)}
    />
  );
}

function RecipeListRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <RecipeListScreen
      onBack={goBack}
      onSelectRecipe={recipe => navigation.openRecipeEntry(recipe, 'recipe_list')}
      onOpenPaywall={() => navigation.openPaywall('Store', 'locked_recipe')}
    />
  );
}

function RecipeDetailRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'RecipeDetail'>>();
  const recipe = navigation.selectedRecipe ?? getPhotoRecipe(route.params.recipeId);

  if (!recipe) {
    return null;
  }

  const isFromResult = Boolean(route.params.returnToGeneratedResult);

  return (
    <RecipeDetailScreen
      recipe={recipe}
      onBack={() => {
        if (isFromResult) {
          goBack();
          return;
        }
        goBack();
      }}
      onGenerate={navigation.importAndGenerateRecipe}
      onShootWithRecipe={navigation.handleSelectRecipeFromList}
      onOpenPaywall={() => navigation.openPaywall('Store', 'locked_recipe', recipe.id)}
      showGenerateAction={!isFromResult}
    />
  );
}

function PoseCollectionRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <PoseCollectionScreen
      onBack={goBack}
      onOpenCollection={navigation.openPoseCollectionDetail}
      onOpenPose={pose => navigation.openPoseFromBrowse(pose, 'collection')}
      onOpenPoseReferenceCamera={navigation.openPoseReferenceCamera}
    />
  );
}

function PoseCollectionDetailRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'PoseCollectionDetail'>>();

  return (
    <PoseCollectionDetailScreen
      collectionId={route.params.collectionId}
      initialPoseId={route.params.initialPoseId ?? navigation.initialCollectionPoseId}
      onInitialPoseHandled={() => navigation.setInitialCollectionPoseId(null)}
      onBack={goBack}
      onOpenPose={pose => navigation.openPoseFromBrowse(pose, 'collection')}
    />
  );
}

function PoseCapturePreviewRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'PoseCapturePreview'>>();
  const pose = navigation.selectedPose;

  if (!pose) {
    return null;
  }

  return (
    <PoseCapturePreviewScreen
      pose={pose}
      photoUri={route.params.photoUri}
      onBack={() => {
        void AdsManager.showInterstitialIfAppropriate('pose_preview_exit').finally(() => {
          goBack();
        });
      }}
      onRetake={goBack}
    />
  );
}

function PoseReferenceCameraRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <PoseReferenceCameraScreen
      onBack={() => {
        TrackingManager.studio.clearFlow();
        goBack();
      }}
      onAnalysisComplete={navigation.openPoseMatchReview}
      onOpenPaywall={() => navigation.openPaywall('DirectStore', 'ai_credit_limit')}
    />
  );
}

function PoseMatchReviewRouteScreen() {
  const navigation = useAppNavigation();
  const session = navigation.poseReferenceSession;

  if (!session) {
    return null;
  }

  return (
    <PoseMatchReviewScreen
      session={session}
      onBack={goBack}
      onRetake={goBack}
      onConfirmPoses={(poses, initialPose) => {
        void navigation.openPoseListFromReference(poses, initialPose);
      }}
    />
  );
}

function ImageViewerRouteScreen() {
  const navigation = useAppNavigation();
  const result = navigation.imageViewerResult;

  if (!result) {
    return null;
  }

  return <ImageResultView result={result} onBack={navigation.closeImageViewer} />;
}

export function RootStackNavigator() {
  const { tokens } = useV3Theme();

  return (
    <Stack.Navigator
      initialRouteName="MainTabs"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        gestureEnabled: true,
        fullScreenGestureEnabled: true,
        contentStyle: {
          backgroundColor: tokens.bg,
          flex: 1
        }
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={MainTabsNavigator}
        options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
      />
      <Stack.Screen name="Camera" component={CameraRouteScreen} options={cameraScreenStackOptions} />
      <Stack.Screen name="PoseAssist" component={PoseAssistRouteScreen} />
      <Stack.Screen name="Preview" component={PreviewRouteScreen} />
      <Stack.Screen
        name="Analyzing"
        component={AnalyzingRouteScreen}
        options={{ gestureEnabled: false, animation: 'fade' }}
      />
      <Stack.Screen name="AnalysisResult" component={AnalysisResultRouteScreen} />
      <Stack.Screen
        name="GeneratedResult"
        component={GeneratedResultRouteScreen}
        options={{
          animation: 'slide_from_bottom',
          gestureEnabled: false,
          fullScreenGestureEnabled: false
        }}
      />
      <Stack.Screen
        name="FilmStudio"
        component={FilmStudioRouteScreen}
        options={{
          animation: 'slide_from_bottom',
          gestureEnabled: false,
          fullScreenGestureEnabled: false
        }}
      />
      <Stack.Screen
        name="LiveFilmCamera"
        component={LiveFilmCameraRouteScreen}
        options={cameraScreenStackOptions}
      />
      <Stack.Screen name="RecipeList" component={RecipeListRouteScreen} />
      <Stack.Screen name="RecipeDetail" component={RecipeDetailRouteScreen} />
      <Stack.Screen name="PoseCollection" component={PoseCollectionRouteScreen} />
      <Stack.Screen name="PoseCollectionDetail" component={PoseCollectionDetailRouteScreen} />
      <Stack.Screen name="PoseCapturePreview" component={PoseCapturePreviewRouteScreen} />
      <Stack.Screen
        name="PoseReferenceCamera"
        component={PoseReferenceCameraRouteScreen}
        options={cameraScreenStackOptions}
      />
      <Stack.Screen name="PoseMatchReview" component={PoseMatchReviewRouteScreen} />
      <Stack.Screen
        name="ImageViewer"
        component={ImageViewerRouteScreen}
        options={{ animation: 'slide_from_bottom', presentation: 'fullScreenModal' }}
      />
    </Stack.Navigator>
  );
}
