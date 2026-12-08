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
import { evaluatePoseCompatibility } from '../../services/coach/poseCompatibility';
import { getPhotoRecipe } from '../../services/photo-recipes/photoRecipeLibrary';
import { getAiProcessingConsent, setAiProcessingConsent } from '../../services/storage/aiProcessingConsentStorage';
import {
  FlowEntrySource,
  PaywallDismissMethod,
  PaywallSource,
  TrackingManager
} from '../../services/tracking/TrackingManager';
import { TrackingScreenName } from '../../services/tracking/trackingTypes';
import { startTrackedCameraFlow, toTrackingFlowType } from '../../services/tracking/trackingFlow';
import { getFreeCaptureLimit } from '../../services/user/usageLimits';
import { UserManager } from '../../services/user/UserManager';
import { DEFAULT_COACH_MODE, useAnalysisStore } from '../store/analysisStore';
import {
  createDirectToolResult,
  createPhotoRecipeResult,
  createPoseReposeResult,
  getRecipeFromResult
} from './createFlowResult';
import {
  goBack,
  navigate,
  navigationRef,
  popToScreen,
  push,
  resetToHome
} from './navigationRef';
import {
  CameraIntent,
  CameraSource,
  CameraViewMode,
  LaunchPaywallSource,
  PoseBrowseSource,
  RootStackParamList
} from './navigationTypes';

interface AppNavigationContextValue {
  selectedPose: Pose | null;
  selectedRecipe: PhotoRecipe | null;
  imageViewerResult: AnalysisResult | null;
  menuOpen: boolean;
  paywallOpen: boolean;
  paywallType: PaywallType;
  paywallSource: PaywallSource;
  paywallTriggerItemId?: string;
  legalDocument: LegalDocument | null;
  cameraIntent: CameraIntent;
  cameraSource: CameraSource;
  cameraViewMode: CameraViewMode;
  poseBrowseSource: PoseBrowseSource;
  currentResult: AnalysisResult | null;
  reposeResult: AnalysisResult | null;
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
  openCoachDirectResult: (result: AnalysisResult) => void;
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
  openRecommendedPoseCamera: (
    pose: Pose,
    sourceScreen: 'analysis_result' | 'generated_result'
  ) => Promise<void>;
  reposeFromAnalysisResult: (
    pose: Pose,
    sourceResult: AnalysisResult,
    sourceScreen: 'analysis_result' | 'generated_result'
  ) => Promise<void>;
  importAndReposePose: (
    pose: Pose,
    sourceScreen?: 'pose_collection' | 'pose_collection_detail'
  ) => Promise<void>;
  openFeaturedPose: (pose: Pose) => void;
  openPoseCapturePreview: (photoUri: string) => void;
  finishPoseCapture: () => void;
  returnFromPoseBrowse: () => void;
  openPaywall: (type?: PaywallType, source?: PaywallSource, triggerItemId?: string) => void;
  closePaywall: (dismissMethod?: PaywallDismissMethod) => void;
  openPaywallFromSettings: (source?: 'settings_banner' | 'settings_row') => void;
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
  const [paywallSource, setPaywallSource] = useState<PaywallSource>('unknown');
  const [paywallTriggerItemId, setPaywallTriggerItemId] = useState<string | undefined>(undefined);
  const [legalDocument, setLegalDocument] = useState<LegalDocument | null>(null);
  const [imageViewerResult, setImageViewerResult] = useState<AnalysisResult | null>(null);
  const [cameraIntent, setCameraIntent] = useState<CameraIntent>({ type: 'coach' });
  const [cameraSource, setCameraSource] = useState<CameraSource>('home');
  const [cameraViewMode, setCameraViewMode] = useState<CameraViewMode>('coach');
  const [coachReferenceUri, setCoachReferenceUri] = useState<string | null>(null);
  const [reposeResult, setReposeResult] = useState<AnalysisResult | null>(null);

