import * as ImagePicker from 'expo-image-picker';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { Alert, Platform } from 'react-native';

import { type V3DockTab } from '../../components/v3/FloatingBottomDock';
import { PaywallType } from '../../features/paywall/PaywallScreen';
import { getAllPoses } from '../../features/pose-collection/poseCollectionCatalog';
import { getFeaturedPoses } from '../../features/pose-collection/poseLibrary';
import { LegalDocument } from '../../features/settings/SettingView';
import { AnalysisResult, getFlowType, getStoredGenerationUri, PickedPhoto } from '../../models/analysis';
import { getPhotoAiTool, PhotoAiToolId } from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
import { Pose } from '../../models/pose';
import { AdsManager } from '../../services/ads/AdsManager';
import { getPhotoRecipe } from '../../services/photo-recipes/photoRecipeLibrary';
import { getAiProcessingConsent, setAiProcessingConsent } from '../../services/storage/aiProcessingConsentStorage';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { startTrackedCameraFlow, toTrackingFlowType } from '../../services/tracking/trackingFlow';
import { getFreeCaptureLimit } from '../../services/user/usageLimits';
import { UserManager } from '../../services/user/UserManager';
import { DEFAULT_COACH_MODE, useAnalysisStore } from '../store/analysisStore';
import {
  createDirectToolResult,
  createPhotoRecipeResult,
  getRecipeFromResult
} from './createFlowResult';
import {
  getCurrentRouteName,
  goBack,
  navigate,
  navigationRef,
  popToScreen,
  resetToHome
} from './navigationRef';
import {
  CameraIntent,
  CameraSource,
  CameraViewMode,
  LaunchPaywallSource,
  PoseBrowseSource,
  RootStackParamList,
  routeNameToTrackingScreen
} from './navigationTypes';

interface AppNavigationContextValue {
  selectedPose: Pose | null;
  selectedRecipe: PhotoRecipe | null;
  imageViewerResult: AnalysisResult | null;
  menuOpen: boolean;
  paywallOpen: boolean;
  paywallType: PaywallType;
  legalDocument: LegalDocument | null;
  cameraIntent: CameraIntent;
  cameraSource: CameraSource;
  cameraViewMode: CameraViewMode;
  poseBrowseSource: PoseBrowseSource;
  currentResult: AnalysisResult | null;
  goHome: () => void;
  openHome: () => void;
  selectDockTab: (tab: V3DockTab) => void;
  coachReferenceUri: string | null;
  handleCoachReferenceCreated: (uri: string) => void;
  openRetakeCapture: (referenceUri: string) => void;
  openAnalysisResult: (result?: AnalysisResult, openedFromHistory?: boolean) => void;
  openGeneratedResult: (
    suggestionIndex: number,
    result?: AnalysisResult,
    openedFromHistory?: boolean
  ) => void;
  openResultFromHistory: (result: AnalysisResult) => void;
  openCamera: (intent?: CameraIntent, source?: CameraSource) => void;
  importPhotoToStudio: (initialToolId?: PhotoAiToolId) => Promise<void>;
  importAndGenerateRecipe: (recipe: PhotoRecipe) => Promise<void>;
  switchCameraToPose: () => void;
  switchPoseToCoachCamera: () => void;
  openSelectedPreviewFlow: () => void;
  openHistory: () => void;
  openPreview: () => void;
  openRecipeList: (source?: 'home') => void;
  openRecipeDetail: (recipe: PhotoRecipe, source?: string) => void;
  openCurrentRecipeDetail: () => void;
  generateRecipe: (recipe: PhotoRecipe) => Promise<void>;
  handleSelectRecipeFromList: (recipe: PhotoRecipe) => void;
  handlePhotoSelected: () => void;
  handleGeneratedResultBack: () => void;
  openPoseCollection: (source?: 'home' | 'collection') => void;
  openPoseCollectionDetail: (collectionId: string, initialPoseId?: string) => void;
  openPoseFromBrowse: (pose: Pose, source?: PoseBrowseSource) => Promise<void>;
  openFeaturedPose: (pose: Pose) => void;
  openPoseCapturePreview: (photoUri: string) => void;
  finishPoseCapture: () => void;
  returnFromPoseBrowse: () => void;
  openPaywall: (type?: PaywallType, source?: string) => void;
  closePaywall: () => void;
  openPaywallFromSettings: () => void;
  openLegalFromSettings: (document: LegalDocument) => void;
  closeLegalDocument: () => void;
  closeMenu: () => void;
  openMenu: () => void;
  closeImageViewer: () => void;
  setSelectedPose: (pose: Pose | null) => void;
  setInitialCollectionPoseId: (poseId: string | null) => void;
  initialCollectionPoseId: string | null;
}

