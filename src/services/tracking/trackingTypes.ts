export type TrackingScreenName =
  | 'splash'
  | 'onboarding'
  | 'paywall'
  | 'home'
  | 'camera_coach'
  | 'camera_pose'
  | 'photo_preview'
  | 'analyzing'
  | 'analysis_result'
  | 'generated_result'
  | 'film_studio'
  | 'live_film_camera'
  | 'recipe_list'
  | 'recipe_detail'
  | 'pose_collection'
  | 'pose_collection_detail'
  | 'pose_capture_preview'
  | 'pose_reference_camera'
  | 'pose_match_review'
  | 'history'
  | 'image_viewer'
  | 'settings'
  | 'app_icon_picker'
  | 'legal_webview';

export type TrackingFlowType =
  | 'ai_coach_live'
  | 'ai_coach_critique'
  | 'darkroom_tool'
  | 'photo_recipe'
  | 'pose_guide'
  | 'pose_reference';

export type FlowEntrySource =
  | 'home_hero'
  | 'home_import'
  | 'home_darkroom'
  | 'home_recipe'
  | 'home_pose'
  | 'dock_shutter'
  | 'recipe_list'
  | 'recipe_detail'
  | 'pose_collection'
  | 'pose_reference'
  | 'camera_switch'
  | 'retake'
  | 'history';

export type PaywallSource =
  | 'onboarding'
  | 'app_open'
  | 'home_pro_pill'
  | 'capture_limit_camera'
  | 'capture_limit_gallery'
  | 'pose_match_limit'
  | 'ai_credit_limit'
  | 'non_ai_credit_limit'
  | 'film_capture_limit'
  | 'pose_capture_limit'
  | 'locked_tool'
  | 'locked_recipe'
  | 'locked_pose'
  | 'locked_direction'
  | 'settings_banner'
  | 'settings_row'
  | 'deferred'
  | 'unknown';

export type PaywallDismissMethod =
  | 'close_x'
  | 'continue_free'
  | 'back_gesture'
  | 'system_back';

export type GateType =
  | 'capture_limit'
  | 'pose_match_limit'
  | 'ai_credit_limit'
  | 'non_ai_credit_limit'
  | 'locked_tool'
  | 'locked_recipe'
  | 'locked_pose'
  | 'locked_direction';

export type RatingTrigger =
  | 'result_save'
  | 'result_share'
  | 'pose_save'
  | 'pose_share'
  | 'pro_first_save'
  | 'settings_manual'
  | 'debug_preview';

export type PlanVariant = 'weekly' | 'monthly' | 'monthly_trial' | 'yearly' | 'lifetime' | 'unknown';

export type SubscriptionStatus = 'free' | 'trial' | 'pro_sub' | 'pro_lifetime';

export type ActivePlanId = 'none' | 'weekly' | 'monthly' | 'monthly_trial' | 'yearly' | 'lifetime';

export type OnboardingStatus = 'not_started' | 'completed' | 'skipped';

export type AttTrackingStatus =
  | 'authorized'
  | 'denied'
  | 'restricted'
  | 'not_determined'
  | 'na_android';

export type UserPropertyMap = {
  subscription_status?: SubscriptionStatus;
  active_plan_id?: ActivePlanId;
  onboarding_status?: OnboardingStatus;
  free_captures_used?: string;
  app_theme?: string;
  att_status?: AttTrackingStatus;
};