  const hydrateHistory = useAnalysisStore(state => state.hydrateHistory);
  const clearCurrent = useAnalysisStore(state => state.clearCurrent);
  const currentResult = useAnalysisStore(state => state.currentResult);
  const setCurrentResult = useAnalysisStore(state => state.setCurrentResult);

  useEffect(() => {
    void hydrateHistory();
    void UserManager.refresh();
  }, [hydrateHistory]);

  const openPaywall = useCallback(
    (type: PaywallType = 'DirectStore', source: PaywallSource = 'unknown', triggerItemId?: string) => {
      setPaywallType(type);
      setPaywallSource(source);
      setPaywallTriggerItemId(triggerItemId);
      setPaywallOpen(true);
    },
    []
  );

  const ensureLibraryCaptureAllowed = useCallback(async (): Promise<boolean> => {
    await UserManager.ensureReady();
    if (!UserManager.canStartCapture()) {
      const state = UserManager.getState();
      const limit = getFreeCaptureLimit();
      void TrackingManager.gate.hit('capture_limit', 'home', undefined, state.freeCaptureCount);
      Alert.alert(
        'Unlock unlimited captures',
        `Free users can process up to ${limit} photos. Upgrade to ShotCoach PRO for unlimited studio access.`,
        [
          {
            text: 'Not now',
            style: 'cancel',
            onPress: () => {
              void TrackingManager.gate.action('capture_limit', 'dismiss');
            }
          },
          {
            text: 'Upgrade',
            onPress: () => {
              void TrackingManager.gate.action('capture_limit', 'upgrade');
              openPaywall('DirectStore', 'capture_limit_gallery');
            }
          }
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
        void TrackingManager.studio.photoRejected('permission_denied');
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
      void TrackingManager.studio.photoRejected('picker_cancelled');
      return null;
    }

    const asset = result.assets[0];
    if (asset.width < 512 || asset.height < 512) {
      void TrackingManager.studio.photoRejected('too_small');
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

    void TrackingManager.studio.photoAcquired('gallery');
    useAnalysisStore.getState().setCurrentPhoto(picked);
    return picked;
  }, [ensureLibraryCaptureAllowed]);

  const goHome = useCallback(() => {
    TrackingManager.studio.clearFlow();
    clearCurrent();
    setCoachReferenceUri(null);
    resetToHome();
  }, [clearCurrent]);

  const openHome = useCallback(() => {
    TrackingManager.studio.clearFlow();
    setCoachReferenceUri(null);
    resetToHome();
  }, []);

  const openAnalysisResult = useCallback(
    (result?: AnalysisResult, openedFromHistory = false) => {
      if (result) {
        setCurrentResult(result);
      }
      navigate('AnalysisResult', { openedFromHistory });
    },
    [setCurrentResult]
  );

  const openGeneratedResult = useCallback(
    (suggestionIndex: number, result?: AnalysisResult, openedFromHistory = false) => {
      if (result) {
        setCurrentResult(result);
      }
      navigate('GeneratedResult', {
        suggestionIndex,
        openedFromHistory,
        canReturnToAnalysis: !openedFromHistory
      });
    },
    [setCurrentResult]
  );

  const openCoachDirectResult = useCallback(
    (result: AnalysisResult) => {
      setCoachReferenceUri(null);
      setCurrentResult(result);
      navigate('GeneratedResult', {
        suggestionIndex: 0,
        openedFromHistory: false,
        canReturnToAnalysis: false
      });
    },
    [setCurrentResult]
  );

  const openResultFromHistory = useCallback((result: AnalysisResult) => {
    const rawId = result.sourceAnalysisId ?? result.analysisId;
    const itemId = rawId.includes(':') ? rawId.split(':')[1] : undefined;
    void TrackingManager.history.itemOpen(toTrackingFlowType(getFlowType(result)), itemId);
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
      const entrySource: FlowEntrySource = source === 'recipeList' ? 'recipe_list' : 'home_hero';
      startTrackedCameraFlow(intent, entrySource);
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
      void TrackingManager.studio.startFlow(
        initialToolId === 'ai_coach' ? 'ai_coach_critique' : 'darkroom_tool',
        initialToolId === 'ai_coach' ? 'home_import' : 'home_darkroom',
        initialToolId === 'ai_coach' ? undefined : initialToolId
      );
      const picked = await pickGalleryPhoto();
      if (!picked) {
        TrackingManager.studio.clearFlow();
        return;
      }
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
        startTrackedCameraFlow(cameraIntent, 'retake');
        return;
      }

      setCameraIntent(cameraIntent);
      setCameraSource(cameraSource);
      startTrackedCameraFlow(cameraIntent, 'retake');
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

    if (!UserManager.canStartCapture()) {
      void TrackingManager.gate.hit(
        'capture_limit',
        'photo_preview',
        tool.id,
        UserManager.getState().freeCaptureCount
      );
      openPaywall('DirectStore', 'capture_limit_gallery', tool.id);
      return;
    }

    setCurrentResult(createDirectToolResult(latestPhoto, tool, latestInstruction));
    navigate('GeneratedResult', {
      suggestionIndex: 0,
      openedFromHistory: false,
      canReturnToAnalysis: false
    });
  }, [openHome, openPaywall, setCurrentResult]);

  const openHistory = useCallback(() => {
    void TrackingManager.history.open();
    navigate('History');
  }, []);

  const openPreview = useCallback(() => {
    navigate('Preview');
  }, []);

  const openRecipeList = useCallback((source: 'home' = 'home') => {
    void TrackingManager.studio.recipeListView(source);
    navigate('RecipeList', { source });
  }, []);

  const openRecipeDetail = useCallback((recipe: PhotoRecipe, source = 'recipe_list') => {
    void TrackingManager.studio.recipeDetailView(recipe.id, source);
    setSelectedRecipe(recipe);
    navigate('RecipeDetail', { recipeId: recipe.id });
  }, []);

  const openCurrentRecipeDetail = useCallback(() => {
    const recipe = getRecipeFromResult(useAnalysisStore.getState().currentResult);
    if (!recipe) return;
    void TrackingManager.studio.recipeDetailView(recipe.id, 'generated_result');
    setSelectedRecipe(recipe);
    navigate('RecipeDetail', { recipeId: recipe.id, returnToGeneratedResult: true });
  }, []);

  const startRecipeGeneration = useCallback(
    (recipe: PhotoRecipe) => {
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
              void TrackingManager.studio.consentDecision('photo_recipe', 'declined');
            }
          },
          {
            text: 'Continue',
            onPress: () => {
              void TrackingManager.studio.consentDecision('photo_recipe', 'accepted');
              void setAiProcessingConsent().then(() => startRecipeGeneration(recipe));
            }
          }
        ]
      );
      void TrackingManager.studio.consentPrompt('photo_recipe');
    },
    [startRecipeGeneration]
  );

  const importAndGenerateRecipe = useCallback(
    async (recipe: PhotoRecipe) => {
      if (!UserManager.canUseRecipe(recipe.id)) {
        void TrackingManager.gate.hit('locked_recipe', 'recipe_detail', recipe.id);
        openPaywall('Store', 'locked_recipe', recipe.id);
        return;
      }
      void TrackingManager.studio.startFlow('photo_recipe', 'recipe_detail', recipe.id);
      const existingPhoto = useAnalysisStore.getState().currentPhoto;
      if (existingPhoto) {
        if (!(await ensureLibraryCaptureAllowed())) {
          TrackingManager.studio.clearFlow();
          return;
        }
        await generateRecipe(recipe);
        return;
      }
      const picked = await pickGalleryPhoto();
      if (!picked) {
        TrackingManager.studio.clearFlow();
        return;
      }
      await generateRecipe(recipe);
    },
    [ensureLibraryCaptureAllowed, generateRecipe, openPaywall, pickGalleryPhoto]
  );

  const handleSelectRecipeFromList = useCallback(
    (recipe: PhotoRecipe) => {
      if (!UserManager.canUseRecipe(recipe.id)) {
        void TrackingManager.gate.hit('locked_recipe', 'recipe_list', recipe.id);
        openPaywall('Store', 'locked_recipe', recipe.id);
        return;
      }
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
    void AdsManager.showInterstitialIfAppropriate('result_exit').finally(() => {
      goBack();
    });
  }, []);

  const openPoseCollection = useCallback((source: 'home' | 'collection' = 'home') => {
    setInitialCollectionPoseId(null);
    setPoseBrowseSource(source);
    void TrackingManager.studio.poseCollectionView(source);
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
        TrackingManager.studio.clearFlow();
        setInitialCollectionPoseId(null);
        setPoseBrowseSource('home');
        void TrackingManager.studio.poseCollectionView('home');
        navigationRef.reset({
          index: 1,
          routes: [{ name: 'Home' }, { name: 'PoseCollection', params: { source: 'home' } }]
        });
        return;
      }
      if (tab === 'films') {
        TrackingManager.studio.clearFlow();
        void TrackingManager.studio.recipeListView('home');
        navigationRef.reset({
          index: 1,
          routes: [{ name: 'Home' }, { name: 'RecipeList', params: { source: 'home' } }]
        });
        return;
      }
      if (tab === 'saved') {
        TrackingManager.studio.clearFlow();
        void TrackingManager.history.open();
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

  const ensurePoseCameraAccess = useCallback(
    async (pose: Pose, gateScreen: 'home' | 'pose_collection' | 'analysis_result' | 'generated_result') => {
      await UserManager.ensureReady();
      if (!UserManager.canUsePose(pose.id)) {
        void TrackingManager.gate.hit(
          'locked_pose',
          gateScreen,
          pose.id,
          UserManager.getState().usedPoses.length
        );
        openPaywall('Store', 'locked_pose', pose.id);
        return false;
      }
      await UserManager.trackPoseUsed(pose.id);
      return true;
    },
    [openPaywall]
  );

  const openPoseFromBrowse = useCallback(async (pose: Pose, source: PoseBrowseSource = 'collection') => {
    if (!pose.overlayImage) {
      Alert.alert('Guide coming soon', 'This pose overlay is not available yet.');
      return;
    }
    const allowed = await ensurePoseCameraAccess(
      pose,
      source === 'home' ? 'home' : 'pose_collection'
    );
    if (!allowed) {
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
    void TrackingManager.studio.startFlow(
      'pose_guide',
      source === 'home' ? 'home_pose' : 'pose_collection',
      pose.id
    );
    void TrackingManager.screen.view('camera_pose');
    navigateToCamera({
      intent: { type: 'coach' },
      source: 'home',
      initialMode: 'pose',
      referenceImageUri: null
    });
  }, [ensurePoseCameraAccess, navigateToCamera]);

  const openRecommendedPoseCamera = useCallback(
    async (pose: Pose, sourceScreen: 'analysis_result' | 'generated_result') => {
      if (!pose.overlayImage) {
        Alert.alert('Guide coming soon', 'This pose overlay is not available yet.');
        return;
      }
      const allowed = await ensurePoseCameraAccess(pose, sourceScreen);
      if (!allowed) {
        return;
      }
      await AdsManager.showInterstitialIfAppropriate('pose_entry', {
        pose_id: pose.id,
        source: `ai_recommendation:${sourceScreen}`
      });
      setSelectedPose(pose);
      setPoseBrowseSource('home');
      setCoachReferenceUri(null);
      setCameraIntent({ type: 'coach' });
      setCameraSource('home');
      setCameraViewMode('pose');
      void TrackingManager.studio.startFlow('pose_guide', 'ai_recommendation', pose.id);
      void TrackingManager.screen.view('camera_pose');
      navigateToCamera({
        intent: { type: 'coach' },
        source: 'home',
        initialMode: 'pose',
        referenceImageUri: null
      });
    },
    [ensurePoseCameraAccess, navigateToCamera]
  );

  const ensureAiReposeAccess = useCallback(
    async (pose: Pose, gateScreen: TrackingScreenName): Promise<boolean> => {
      await UserManager.ensureReady();
      if (!UserManager.canUseAiRepose()) {
        void TrackingManager.gate.hit(
          'locked_repose',
          gateScreen,
          pose.id,
          UserManager.getState().freeReposeCount
        );
        openPaywall('Store', 'locked_repose', pose.id);
        return false;
      }
      return true;
    },
    [openPaywall]
  );

  const confirmAiReposeConsent = useCallback(async (onAccepted: () => void) => {
    const consentValue = await getAiProcessingConsent();
    if (consentValue) {
      onAccepted();
      return;
    }

    Alert.alert(
      'AI Processing Notice',
      'To apply AI Repose, your selected photo and the pose reference will be securely sent to OpenAI for processing.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => {
            void TrackingManager.studio.consentDecision('ai_repose', 'declined');
          }
        },
        {
          text: 'Continue',
          onPress: () => {
            void TrackingManager.studio.consentDecision('ai_repose', 'accepted');
            void setAiProcessingConsent().then(onAccepted);
          }
        }
      ]
    );
    void TrackingManager.studio.consentPrompt('ai_repose');
  }, []);

  const launchPoseRepose = useCallback(
    (
      pose: Pose,
      photo: PickedPhoto,
      entrySource: FlowEntrySource,
      sourceScreen: 'analysis_result' | 'generated_result' | 'pose_collection' | 'pose_collection_detail',
      sourceAnalysis?: AnalysisResult | null
    ) => {
      const compatibility = evaluatePoseCompatibility(pose, sourceAnalysis);
      const proceed = () => {
        void confirmAiReposeConsent(() => {
          void TrackingManager.studio.startFlow('ai_repose', entrySource, pose.id);
          setReposeResult(createPoseReposeResult(photo, pose));
          push('GeneratedResult', {
            suggestionIndex: 0,
            openedFromHistory: false,
            canReturnToAnalysis: false,
            useReposeResult: true
          });
        });
      };

      if (compatibility.level === 'incompatible') {
        Alert.alert(
          'Pose Mismatch',
          `${compatibility.primaryMessage}\n\nFor best results, match the number of people in your photo or try Live Pose Camera.`,
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => {
                void TrackingManager.studio.poseCompatibilityWarn(
                  pose.id,
                  'incompatible',
                  'cancel',
                  sourceScreen
                );
              }
            },
            {
              text: 'Try Live Camera',
              onPress: () => {
                void TrackingManager.studio.poseCompatibilityWarn(
                  pose.id,
                  'incompatible',
                  'switch_live',
                  sourceScreen
                );
                if (sourceScreen === 'analysis_result' || sourceScreen === 'generated_result') {
                  void openRecommendedPoseCamera(pose, sourceScreen);
                } else {
                  void openPoseFromBrowse(pose, 'collection');
                }
              }
            },
            {
              text: 'Repose Anyway',
              onPress: () => {
                void TrackingManager.studio.poseCompatibilityWarn(
                  pose.id,
                  'incompatible',
                  'continue',
                  sourceScreen
                );
                proceed();
              }
            }
          ]
        );
        return;
      }

      if (compatibility.level === 'caution') {
        Alert.alert(
          'Large Pose Shift',
          `${compatibility.primaryMessage}\n\nFace identity and background will be preserved as closely as possible.`,
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => {
                void TrackingManager.studio.poseCompatibilityWarn(
                  pose.id,
                  'caution',
                  'cancel',
                  sourceScreen
                );
              }
            },
            {
              text: 'Continue',
              onPress: () => {
                void TrackingManager.studio.poseCompatibilityWarn(
                  pose.id,
                  'caution',
                  'continue',
                  sourceScreen
                );
                proceed();
              }
            }
          ]
        );
        return;
      }

      proceed();
    },
    [confirmAiReposeConsent, openPoseFromBrowse, openRecommendedPoseCamera]
  );

  const reposeFromAnalysisResult = useCallback(
    async (
      pose: Pose,
      sourceResult: AnalysisResult,
      sourceScreen: 'analysis_result' | 'generated_result'
    ) => {
      if (!(await ensureAiReposeAccess(pose, sourceScreen))) {
        return;
      }

      const photo: PickedPhoto = {
        uri: sourceResult.originalImageUri,
        width: 1024,
        height: 1024,
        mimeType: sourceResult.originalImageMimeType ?? 'image/jpeg'
      };
      launchPoseRepose(pose, photo, 'ai_recommendation', sourceScreen, sourceResult);
    },
    [ensureAiReposeAccess, launchPoseRepose]
  );

  const importAndReposePose = useCallback(
    async (
      pose: Pose,
      sourceScreen: 'pose_collection' | 'pose_collection_detail' = 'pose_collection'
    ) => {
      if (!(await ensureAiReposeAccess(pose, sourceScreen))) {
        return;
      }

      const picked = await pickGalleryPhoto();
      if (!picked) {
        return;
      }

      launchPoseRepose(pose, picked, 'pose_collection', sourceScreen, null);
    },
    [ensureAiReposeAccess, launchPoseRepose, pickGalleryPhoto]
  );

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
    void TrackingManager.studio.startFlow('pose_guide', 'camera_switch', fallbackPose.id);
    void TrackingManager.screen.view('camera_pose');
  }, [openPoseCollection, selectedPose]);

  const switchPoseToCoachCamera = useCallback(() => {
    setCameraIntent({ type: 'coach' });
    setCameraSource('home');
    setCameraViewMode('coach');
    startTrackedCameraFlow({ type: 'coach' }, 'camera_switch');
    void TrackingManager.screen.view('camera_coach');
  }, []);

  const openFeaturedPose = useCallback(
    (pose: Pose) => {
      void openPoseFromBrowse(pose, 'home');
    },
    [openPoseFromBrowse]
  );

  const openPoseCapturePreview = useCallback(
    (photoUri: string) => {
      void TrackingManager.studio.photoAcquired('camera', {
        flowType: 'pose_guide',
        itemId: selectedPose?.id
      });
      navigate('PoseCapturePreview', { photoUri });
    },
    [selectedPose]
  );

  const finishPoseCapture = useCallback(() => {
    returnFromPoseBrowse();
  }, [returnFromPoseBrowse]);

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

  const closePaywall = useCallback((dismissMethod: PaywallDismissMethod = 'system_back') => {
    void TrackingManager.paywall.dismiss(dismissMethod);
    AdsManager.markPaywallDismissed();
    setPaywallOpen(false);
    void UserManager.refresh();
  }, []);

  const openPaywallFromSettings = useCallback(
    (source: 'settings_banner' | 'settings_row' = 'settings_row') => {
      openPaywall('Store', source);
    },
    [openPaywall]
  );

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
      paywallSource,
      paywallTriggerItemId,
      legalDocument,
      cameraIntent,
      cameraSource,
      cameraViewMode,
      poseBrowseSource,
      currentResult: currentResult ?? null,
      reposeResult,
      goHome,
      openHome,
      selectDockTab,
      coachReferenceUri,
      handleCoachReferenceCreated,
      openRetakeCapture,
      openAnalysisResult,
      openGeneratedResult,
      openCoachDirectResult,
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
      openRecommendedPoseCamera,
      reposeFromAnalysisResult,
      importAndReposePose,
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
      paywallSource,
      paywallTriggerItemId,
      legalDocument,
      cameraIntent,
      cameraSource,
      cameraViewMode,
      poseBrowseSource,
      currentResult,
      reposeResult,
      goHome,
      openHome,
      selectDockTab,
      coachReferenceUri,
      handleCoachReferenceCreated,
      openRetakeCapture,
      openAnalysisResult,
      openGeneratedResult,
      openCoachDirectResult,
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
      openRecommendedPoseCamera,
      reposeFromAnalysisResult,
      importAndReposePose,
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