const AppNavigationContext = createContext<AppNavigationContextValue | null>(null);

export function useAppNavigation() {
  const context = useContext(AppNavigationContext);
  if (!context) {
    throw new Error('useAppNavigation must be used within AppNavigationProvider');
  }
  return context;
}

interface Props {
  children: ReactNode;
  launchPaywallSource?: LaunchPaywallSource | null;
}

export function AppNavigationProvider({ children, launchPaywallSource = null }: Props) {
  const [selectedPose, setSelectedPose] = useState<Pose | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<PhotoRecipe | null>(null);
  const [initialCollectionPoseId, setInitialCollectionPoseId] = useState<string | null>(null);
  const [poseBrowseSource, setPoseBrowseSource] = useState<PoseBrowseSource>('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallType, setPaywallType] = useState<PaywallType>('DirectStore');
  const [legalDocument, setLegalDocument] = useState<LegalDocument | null>(null);
  const [imageViewerResult, setImageViewerResult] = useState<AnalysisResult | null>(null);
  const [cameraIntent, setCameraIntent] = useState<CameraIntent>({ type: 'coach' });
  const [cameraSource, setCameraSource] = useState<CameraSource>('home');
  const [cameraViewMode, setCameraViewMode] = useState<CameraViewMode>('coach');
  const [coachReferenceUri, setCoachReferenceUri] = useState<string | null>(null);

  const hydrateHistory = useAnalysisStore(state => state.hydrateHistory);
  const clearCurrent = useAnalysisStore(state => state.clearCurrent);
  const currentResult = useAnalysisStore(state => state.currentResult);
  const setCurrentResult = useAnalysisStore(state => state.setCurrentResult);

  useEffect(() => {
    void hydrateHistory();
    void UserManager.refresh();
  }, [hydrateHistory]);

  const openPaywall = useCallback((type: PaywallType = 'DirectStore', source?: string) => {
    void TrackingManager.paywall.opened(source ?? routeNameToTrackingScreen(getCurrentRouteName()), type);
    setPaywallType(type);
    setPaywallOpen(true);
  }, []);

  const ensureLibraryCaptureAllowed = useCallback(async (): Promise<boolean> => {
    await UserManager.ensureReady();
    if (!UserManager.canStartCapture()) {
      const limit = getFreeCaptureLimit();
      Alert.alert(
        'Unlock unlimited captures',
        `Free users can process up to ${limit} photos. Upgrade to ShotCoach PRO for unlimited studio access.`,
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Upgrade', onPress: () => openPaywall('DirectStore', 'capture_limit') }
        ]
      );
      return false;
    }
    return true;
  }, [openPaywall]);

  const pickGalleryPhoto = useCallback(async (): Promise<PickedPhoto | null> => {
    if (!(await ensureLibraryCaptureAllowed())) {
      return null;
    }

    if (Platform.OS !== 'android') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        void TrackingManager.flow.photoRejected('permission_denied');
        Alert.alert('Permission needed', 'Please allow photo library access to import an image.');
        return null;
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1
    });

    if (result.canceled || !result.assets?.[0]) {
      return null;
    }

    const asset = result.assets[0];
    if (asset.width < 512 || asset.height < 512) {
      void TrackingManager.flow.photoRejected('too_small');
      Alert.alert('Image too small', 'Please choose a photo at least 512px wide and tall.');
      return null;
    }

    const picked: PickedPhoto = {
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      fileName: asset.fileName ?? undefined,
      mimeType: asset.mimeType ?? 'image/jpeg',
      fileSize: asset.fileSize
    };

    await UserManager.trackCaptureStarted();
    void TrackingManager.flow.photoSelected('gallery');
    useAnalysisStore.getState().setCurrentPhoto(picked);
    return picked;
  }, [ensureLibraryCaptureAllowed]);

  const goHome = useCallback(() => {
    void TrackingManager.flow.abandon();
    clearCurrent();
    setCoachReferenceUri(null);
    resetToHome();
  }, [clearCurrent]);

  const openHome = useCallback(() => {
    setCoachReferenceUri(null);
    resetToHome();
  }, []);

  const openAnalysisResult = useCallback(
    (result?: AnalysisResult, openedFromHistory = false) => {
      if (result) {
        void TrackingManager.flow.analysisResultViewed(result.suggestions.length);
        setCurrentResult(result);
      }
      navigate('AnalysisResult', { openedFromHistory });
    },
    [setCurrentResult]
  );

  const openGeneratedResult = useCallback(
    (suggestionIndex: number, result?: AnalysisResult, openedFromHistory = false) => {
      const activeResult = result ?? currentResult;
      if (activeResult) {
        void TrackingManager.flow.suggestionSelected(suggestionIndex, activeResult.suggestions.length);
      }
      if (result) {
        setCurrentResult(result);
      }
      navigate('GeneratedResult', {
        suggestionIndex,
        openedFromHistory,
        canReturnToAnalysis: !openedFromHistory
      });
    },
    [currentResult, setCurrentResult]
  );

  const openResultFromHistory = useCallback((result: AnalysisResult) => {
    void TrackingManager.history.itemOpened(toTrackingFlowType(getFlowType(result)));
    setImageViewerResult(result);
    navigate('ImageViewer');
  }, []);

  const navigateToCamera = useCallback((params: RootStackParamList['Camera']) => {
    if (popToScreen('Camera', params, { merge: true })) {
      return;
    }
    navigate('Camera', params);
  }, []);

  const openCamera = useCallback(
    (intent: CameraIntent = { type: 'coach' }, source: CameraSource = 'home') => {
      console.log('[ShotCoach][Navigator][open-camera]', {
        source,
        intentType: intent.type,
        recipeId: intent.type === 'recipe' ? intent.recipeId : undefined,
        toolId: intent.type === 'tool' ? intent.toolId : undefined
      });
      const nextReferenceImageUri =
        intent.type === 'coach' && source === 'home'
          ? null
          : intent.type === 'coach'
            ? coachReferenceUri
            : null;
      if (intent.type === 'coach' && source === 'home') {
        setCoachReferenceUri(null);
      }
      setCameraIntent(intent);
      setCameraSource(source);
      setCameraViewMode('coach');
      startTrackedCameraFlow(intent, source);
      navigateToCamera({
        intent,
        source,
        initialMode: 'coach',
        referenceImageUri: nextReferenceImageUri
      });
    },
    [coachReferenceUri, navigateToCamera]
  );

  const importPhotoToStudio = useCallback(
    async (initialToolId: PhotoAiToolId = 'ai_coach') => {
      const picked = await pickGalleryPhoto();
      if (!picked) return;
      useAnalysisStore.getState().setSelectedPhotoAiTool(initialToolId);
      setCameraIntent(
        initialToolId === 'ai_coach' ? { type: 'coach' } : { type: 'tool', toolId: initialToolId }
      );
      setCameraSource('home');
      navigate('Preview');
    },
    [pickGalleryPhoto]
  );

  const handleCoachReferenceCreated = useCallback((uri: string) => {
    setCoachReferenceUri(uri);
  }, []);

  const openRetakeCapture = useCallback(
    (_referenceUri: string) => {
      clearCurrent();
      setCoachReferenceUri(null);
      setCameraViewMode('coach');

      const cameraParams = {
        intent: cameraIntent,
        source: cameraSource,
        initialMode: 'coach' as const,
        referenceImageUri: null
      };

      if (popToScreen('Camera', cameraParams, { merge: true })) {
        return;
      }

      setCameraIntent(cameraIntent);
      setCameraSource(cameraSource);
      startTrackedCameraFlow(cameraIntent, cameraSource);
      navigate('Camera', cameraParams);
    },
    [cameraIntent, cameraSource, clearCurrent]
  );

  const openSelectedPreviewFlow = useCallback(() => {
    const {
      currentPhoto: latestPhoto,
      selectedPhotoAiInstruction: latestInstruction,
      selectedPhotoAiTool: latestToolId
    } = useAnalysisStore.getState();
    const tool = getPhotoAiTool(latestToolId);
    if (tool.id === 'ai_coach') {
      navigate('Analyzing');
      return;
    }

    if (!latestPhoto) {
      openHome();
      return;
    }

    setCurrentResult(createDirectToolResult(latestPhoto, tool, latestInstruction));
    navigate('GeneratedResult', {
      suggestionIndex: 0,
      openedFromHistory: false,
      canReturnToAnalysis: false
    });
  }, [openHome, setCurrentResult]);

  const openHistory = useCallback(() => {
    void TrackingManager.history.opened();
    navigate('History');
  }, []);

  const openPreview = useCallback(() => {
    navigate('Preview');
  }, []);

  const openRecipeList = useCallback((source: 'home' = 'home') => {
    void TrackingManager.flow.recipeListOpened(source);
    navigate('RecipeList', { source });
  }, []);

  const openRecipeDetail = useCallback((recipe: PhotoRecipe, source = 'recipe_list') => {
    void TrackingManager.recipe.detailOpened(recipe.id, source);
    setSelectedRecipe(recipe);
    navigate('RecipeDetail', { recipeId: recipe.id });
  }, []);

  const openCurrentRecipeDetail = useCallback(() => {
    const recipe = getRecipeFromResult(useAnalysisStore.getState().currentResult);
    if (!recipe) return;
    setSelectedRecipe(recipe);
    navigate('RecipeDetail', { recipeId: recipe.id, returnToGeneratedResult: true });
  }, []);

  const startRecipeGeneration = useCallback(
    (recipe: PhotoRecipe) => {
      void TrackingManager.flow.generationStarted({ recipe_id: recipe.id });
      const latestPhoto = useAnalysisStore.getState().currentPhoto;
      if (!latestPhoto) {
        openHome();
        return;
      }
      setSelectedRecipe(recipe);
      setCurrentResult(createPhotoRecipeResult(latestPhoto, recipe));
      navigate('GeneratedResult', {
        suggestionIndex: 0,
        openedFromHistory: false,
        canReturnToAnalysis: false
      });
    },
    [openHome, setCurrentResult]
  );

  const generateRecipe = useCallback(
    async (recipe: PhotoRecipe) => {
      const consentValue = await getAiProcessingConsent();
      if (consentValue) {
        startRecipeGeneration(recipe);
        return;
      }

      Alert.alert(
        'AI Processing Notice',
        'To apply Film Recipes, the selected photo and recipe parameters will be securely sent to OpenAI for processing.',
        [
          {
            text: 'Cancel',
            style: 'cancel',
            onPress: () => {
              void TrackingManager.consent.aiProcessingDeclined('photo_recipe');
            }
          },
          {
            text: 'Continue',
            onPress: () => {
              void TrackingManager.consent.aiProcessingAccepted('photo_recipe');
              void setAiProcessingConsent().then(() => startRecipeGeneration(recipe));
            }
          }
        ]
      );
      void TrackingManager.consent.aiProcessingShown('photo_recipe');
    },
    [startRecipeGeneration]
  );

  const importAndGenerateRecipe = useCallback(
    async (recipe: PhotoRecipe) => {
      if (!UserManager.canUseRecipe(recipe.id)) {
        openPaywall('Store', 'recipe_detail');
        return;
      }
      const existingPhoto = useAnalysisStore.getState().currentPhoto;
      if (existingPhoto) {
        await generateRecipe(recipe);
        return;
      }
      const picked = await pickGalleryPhoto();
      if (!picked) return;
      await generateRecipe(recipe);
    },
    [generateRecipe, openPaywall, pickGalleryPhoto]
  );

  const handleSelectRecipeFromList = useCallback(
    (recipe: PhotoRecipe) => {
      if (!UserManager.canUseRecipe(recipe.id)) {
        openPaywall('Store', 'recipe_list');
        return;
      }
      void TrackingManager.flow.recipeSelected(recipe.id, 'recipe_list');
      clearCurrent();
      openCamera({ type: 'recipe', recipeId: recipe.id }, 'recipeList');
    },
    [clearCurrent, openCamera, openPaywall]
  );

  const handlePhotoSelected = useCallback(() => {
    if (cameraIntent.type === 'coach') {
      useAnalysisStore.getState().setSelectedPhotoAiTool('ai_coach');
      const analysisState = useAnalysisStore.getState();
      const capturedPhoto = analysisState.currentPhoto;
      const existingCoachResult = analysisState.currentResult;
      const coachReferenceImageUri =
        coachReferenceUri ??
        (existingCoachResult ? getStoredGenerationUri(existingCoachResult, 0) : undefined) ??
        existingCoachResult?.generatedImageUri;

      if (!capturedPhoto || !coachReferenceImageUri) {
        openHome();
        return;
      }

      const coachCaptureResult: AnalysisResult = {
        analysisId: `direct_coach:${DEFAULT_COACH_MODE}`,
        flowType: 'aiCoach',
        overallAssessment: 'Visual guidance generated by AI Coach.',
        suggestions: [
          {
            title: 'Direct Image Coach',
            concept: 'AI generated visual guidance overlay',
            changes: ['Visual overlay applied'],
            image_prompt: ''
          }
        ],
        createdAt: new Date().toISOString(),
        originalImageUri: capturedPhoto.uri,
        originalImageMimeType: capturedPhoto.mimeType,
        generatedImageUri: coachReferenceImageUri,
        suggestionGenerations: [{ suggestionIndex: 0, generatedImageUri: coachReferenceImageUri }],
        selectedSuggestionIndex: 0
      };
      setCurrentResult(coachCaptureResult);
      navigate('GeneratedResult', {
        suggestionIndex: 0,
        openedFromHistory: false,
        canReturnToAnalysis: false
      });
    } else if (cameraIntent.type === 'tool') {
      useAnalysisStore.getState().setSelectedPhotoAiTool(cameraIntent.toolId);
      openPreview();
    } else if (cameraIntent.type === 'recipe') {
      if (cameraIntent.recipeId === 'all') {
        openRecipeList('home');
      } else {
        const recipe = getPhotoRecipe(cameraIntent.recipeId);
        if (recipe) startRecipeGeneration(recipe);
      }
    }
  }, [
    cameraIntent,
    coachReferenceUri,
    openHome,
    openPreview,
    openRecipeList,
    setCurrentResult,
    startRecipeGeneration
  ]);

  const handleGeneratedResultBack = useCallback(() => {
    goBack();
  }, []);

  const openPoseCollection = useCallback((source: 'home' | 'collection' = 'home') => {
    setInitialCollectionPoseId(null);
    setPoseBrowseSource(source);
    void TrackingManager.pose.collectionOpened(source);
    navigate('PoseCollection', { source });
  }, []);

  const selectDockTab = useCallback(
    (tab: V3DockTab) => {
      if (!navigationRef.isReady()) return;
      if (tab === 'home') {
        openHome();
        return;
      }
      if (tab === 'poses') {
        setInitialCollectionPoseId(null);
        setPoseBrowseSource('home');
        void TrackingManager.pose.collectionOpened('home');
        navigationRef.reset({
          index: 1,
          routes: [{ name: 'Home' }, { name: 'PoseCollection', params: { source: 'home' } }]
        });
        return;
      }
      if (tab === 'films') {
        void TrackingManager.flow.recipeListOpened('home');
        navigationRef.reset({
          index: 1,
          routes: [{ name: 'Home' }, { name: 'RecipeList', params: { source: 'home' } }]
        });
        return;
      }
      if (tab === 'saved') {
        void TrackingManager.history.opened();
        navigationRef.reset({
          index: 1,
          routes: [{ name: 'Home' }, { name: 'History' }]
        });
      }
    },
    [openHome]
  );

  const openPoseCollectionDetail = useCallback(
    (collectionId: string, initialPoseId?: string) => {
      setInitialCollectionPoseId(initialPoseId ?? null);
      navigate('PoseCollectionDetail', {
        collectionId,
        initialPoseId,
        browseSource: poseBrowseSource
      });
    },
    [poseBrowseSource]
  );

  const returnFromPoseBrowse = useCallback(() => {
    if (poseBrowseSource === 'home') {
      openHome();
      return;
    }
    if (!navigationRef.isReady()) {
      return;
    }
    if (selectedPose?.collectionId) {
      navigationRef.reset({
        index: 2,
        routes: [
          { name: 'Home' },
          { name: 'PoseCollection', params: { source: 'collection' } },
          {
            name: 'PoseCollectionDetail',
            params: {
              collectionId: selectedPose.collectionId,
              browseSource: 'collection'
            }
          }
        ]
      });
      return;
    }
    navigationRef.reset({
      index: 1,
      routes: [{ name: 'Home' }, { name: 'PoseCollection', params: { source: 'collection' } }]
    });
  }, [openHome, poseBrowseSource, selectedPose]);

  const openPoseFromBrowse = useCallback(async (pose: Pose, source: PoseBrowseSource = 'collection') => {
    if (!pose.overlayImage) {
      Alert.alert('Guide coming soon', 'This pose overlay is not available yet.');
      return;
    }
    await AdsManager.showInterstitialIfAppropriate('pose_entry', {
      pose_id: pose.id,
      source
    });
    setSelectedPose(pose);
    setPoseBrowseSource(source);
    setCoachReferenceUri(null);
    setCameraIntent({ type: 'coach' });
    setCameraSource('home');
    setCameraViewMode('pose');
    void TrackingManager.pose.cameraOpened(pose.id, source);
    void TrackingManager.screen.view('poseCamera');
    navigateToCamera({
      intent: { type: 'coach' },
      source: 'home',
      initialMode: 'pose',
      referenceImageUri: null
    });
  }, [navigateToCamera]);

  const switchCameraToPose = useCallback(() => {
    const fallbackPose =
      (selectedPose?.overlayImage ? selectedPose : null) ??
      getFeaturedPoses(10).find(entry => entry.overlayImage) ??
      getAllPoses().find(entry => entry.status === 'published' && entry.overlayImage) ??
      null;
    if (!fallbackPose) {
      openPoseCollection('home');
      return;
    }
    setSelectedPose(fallbackPose);
    setCameraViewMode('pose');
    void TrackingManager.pose.cameraOpened(fallbackPose.id, 'home');
    void TrackingManager.screen.view('poseCamera');
  }, [openPoseCollection, selectedPose]);

  const switchPoseToCoachCamera = useCallback(() => {
    setCameraIntent({ type: 'coach' });
    setCameraSource('home');
    setCameraViewMode('coach');
    startTrackedCameraFlow({ type: 'coach' }, 'home');
    void TrackingManager.screen.view('camera');
  }, []);

  const openFeaturedPose = useCallback(
    (pose: Pose) => {
      void openPoseFromBrowse(pose, 'home');
    },
    [openPoseFromBrowse]
  );

  const openPoseCapturePreview = useCallback(
    (photoUri: string) => {
      if (selectedPose) {
        void TrackingManager.pose.captured(selectedPose.id);
      }
      navigate('PoseCapturePreview', { photoUri });
    },
    [selectedPose]
  );

  const finishPoseCapture = useCallback(() => {
    if (selectedPose) {
      void TrackingManager.pose.previewUsed(selectedPose.id);
    }
    void TrackingManager.flow.end('completed');
    returnFromPoseBrowse();
  }, [returnFromPoseBrowse, selectedPose]);

  useEffect(() => {
    if (!launchPaywallSource) {
      return;
    }

    if (launchPaywallSource === 'app_open' && UserManager.getState().isPremium) {
      return;
    }

    const timeoutId = setTimeout(() => {
      openPaywall('DirectStore', launchPaywallSource);
    }, 350);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [launchPaywallSource, openPaywall]);

  const closePaywall = useCallback(() => {
    void TrackingManager.paywall.dismissed(routeNameToTrackingScreen(getCurrentRouteName()));
    setPaywallOpen(false);
    void UserManager.refresh();
  }, []);

  const openPaywallFromSettings = useCallback(() => {
    openPaywall('Store', 'settings');
  }, [openPaywall]);

  const openLegalFromSettings = useCallback((document: LegalDocument) => {
    setLegalDocument(document);
  }, []);

  const closeLegalDocument = useCallback(() => {
    setLegalDocument(null);
  }, []);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const openMenu = useCallback(() => setMenuOpen(true), []);

  const closeImageViewer = useCallback(() => {
    setImageViewerResult(null);
    goBack();
  }, []);

  const value = useMemo<AppNavigationContextValue>(
    () => ({
      selectedPose,
      selectedRecipe,
      imageViewerResult,
      menuOpen,
      paywallOpen,
      paywallType,
      legalDocument,
      cameraIntent,
      cameraSource,
      cameraViewMode,
      poseBrowseSource,
      currentResult: currentResult ?? null,
      goHome,
      openHome,
      selectDockTab,
      coachReferenceUri,
      handleCoachReferenceCreated,
      openRetakeCapture,
      openAnalysisResult,
      openGeneratedResult,
      openResultFromHistory,
      openCamera,
      importPhotoToStudio,
      importAndGenerateRecipe,
      switchCameraToPose,
      switchPoseToCoachCamera,
      openSelectedPreviewFlow,
      openHistory,
      openPreview,
      openRecipeList,
      openRecipeDetail,
      openCurrentRecipeDetail,
      generateRecipe,
      handleSelectRecipeFromList,
      handlePhotoSelected,
      handleGeneratedResultBack,
      openPoseCollection,
      openPoseCollectionDetail,
      openPoseFromBrowse,
      openFeaturedPose,
      openPoseCapturePreview,
      finishPoseCapture,
      returnFromPoseBrowse,
      openPaywall,
      closePaywall,
      openPaywallFromSettings,
      openLegalFromSettings,
      closeLegalDocument,
      closeMenu,
      openMenu,
      closeImageViewer,
      setSelectedPose,
      setInitialCollectionPoseId,
      initialCollectionPoseId
    }),
    [
      selectedPose,
      selectedRecipe,
      imageViewerResult,
      menuOpen,
      paywallOpen,
      paywallType,
      legalDocument,
      cameraIntent,
      cameraSource,
      cameraViewMode,
      poseBrowseSource,
      currentResult,
      goHome,
      openHome,
      selectDockTab,
      coachReferenceUri,
      handleCoachReferenceCreated,
      openRetakeCapture,
      openAnalysisResult,
      openGeneratedResult,
      openResultFromHistory,
      openCamera,
      importPhotoToStudio,
      importAndGenerateRecipe,
      switchCameraToPose,
      switchPoseToCoachCamera,
      openSelectedPreviewFlow,
      openHistory,
      openPreview,
      openRecipeList,
      openRecipeDetail,
      openCurrentRecipeDetail,
      generateRecipe,
      handleSelectRecipeFromList,
      handlePhotoSelected,
      handleGeneratedResultBack,
      openPoseCollection,
      openPoseCollectionDetail,
      openPoseFromBrowse,
      openFeaturedPose,
      openPoseCapturePreview,
      finishPoseCapture,
      returnFromPoseBrowse,
      openPaywall,
      closePaywall,
      openPaywallFromSettings,
      openLegalFromSettings,
      closeLegalDocument,
      closeMenu,
      openMenu,
      closeImageViewer,
      initialCollectionPoseId
    ]
  );

  return <AppNavigationContext.Provider value={value}>{children}</AppNavigationContext.Provider>;
}
