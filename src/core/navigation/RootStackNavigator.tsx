import { RouteProp, useRoute } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AnalyzingScreen } from '../../features/analysis/AnalyzingScreen';
import { CameraScreen } from '../../features/camera/CameraScreen';
import { HistoryScreen } from '../../features/history/HistoryScreen';
import { HomeScreen } from '../../features/home/HomeScreen';
import { PhotoPreviewScreen } from '../../features/photo-preview/PhotoPreviewScreen';
import { RecipeDetailScreen } from '../../features/photo-recipes/RecipeDetailScreen';
import { RecipeListScreen } from '../../features/photo-recipes/RecipeListScreen';
import { PoseAssistScreen } from '../../features/pose-assist/PoseAssistScreen';
import { PoseCapturePreviewScreen } from '../../features/pose-collection/PoseCapturePreviewScreen';
import { PoseCollectionDetailScreen } from '../../features/pose-collection/PoseCollectionDetailScreen';
import { PoseCollectionScreen } from '../../features/pose-collection/PoseCollectionScreen';
import { AnalysisResultScreen } from '../../features/result/AnalysisResultScreen';
import { GeneratedResultScreen } from '../../features/result/GeneratedResultScreen';
import { ImageResultView } from '../../features/result/ImageResultView';
import { getPhotoRecipe } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { useV3Theme } from '../store/studioThemeStore';
import { useAppNavigation } from './AppNavigationProvider';
import { getRecipeFromResult } from './createFlowResult';
import { goBack, navigate } from './navigationRef';
import { RootStackParamList } from './navigationTypes';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** iOS default for slide_from_bottom is 500ms — shorter for camera open/close. */
const cameraScreenStackOptions = {
  gestureEnabled: false,
  animation: 'slide_from_bottom' as const,
  animationDuration: 300
};

function HomeRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <HomeScreen
      onOpenCamera={navigation.openCamera}
      onImportPhoto={navigation.importPhotoToStudio}
      onOpenMenu={() => {
        void TrackingManager.settings.open();
        navigation.openMenu();
      }}
      onOpenHistory={() => navigation.selectDockTab('saved')}
      onOpenPaywall={() => navigation.openPaywall('Store', 'home_pro_pill')}
      onOpenRecipeList={() => navigation.selectDockTab('films')}
      onOpenRecipeDetail={recipe => navigation.openRecipeDetail(recipe, 'home')}
      onOpenPoseCollection={() => navigation.selectDockTab('poses')}
      onOpenPose={navigation.openFeaturedPose}
      onSelectDockTab={navigation.selectDockTab}
    />
  );
}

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
      onCoachGalleryResultReady={navigation.openCoachDirectResult}
      onOpenPaywall={() => navigation.openPaywall('DirectStore', 'capture_limit_camera')}
      onOpenLockedPosePaywall={poseId => navigation.openPaywall('Store', 'locked_pose', poseId)}
      viewMode={navigation.cameraViewMode}
      pose={navigation.selectedPose}
      onSelectViewMode={mode => {
        if (mode === 'pose') {
          navigation.switchCameraToPose();
        } else {
          navigation.switchPoseToCoachCamera();
        }
      }}
      onPoseChange={navigation.setSelectedPose}
      onPoseCaptured={navigation.openPoseCapturePreview}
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

function HistoryRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <HistoryScreen
      onBack={goBack}
      onOpenResult={navigation.openResultFromHistory}
      onOpenCoachCamera={() => navigation.openCamera({ type: 'coach' }, 'home')}
      onSelectDockTab={navigation.selectDockTab}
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
      onAnalyze={navigation.openSelectedPreviewFlow}
      onOpenRecipes={() => navigation.openRecipeList('home')}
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
      onTryRecommendedPose={pose => void navigation.openRecommendedPoseCamera(pose, 'analysis_result')}
      onReposeRecommendedPose={pose =>
        void navigation.reposeFromAnalysisResult(pose, result, 'analysis_result')
      }
    />
  );
}

function GeneratedResultRouteScreen() {
  const navigation = useAppNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'GeneratedResult'>>();
  const useReposeResult = Boolean(route.params?.useReposeResult);
  const result = useReposeResult ? navigation.reposeResult : navigation.currentResult;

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
      onTryRecommendedPose={pose => void navigation.openRecommendedPoseCamera(pose, 'generated_result')}
      onReposeRecommendedPose={
        !useReposeResult
          ? pose => void navigation.reposeFromAnalysisResult(pose, result, 'generated_result')
          : undefined
      }
      isExternalResult={useReposeResult}
      onOpenRecipeDetail={getRecipeFromResult(result) ? navigation.openCurrentRecipeDetail : undefined}
      openedFromHistory={openedFromHistory}
      canReturnToAnalysis={canReturnToAnalysis}
    />
  );
}

function RecipeListRouteScreen() {
  const navigation = useAppNavigation();
  return (
    <RecipeListScreen
      onBack={goBack}
      onSelectRecipe={recipe => navigation.openRecipeDetail(recipe, 'recipe_list')}
      onOpenPaywall={() => navigation.openPaywall('Store', 'locked_recipe')}
      onOpenCoachCamera={() => navigation.openCamera({ type: 'coach' }, 'home')}
      onSelectDockTab={navigation.selectDockTab}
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
      onReposePose={pose => void navigation.importAndReposePose(pose, 'pose_collection')}
      onOpenCoachCamera={() => navigation.openCamera({ type: 'coach' }, 'home')}
      onOpenPaywall={() => navigation.openPaywall('Store', 'locked_pose')}
      onSelectDockTab={navigation.selectDockTab}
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
      onReposePose={pose => void navigation.importAndReposePose(pose, 'pose_collection_detail')}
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
      onBack={goBack}
      onRetake={goBack}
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
      initialRouteName="Home"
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
      <Stack.Screen name="Home" component={HomeRouteScreen} />
      <Stack.Screen name="Camera" component={CameraRouteScreen} options={cameraScreenStackOptions} />
      <Stack.Screen name="History" component={HistoryRouteScreen} />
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
      <Stack.Screen name="RecipeList" component={RecipeListRouteScreen} />
      <Stack.Screen name="RecipeDetail" component={RecipeDetailRouteScreen} />
      <Stack.Screen name="PoseCollection" component={PoseCollectionRouteScreen} />
      <Stack.Screen name="PoseCollectionDetail" component={PoseCollectionDetailRouteScreen} />
      <Stack.Screen name="PoseCapturePreview" component={PoseCapturePreviewRouteScreen} />
      <Stack.Screen
        name="ImageViewer"
        component={ImageViewerRouteScreen}
        options={{ animation: 'slide_from_bottom', presentation: 'fullScreenModal' }}
      />
    </Stack.Navigator>
  );
}
