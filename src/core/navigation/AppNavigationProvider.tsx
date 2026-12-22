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
import { PoseReferenceSession } from '../../features/pose-reference/poseSceneTypes';
import { LegalDocument } from '../../features/settings/SettingView';
import { AnalysisResult, getFlowType, getStoredGenerationUri, PickedPhoto } from '../../models/analysis';
import { getPhotoAiTool, PHOTO_AI_TOOLS, PhotoAiToolId } from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
import { Pose } from '../../models/pose';
import { AdsManager } from '../../services/ads/AdsManager';
import { getPhotoRecipe, PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { isLiveFilmCameraAvailable } from '../../features/photo-recipes/components/LiveFilmCameraView';
import { getAiProcessingConsent, setAiProcessingConsent } from '../../services/storage/aiProcessingConsentStorage';
import {
  FlowEntrySource,
  PaywallDismissMethod,
  PaywallSource,
  TrackingManager,
  type TrackingScreenName
} from '../../services/tracking/TrackingManager';
import { startTrackedCameraFlow, toTrackingFlowType } from '../../services/tracking/trackingFlow';
import { getAiCreditLimit } from '../../services/user/usageLimits';
import { UserManager } from '../../services/user/UserManager';
import { DEFAULT_COACH_MODE, useAnalysisStore } from '../store/analysisStore';
import {
  createDirectToolResult,
  createPhotoRecipeResult,
  getRecipeFromResult
} from './createFlowResult';
import {
  findNearestScreenBefore,
  getCurrentRouteName,
  goBack,
  hasScreenInStack,
  navigate,
  navigateToTab,
  navigationRef,
  popToScreen,
  replace,
  resetToHome
} from './navigationRef';
import {
  CameraIntent,
  CameraSource,
  CameraViewMode,
  LaunchPaywallSource,
  MainTabsParamList,
  PoseBrowseSource,
  RootStackParamList
} from './navigationTypes';

interface AppNavigationContextValue {
  selectedPose: Pose | null;
  activePoseList: Pose[] | null;
  poseReferenceSession: PoseReferenceSession | null;
  selectedRecipe: PhotoRecipe | null;
  filmSourceSheetRecipe: PhotoRecipe | null;
  filmSourceSheetOrigin: FlowEntrySource;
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
  goHome: () => void;
  openHome: () => void;
  selectDockTab: (tab: V3DockTab, trigger?: 'dock' | 'cta') => void;
  coachReferenceUri: string | null;
  handleCoachReferenceCreated: (uri: string) => void;
  clearCoachReference: () => void;
  openRetakeCapture: (referenceUri: string) => void;
  openAnalysisResult: (result?: AnalysisResult, openedFromHistory?: boolean) => void;
  openGeneratedResult: (
    suggestionIndex: number,
    result?: AnalysisResult,
    openedFromHistory?: boolean
  ) => void;
  openCoachDirectResult: (result: AnalysisResult) => void;
  openResultFromHistory: (result: AnalysisResult) => void;
  openCamera: (intent?: CameraIntent, source?: CameraSource, entrySource?: FlowEntrySource) => void;
  importPhotoToStudio: (initialToolId?: PhotoAiToolId, entrySource?: FlowEntrySource) => Promise<void>;
  changePreviewPhoto: () => Promise<PickedPhoto | null>;
  importAndGenerateRecipe: (recipe: PhotoRecipe) => Promise<void>;
  switchCameraToPose: () => void;
  switchPoseToCoachCamera: () => void;
  openSelectedPreviewFlow: () => void;
  openPreview: () => void;
  openRecipeList: (source?: 'home') => void;
  openRecipeDetail: (recipe: PhotoRecipe, source?: string) => void;
  openRecipeEntry: (recipe: PhotoRecipe, source?: 'home' | 'recipe_list') => void;
  closeFilmSourceSheet: () => void;
  openFilmStudioWithGallery: (recipe?: PhotoRecipe, entrySource?: FlowEntrySource) => Promise<void>;
  openFilmStudioWithCamera: (recipe: PhotoRecipe, entrySource?: FlowEntrySource) => void;
  openFilmStudioFromLiveCamera: (
    recipeId: string | null,
    intensity: number,
    source: 'camera' | 'gallery'
  ) => void;
  openFilmStudioWithCurrentPhoto: (recipeId?: string) => void;
  pickGalleryPhotoForFilmStudio: (recipeId?: string) => Promise<PickedPhoto | null>;
  retakeCameraFromFilmStudio: (activeRecipeId: string | null) => void;
  openCurrentRecipeDetail: () => void;
  generateRecipe: (recipe: PhotoRecipe) => Promise<void>;
  handleSelectRecipeFromList: (recipe: PhotoRecipe) => void;
  handlePhotoSelected: () => void;
  handleGeneratedResultBack: () => void;
  openPoseCollection: (source?: 'home' | 'collection') => void;
  openPoseCollectionDetail: (collectionId: string, initialPoseId?: string) => void;
  openPoseReferenceCamera: () => void;
  openPoseMatchReview: (session: PoseReferenceSession) => void;
  openPoseListFromReference: (poses: Pose[], initialPose?: Pose) => Promise<void>;
  openPoseFromBrowse: (pose: Pose, source?: PoseBrowseSource) => Promise<void>;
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

const VALID_PHOTO_AI_TOOL_IDS = new Set<string>(PHOTO_AI_TOOLS.map(tool => tool.id));

function resolveRetakeIntent(
  result: AnalysisResult | undefined,
  fallbackIntent: CameraIntent,
  fallbackSource: CameraSource
): { intent: CameraIntent; source: CameraSource } {
  if (!result) {
    return { intent: fallbackIntent, source: fallbackSource };
  }

  const flowType = getFlowType(result);
  if (flowType === 'photoRecipe') {
    const recipe = getRecipeFromResult(result);
    if (recipe) {
      return { intent: { type: 'recipe', recipeId: recipe.id }, source: 'recipeList' };
    }
    const rawId = result.sourceAnalysisId ?? result.analysisId;
    if (rawId.startsWith('recipe:')) {
      const recipeId = rawId.split(':')[1];
      if (recipeId) {
        return { intent: { type: 'recipe', recipeId }, source: 'recipeList' };
      }
    }
  }

  if (flowType === 'editingTool') {
    const rawId = result.sourceAnalysisId ?? result.analysisId;
    if (rawId.startsWith('direct:')) {
      const candidateToolId = rawId.split(':')[1];
      if (candidateToolId && candidateToolId !== 'ai_coach' && VALID_PHOTO_AI_TOOL_IDS.has(candidateToolId)) {
        return { intent: { type: 'tool', toolId: candidateToolId as PhotoAiToolId }, source: 'home' };
      }
    }
    const storeToolId = useAnalysisStore.getState().selectedPhotoAiTool;
    if (storeToolId !== 'ai_coach') {
      return { intent: { type: 'tool', toolId: storeToolId }, source: 'home' };
    }
  }

  if (flowType === 'aiCoach') {
    return { intent: { type: 'coach' }, source: 'home' };
  }

  return { intent: fallbackIntent, source: fallbackSource };
}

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
  const [activePoseList, setActivePoseList] = useState<Pose[] | null>(null);
  const [poseReferenceSession, setPoseReferenceSession] = useState<PoseReferenceSession | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<PhotoRecipe | null>(null);
  const [filmSourceSheetRecipe, setFilmSourceSheetRecipe] = useState<PhotoRecipe | null>(null);
  const [filmSourceSheetOrigin, setFilmSourceSheetOrigin] = useState<FlowEntrySource>('recipe_list');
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

  const hydrateHistory = useAnalysisStore(state => state.hydrateHistory);
  const clearCurrent = useAnalysisStore(state => state.clearCurrent);
  const clearCurrentResult = useAnalysisStore(state => state.clearCurrentResult);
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

  const ensureAiCreditAllowed = useCallback(
    async (
      sourceScreen: TrackingScreenName = 'home',
      itemId?: string,
      paywallSourceArg: PaywallSource = 'ai_credit_limit'
    ): Promise<boolean> => {
      await UserManager.ensureReady();
      if (!UserManager.canUseAi()) {
        const state = UserManager.getState();
        const limit = getAiCreditLimit();
        void TrackingManager.gate.hit('ai_credit_limit', sourceScreen, itemId, state.aiCreditsUsed);
        Alert.alert(
          'Unlock unlimited AI studio',
          `Free users get ${limit} AI studio credits. Upgrade to ShotCoach PRO for unlimited AI coaching & edits.`,
          [
            {
              text: 'Not now',
              style: 'cancel',
              onPress: () => {
                void TrackingManager.gate.action('ai_credit_limit', 'dismiss');
              }
            },
            {
              text: 'Upgrade',
              onPress: () => {
                void TrackingManager.gate.action('ai_credit_limit', 'upgrade');
                openPaywall('DirectStore', paywallSourceArg, itemId);
              }
            }
          ]
        );
        return false;
      }
      return true;
    },
    [openPaywall]
  );

  const ensureNonAiFilmAllowed = useCallback(
    async (recipeId: string, sourceScreen: TrackingScreenName): Promise<boolean> => {
      await UserManager.ensureReady();
      if (!UserManager.canUseNonAi('film', { recipeId })) {
        const state = UserManager.getState();
        const isLockedMode = UserManager.isLocalFilmLockedForExport(recipeId);
        const limit =
          state.nonAiPoolMode === 'separate' ? state.nonAiFilmCreditsLimit : state.nonAiCreditsLimit;
        const used =
          state.nonAiPoolMode === 'separate' ? state.nonAiFilmCreditsUsed : state.nonAiCreditsUsed;
        const gateType = isLockedMode ? 'locked_recipe' : 'non_ai_credit_limit';
        const periodLabel = state.nonAiResetPeriod === 'daily' ? ' today' : '';
        void TrackingManager.gate.hit(gateType, sourceScreen, recipeId, used);

        if (isLockedMode) {
          openPaywall('Store', 'locked_recipe', recipeId);
          return false;
        }

        Alert.alert(
          'Film credits used up',
          `You've used all ${limit} free studio captures${periodLabel}. Upgrade to ShotCoach PRO for unlimited Film Studio captures.`,
          [
            {
              text: 'Not now',
              style: 'cancel',
              onPress: () => {
                void TrackingManager.gate.action(gateType, 'dismiss');
              }
            },
            {
              text: 'Upgrade',
              onPress: () => {
                void TrackingManager.gate.action(gateType, 'upgrade');
                openPaywall('Store', 'film_capture_limit', recipeId);
              }
            }
          ]
        );
        return false;
      }
      return true;
    },
    [openPaywall]
  );

  const pickGalleryPhoto = useCallback(
    async (options?: {
      skipCaptureLimitCheck?: boolean;
      preserveToolSelection?: boolean;
    }): Promise<PickedPhoto | null> => {
      if (!options?.skipCaptureLimitCheck && !(await ensureAiCreditAllowed('home'))) {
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
    if (options?.preserveToolSelection) {
      useAnalysisStore.getState().replaceCurrentPhoto(picked);
    } else {
      useAnalysisStore.getState().setCurrentPhoto(picked);
    }
    return picked;
  }, [ensureAiCreditAllowed]);

  const goHome = useCallback(() => {
    TrackingManager.studio.clearFlow();
    clearCurrent();
    setCoachReferenceUri(null);
    setActivePoseList(null);
    resetToHome();
  }, [clearCurrent]);

  const openHome = useCallback(() => {
    TrackingManager.studio.clearFlow();
    clearCurrent();
    setCoachReferenceUri(null);
    setActivePoseList(null);
    setInitialCollectionPoseId(null);
    resetToHome();
  }, [clearCurrent]);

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
    void AdsManager.showInterstitialIfAppropriate('history_item_open', {
      ...(itemId ? { item_id: itemId } : {})
    }).finally(() => {
      setImageViewerResult(result);
      navigate('ImageViewer');
    });
  }, []);

  const navigateToCamera = useCallback((params: RootStackParamList['Camera']) => {
    if (popToScreen('Camera', params, { merge: true })) {
      return;
    }
    navigate('Camera', params);
  }, []);

  const openCamera = useCallback(
    (
      intent: CameraIntent = { type: 'coach' },
      source: CameraSource = 'home',
      explicitEntrySource?: FlowEntrySource
    ) => {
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
      const entrySource: FlowEntrySource =
        explicitEntrySource ?? (source === 'recipeList' ? 'recipe_list' : 'home_hero');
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
    async (initialToolId: PhotoAiToolId = 'ai_coach', entrySource?: FlowEntrySource) => {
      if (initialToolId !== 'ai_coach') {
        await AdsManager.showInterstitialIfAppropriate('select_darkroom_tool', {
          tool_id: initialToolId
        });
      }
      void TrackingManager.studio.startFlow(
        initialToolId === 'ai_coach' ? 'ai_coach_critique' : 'darkroom_tool',
        entrySource ?? (initialToolId === 'ai_coach' ? 'home_import' : 'home_darkroom'),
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

  const changePreviewPhoto = useCallback(async (): Promise<PickedPhoto | null> => {
    return pickGalleryPhoto({
      skipCaptureLimitCheck: true,
      preserveToolSelection: true
    });
  }, [pickGalleryPhoto]);

  const handleCoachReferenceCreated = useCallback((uri: string) => {
    setCoachReferenceUri(uri);
  }, []);

  const clearCoachReference = useCallback(() => {
    setCoachReferenceUri(null);
  }, []);

  const openRetakeCapture = useCallback(
    (_referenceUri: string) => {
      const latestResult = useAnalysisStore.getState().currentResult;
      const { intent: resolvedIntent, source: resolvedSource } = resolveRetakeIntent(
        latestResult,
        cameraIntent,
        cameraSource
      );
      const origin = findNearestScreenBefore('GeneratedResult', [
        'Camera',
        'RecipeDetail',
        'Preview'
      ] as const);

      if (origin === 'Camera') {
        setCoachReferenceUri(null);
        setCameraIntent(resolvedIntent);
        setCameraSource(resolvedSource);
        setCameraViewMode('coach');
        popToScreen(
          'Camera',
          {
            intent: resolvedIntent,
            source: resolvedSource,
            initialMode: 'coach',
            referenceImageUri: null
          },
          { merge: true }
        );
        clearCurrent();
        startTrackedCameraFlow(resolvedIntent, 'retake');
        return;
      }

      if (origin === 'RecipeDetail') {
        const recipe =
          getRecipeFromResult(latestResult) ??
          (resolvedIntent.type === 'recipe' ? getPhotoRecipe(resolvedIntent.recipeId) : undefined) ??
          selectedRecipe ??
          undefined;
        if (recipe) {
          setSelectedRecipe(recipe);
        }
        setCoachReferenceUri(null);
        const preservePreviewPhoto = hasScreenInStack('Preview');
        popToScreen(
          'RecipeDetail',
          recipe ? { recipeId: recipe.id, returnToGeneratedResult: false } : undefined,
          { merge: true }
        );
        if (preservePreviewPhoto) {
          clearCurrentResult();
        } else {
          clearCurrent();
        }
        TrackingManager.studio.clearFlow();
        return;
      }

      if (origin === 'Preview') {
        setCoachReferenceUri(null);
        popToScreen('Preview');
        clearCurrentResult();
        const previewFlowType =
          latestResult && getFlowType(latestResult) === 'aiCoach'
            ? 'ai_coach_critique'
            : 'darkroom_tool';
        const previewItemId =
          resolvedIntent.type === 'tool' ? resolvedIntent.toolId : undefined;
        void TrackingManager.studio.startFlow(previewFlowType, 'retake', previewItemId);
        return;
      }

      setCoachReferenceUri(null);
      if (resolvedIntent.type === 'recipe' && resolvedIntent.recipeId !== 'all') {
        const recipe = getPhotoRecipe(resolvedIntent.recipeId);
        if (recipe) {
          setSelectedRecipe(recipe);
        }
        replace('RecipeDetail', {
          recipeId: resolvedIntent.recipeId,
          returnToGeneratedResult: false
        });
        clearCurrent();
        TrackingManager.studio.clearFlow();
        return;
      }

      setCameraIntent(resolvedIntent);
      setCameraSource(resolvedSource);
      setCameraViewMode('coach');
      replace('Camera', {
        intent: resolvedIntent,
        source: resolvedSource,
        initialMode: 'coach',
        referenceImageUri: null
      });
      clearCurrent();
      startTrackedCameraFlow(resolvedIntent, 'retake');
    },
    [cameraIntent, cameraSource, clearCurrent, clearCurrentResult, selectedRecipe]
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

    if (!UserManager.canUseAi()) {
      void TrackingManager.gate.hit(
        'ai_credit_limit',
        'photo_preview',
        tool.id,
        UserManager.getState().aiCreditsUsed
      );
      openPaywall('DirectStore', 'ai_credit_limit', tool.id);
      return;
    }

    setCurrentResult(createDirectToolResult(latestPhoto, tool, latestInstruction));
    navigate('GeneratedResult', {
      suggestionIndex: 0,
      openedFromHistory: false,
      canReturnToAnalysis: false
    });
  }, [openHome, openPaywall, setCurrentResult]);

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

  const openFilmStudioWithCurrentPhoto = useCallback(
    (recipeId?: string) => {
      const existingPhoto = useAnalysisStore.getState().currentPhoto;
      if (!existingPhoto) {
        openHome();
        return;
      }
      const targetRecipe =
        (recipeId ? getPhotoRecipe(recipeId) : undefined) ?? selectedRecipe ?? PHOTO_RECIPES[0];

      void (async () => {
        const allowed = await ensureNonAiFilmAllowed(targetRecipe.id, 'photo_preview');
        if (!allowed) {
          return;
        }
        await UserManager.consumeNonAiCredit('film', { recipeId: targetRecipe.id });
        setSelectedRecipe(targetRecipe);
        void TrackingManager.studio.startFlow('photo_recipe', 'home_import', targetRecipe.id);
        navigate('FilmStudio', { initialRecipeId: targetRecipe.id, source: 'preview' });
      })();
    },
    [ensureNonAiFilmAllowed, openHome, selectedRecipe]
  );

  const closeFilmSourceSheet = useCallback(() => {
    setFilmSourceSheetRecipe(null);
  }, []);

  const pickGalleryPhotoForFilmStudio = useCallback(
    async (recipeId?: string): Promise<PickedPhoto | null> => {
      const targetRecipeId = recipeId ?? selectedRecipe?.id ?? PHOTO_RECIPES[0].id;
      const allowed = await ensureNonAiFilmAllowed(targetRecipeId, 'film_studio');
      if (!allowed) {
        return null;
      }
      const picked = await pickGalleryPhoto({ skipCaptureLimitCheck: true });
      if (!picked) {
        return null;
      }
      await UserManager.consumeNonAiCredit('film', { recipeId: targetRecipeId });
      return picked;
    },
    [ensureNonAiFilmAllowed, pickGalleryPhoto, selectedRecipe?.id]
  );

  const openFilmStudioWithGallery = useCallback(
    async (recipe?: PhotoRecipe, entrySource?: FlowEntrySource) => {
      const targetRecipe = recipe ?? selectedRecipe ?? PHOTO_RECIPES[0];
      const wasSheetOpen = Boolean(filmSourceSheetRecipe);
      setFilmSourceSheetRecipe(null);
      if (wasSheetOpen && Platform.OS === 'ios') {
        await new Promise<void>(resolve => setTimeout(resolve, 280));
      }
      const picked = await pickGalleryPhotoForFilmStudio(targetRecipe.id);
      if (!picked) {
        return;
      }
      const resolvedEntry: FlowEntrySource = entrySource ?? filmSourceSheetOrigin ?? 'recipe_list';
      setSelectedRecipe(targetRecipe);
      void TrackingManager.studio.startFlow('photo_recipe', resolvedEntry, targetRecipe.id);
      navigate('FilmStudio', { initialRecipeId: targetRecipe.id, source: 'gallery' });
    },
    [filmSourceSheetOrigin, filmSourceSheetRecipe, pickGalleryPhotoForFilmStudio, selectedRecipe]
  );

  const openFilmStudioWithCamera = useCallback(
    (recipe: PhotoRecipe, entrySource?: FlowEntrySource) => {
      setFilmSourceSheetRecipe(null);
      clearCurrent();
      setSelectedRecipe(recipe);
      const resolvedEntry: FlowEntrySource = entrySource ?? filmSourceSheetOrigin ?? 'recipe_list';
      if (shouldUseLocalFilmEngine() && isLiveFilmCameraAvailable()) {
        void TrackingManager.studio.startFlow('photo_recipe', resolvedEntry, recipe.id);
        navigate('LiveFilmCamera', { initialRecipeId: recipe.id });
        return;
      }
      openCamera({ type: 'recipe', recipeId: recipe.id }, 'recipeList', resolvedEntry);
    },
    [clearCurrent, filmSourceSheetOrigin, openCamera]
  );

  const openRecipeEntry = useCallback(
    (recipe: PhotoRecipe, source: 'home' | 'recipe_list' = 'recipe_list') => {
      void AdsManager.showInterstitialIfAppropriate('select_film_recipe', {
        recipe_id: recipe.id,
        source
      }).finally(() => {
        if (!shouldUseLocalFilmEngine()) {
          openRecipeDetail(recipe, source);
          return;
        }
        if (hasScreenInStack('Preview') && useAnalysisStore.getState().currentPhoto) {
          openFilmStudioWithCurrentPhoto(recipe.id);
          return;
        }
        void TrackingManager.studio.recipeDetailView(recipe.id, source);
        openFilmStudioWithCamera(recipe, source === 'home' ? 'home_recipe' : 'recipe_list');
      });
    },
    [openFilmStudioWithCamera, openFilmStudioWithCurrentPhoto, openRecipeDetail]
  );

  const openFilmStudioFromLiveCamera = useCallback(
    (recipeId: string | null, intensity: number, source: 'camera' | 'gallery') => {
      if (recipeId === null) {
        navigate('FilmStudio', {
          initialRecipeId: null,
          initialIntensity: 0,
          source
        });
        return;
      }
      const targetRecipe = getPhotoRecipe(recipeId) ?? PHOTO_RECIPES[0];
      setSelectedRecipe(targetRecipe);
      navigate('FilmStudio', {
        initialRecipeId: targetRecipe.id,
        initialIntensity: intensity,
        source
      });
    },
    []
  );

  const retakeCameraFromFilmStudio = useCallback(
    (activeRecipeId: string | null) => {
      if (
        hasScreenInStack('LiveFilmCamera') ||
        (shouldUseLocalFilmEngine() && isLiveFilmCameraAvailable())
      ) {
        const targetRecipe = activeRecipeId
          ? (getPhotoRecipe(activeRecipeId) ?? PHOTO_RECIPES[0])
          : null;
        if (targetRecipe) {
          setSelectedRecipe(targetRecipe);
        }
        const nextRecipeId = targetRecipe?.id ?? null;
        if (!popToScreen('LiveFilmCamera', { initialRecipeId: nextRecipeId }, { merge: true })) {
          replace('LiveFilmCamera', { initialRecipeId: nextRecipeId });
        }
        clearCurrent();
        void TrackingManager.studio.startFlow('photo_recipe', 'retake', nextRecipeId ?? 'original');
        return;
      }

      const fallbackRecipeId =
        (activeRecipeId ? getPhotoRecipe(activeRecipeId)?.id : undefined) ??
        selectedRecipe?.id ??
        PHOTO_RECIPES[0].id;
      const targetRecipe = getPhotoRecipe(fallbackRecipeId) ?? PHOTO_RECIPES[0];
      setSelectedRecipe(targetRecipe);

      const nextIntent: CameraIntent = { type: 'recipe', recipeId: fallbackRecipeId };
      setCoachReferenceUri(null);
      setCameraIntent(nextIntent);
      setCameraSource('recipeList');
      setCameraViewMode('coach');
      const params: RootStackParamList['Camera'] = {
        intent: nextIntent,
        source: 'recipeList',
        initialMode: 'coach',
        referenceImageUri: null
      };
      if (!popToScreen('Camera', params, { merge: true })) {
        replace('Camera', params);
      }
      clearCurrent();
      startTrackedCameraFlow(nextIntent, 'retake');
    },
    [clearCurrent]
  );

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
      if (shouldUseLocalFilmEngine()) {
        startRecipeGeneration(recipe);
        return;
      }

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
      if (!UserManager.canUseAiRecipe(recipe.id)) {
        void TrackingManager.gate.hit('locked_recipe', 'recipe_detail', recipe.id);
        openPaywall('Store', 'locked_recipe', recipe.id);
        return;
      }
      void TrackingManager.studio.startFlow('photo_recipe', 'recipe_detail', recipe.id);
      const existingPhoto = hasScreenInStack('Preview')
        ? useAnalysisStore.getState().currentPhoto
        : undefined;
      if (existingPhoto) {
        if (!(await ensureAiCreditAllowed('recipe_detail', recipe.id))) {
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
    [ensureAiCreditAllowed, generateRecipe, openPaywall, pickGalleryPhoto]
  );

  const handleSelectRecipeFromList = useCallback(
    (recipe: PhotoRecipe) => {
      if (!UserManager.canUseAiRecipe(recipe.id)) {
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
      if (shouldUseLocalFilmEngine()) {
        const targetRecipeId =
          cameraIntent.recipeId === 'all' ? PHOTO_RECIPES[0].id : cameraIntent.recipeId;
        const recipe = getPhotoRecipe(targetRecipeId) ?? PHOTO_RECIPES[0];
        setSelectedRecipe(recipe);
        navigate('FilmStudio', { initialRecipeId: recipe.id, source: 'camera' });
      } else if (cameraIntent.recipeId === 'all') {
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
    setActivePoseList(null);
    setInitialCollectionPoseId(null);
    setPoseBrowseSource(source);
    void TrackingManager.studio.poseCollectionView(source);
    navigate('PoseCollection', { source });
  }, []);

  const selectDockTab = useCallback(
    (tab: V3DockTab, trigger: 'dock' | 'cta' = 'dock') => {
      if (!navigationRef.isReady()) return;

      const currentRoute = getCurrentRouteName();
      const fromTab: V3DockTab =
        currentRoute === 'PosesTab'
          ? 'poses'
          : currentRoute === 'FilmsTab'
            ? 'films'
            : currentRoute === 'SavedTab'
              ? 'saved'
              : 'home';

      TrackingManager.studio.clearFlow();
      clearCurrent();
      setCoachReferenceUri(null);
      setActivePoseList(null);
      setInitialCollectionPoseId(null);
      setPoseBrowseSource('home');

      if (trigger === 'dock' && fromTab === 'home') {
        void TrackingManager.home.click('dock_tab', { tab });
      }
      if (tab === 'poses') {
        void TrackingManager.studio.poseCollectionView(fromTab);
      } else if (tab === 'films') {
        void TrackingManager.studio.recipeListView(fromTab);
      } else if (tab === 'saved') {
        void TrackingManager.history.open();
      }

      const tabToRoute: Record<V3DockTab, keyof MainTabsParamList> = {
        home: 'Home',
        poses: 'PosesTab',
        films: 'FilmsTab',
        saved: 'SavedTab'
      };
      navigateToTab(tabToRoute[tab]);
      if (fromTab !== tab) {
        void AdsManager.showInterstitialIfAppropriate('tab_switch', {
          from_tab: fromTab,
          to_tab: tab
        });
      }
    },
    [clearCurrent]
  );

  const openPoseCollectionDetail = useCallback(
    (collectionId: string, initialPoseId?: string) => {
      void AdsManager.showInterstitialIfAppropriate('open_pose_collection', {
        collection_id: collectionId
      }).finally(() => {
        setInitialCollectionPoseId(initialPoseId ?? null);
        navigate('PoseCollectionDetail', {
          collectionId,
          initialPoseId,
          browseSource: poseBrowseSource
        });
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
      if (
        popToScreen(
          'PoseCollectionDetail',
          {
            collectionId: selectedPose.collectionId,
            browseSource: 'collection'
          },
          { merge: true }
        )
      ) {
        return;
      }
      navigationRef.reset({
        index: 1,
        routes: [
          { name: 'MainTabs', state: { index: 0, routes: [{ name: 'PosesTab' }] } },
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
    navigateToTab('PosesTab');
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
    setActivePoseList(null);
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
  }, [navigateToCamera]);

  const openPoseReferenceCamera = useCallback(() => {
    void TrackingManager.studio.poseReferenceOpen('pose_collection');
    void TrackingManager.studio.startFlow('pose_reference', 'pose_collection');
    navigate('PoseReferenceCamera');
  }, []);

  const openPoseMatchReview = useCallback((session: PoseReferenceSession) => {
    setPoseReferenceSession(session);
    navigate('PoseMatchReview');
  }, []);

  const openPoseListFromReference = useCallback(
    async (poses: Pose[], initialPose?: Pose) => {
      const validPoses = poses.filter(entry => Boolean(entry.overlayImage));
      if (validPoses.length === 0) {
        Alert.alert('No guides available', 'None of the matched poses have a camera guide overlay yet.');
        return;
      }

      const startingPose =
        (initialPose && initialPose.overlayImage ? initialPose : null) ?? validPoses[0];

      await AdsManager.showInterstitialIfAppropriate('pose_entry', {
        pose_id: startingPose.id,
        source: 'pose_reference'
      });

      setActivePoseList(validPoses);
      setSelectedPose(startingPose);
      setPoseBrowseSource('collection');
      setCoachReferenceUri(null);
      setCameraIntent({ type: 'coach' });
      setCameraSource('home');
      setCameraViewMode('pose');
      void TrackingManager.studio.startFlow('pose_guide', 'pose_reference', startingPose.id);
      void TrackingManager.screen.view('camera_pose');
      navigateToCamera({
        intent: { type: 'coach' },
        source: 'home',
        initialMode: 'pose',
        referenceImageUri: null
      });
    },
    [navigateToCamera]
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
      activePoseList,
      poseReferenceSession,
      selectedRecipe,
      filmSourceSheetRecipe,
      filmSourceSheetOrigin,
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
      goHome,
      openHome,
      selectDockTab,
      coachReferenceUri,
      handleCoachReferenceCreated,
      clearCoachReference,
      openRetakeCapture,
      openAnalysisResult,
      openGeneratedResult,
      openCoachDirectResult,
      openResultFromHistory,
      openCamera,
      importPhotoToStudio,
      changePreviewPhoto,
      importAndGenerateRecipe,
      switchCameraToPose,
      switchPoseToCoachCamera,
      openSelectedPreviewFlow,
      openPreview,
      openRecipeList,
      openRecipeDetail,
      openRecipeEntry,
      closeFilmSourceSheet,
      openFilmStudioWithGallery,
      openFilmStudioWithCamera,
      openFilmStudioFromLiveCamera,
      openFilmStudioWithCurrentPhoto,
      pickGalleryPhotoForFilmStudio,
      retakeCameraFromFilmStudio,
      openCurrentRecipeDetail,
      generateRecipe,
      handleSelectRecipeFromList,
      handlePhotoSelected,
      handleGeneratedResultBack,
      openPoseCollection,
      openPoseCollectionDetail,
      openPoseReferenceCamera,
      openPoseMatchReview,
      openPoseListFromReference,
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
      activePoseList,
      poseReferenceSession,
      selectedRecipe,
      filmSourceSheetRecipe,
      filmSourceSheetOrigin,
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
      goHome,
      openHome,
      selectDockTab,
      coachReferenceUri,
      handleCoachReferenceCreated,
      clearCoachReference,
      openRetakeCapture,
      openAnalysisResult,
      openGeneratedResult,
      openCoachDirectResult,
      openResultFromHistory,
      openCamera,
      importPhotoToStudio,
      changePreviewPhoto,
      importAndGenerateRecipe,
      switchCameraToPose,
      switchPoseToCoachCamera,
      openSelectedPreviewFlow,
      openPreview,
      openRecipeList,
      openRecipeDetail,
      openRecipeEntry,
      closeFilmSourceSheet,
      openFilmStudioWithGallery,
      openFilmStudioWithCamera,
      openFilmStudioFromLiveCamera,
      openFilmStudioWithCurrentPhoto,
      pickGalleryPhotoForFilmStudio,
      retakeCameraFromFilmStudio,
      openCurrentRecipeDetail,
      generateRecipe,
      handleSelectRecipeFromList,
      handlePhotoSelected,
      handleGeneratedResultBack,
      openPoseCollection,
      openPoseCollectionDetail,
      openPoseReferenceCamera,
      openPoseMatchReview,
      openPoseListFromReference,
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
