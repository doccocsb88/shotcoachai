# ShotCoach AI — GA4 Tracking v2 Reference

## 1. GA4 Custom Dimensions & Metrics Setup

### User-Scoped Custom Dimensions (6 / 25 limit)
Register in **GA4 Admin → Data display → Custom definitions → User properties**:
1. `subscription_status` (`free` | `trial` | `pro_sub` | `pro_lifetime`)
2. `active_plan_id` (`none` | `weekly` | `monthly` | `monthly_trial` | `yearly` | `lifetime`)
3. `onboarding_status` (`not_started` | `completed` | `skipped`)
4. `free_captures_used` (`0`..`10`)
5. `app_theme` (`obsidian_lime` | `silver_cobalt` | `pewter_crimson` | `gunmetal_cyan` | `carbon_emerald`)
6. `att_status` (`authorized` | `denied` | `restricted` | `not_determined` | `na_android`)

### Event-Scoped Custom Dimensions
Register in **GA4 Admin → Data display → Custom definitions → Event parameters**:
- `flow_type` (`ai_coach_live` | `ai_coach_critique` | `darkroom_tool` | `photo_recipe` | `pose_guide`)
- `entry_source` (`home_hero` | `home_import` | `home_darkroom` | `home_recipe` | `home_pose` | `dock_shutter` | `recipe_list` | `recipe_detail` | `pose_collection` | `camera_switch` | `retake` | `history`)
- `item_id` (tool id, recipe id, pose id, or SKU)
- `photo_source` (`camera` | `gallery`)
- `action` (`save` | `share` | `retake` | `view_specs` | `upgrade` | `dismiss` | ...)
- `error_code` (`timeout` | `network_offline` | `server_busy` | `rate_limited` | `unauthorized` | `app_check_failed` | `aborted` | `unknown_error`)
- `gate_type` (`capture_limit` | `pose_match_limit` | `ai_credit_limit` | `non_ai_credit_limit` | `locked_tool` | `locked_recipe` | `locked_direction`)
- `paywall_source` (`onboarding` | `app_open` | `home_pro_pill` | `capture_limit_camera` | `capture_limit_gallery` | `pose_match_limit` | `ai_credit_limit` | `non_ai_credit_limit` | `film_capture_limit` | `pose_capture_limit` | `locked_tool` | `locked_recipe` | `locked_direction` | `settings_banner` | `settings_row` | `deferred`)
- `paywall_type` (`DirectStore` | `Store`)
- `paywall_design` (`v1` | `v2`)
- `trigger_item_id`
- `plan_variant` (`weekly` | `monthly` | `monthly_trial` | `yearly` | `lifetime`)
- `billing_stage` (`connect` | `query_subs` | `query_inapp` | `launch` | `purchase` | `verify` | `restore` | `ack` | `manage`)
- `billing_code` (`OK` | `USER_CANCELED` | `BILLING_UNAVAILABLE` | `SERVICE_UNAVAILABLE` | `ITEM_ALREADY_OWNED` | `DEVELOPER_ERROR` | `NETWORK_ERROR` | ...)
- `dismiss_method` (`close_x` | `continue_free` | `back_gesture` | `system_back`)
- `placement` (ad placement)
- `skip_reason` (interstitial skip reason)
- `product_count` (billing products returned)

### Event-Scoped Custom Metrics
- `duration_ms` (Millisecond)
- `time_on_paywall_sec` (Second)
- `expected_value` (Currency)

## 2. Recommended GA4 Funnel Explorations

1. **Onboarding → Paywall → Conversion**
   - `onboarding_start` → `onboarding_step_view (step_index=2)` → `onboarding_step_view (step_index=3)` → `onboarding_complete` → `paywall_view (paywall_source=onboarding)` → `begin_checkout` → `start_trial` / `billing_purchase_success`
2. **Core Studio Funnel (Breakdown by `flow_type`)**
   - `studio_flow_start` → `studio_photo_acquired` → `ai_gen_start` *(or `ai_analysis_start`)* → `ai_gen_success` → `studio_result_view` → `studio_result_action (action=save OR share)`
3. **Gate → Paywall → Google Play / App Store Billing Funnel (Breakdown by `paywall_source`)**
   - `paywall_gate_hit` → `paywall_view` → `billing_products_loaded` → `begin_checkout` → `start_trial` / `billing_purchase_success`

## 3. Preventing Double-Counted Revenue on GA4
- Free trials emit `start_trial` with `value: 0` and `expected_value: <recurring_price>`.
- Immediate paid purchases (`weekly1`, `lifetime1`) emit `billing_purchase_success` and (by default) standard GA4 `purchase`.
- Once **Google Play Console ↔ Firebase/GA4** linking is enabled in production (where Google Play auto-emits `in_app_purchase` + trial conversion + renewals), set `EXPO_PUBLIC_GA4_EMIT_PURCHASE_ANDROID=0` in your build environment to suppress client-side Android `purchase` (while keeping iOS client `purchase` independent via optional `EXPO_PUBLIC_GA4_EMIT_PURCHASE_IOS`, or `EXPO_PUBLIC_GA4_EMIT_PURCHASE=0` for both) and keeping `billing_purchase_success` and `start_trial` active for `paywall_source` funnel attribution.

## 4. Interstitial Ad Placements & Skip Reasons
- **Placements (`placement`, configured via single Remote Config JSON `ads_config.placements`):**
  - Navigation & browsing: `tab_switch`, `select_film_recipe`, `film_studio_switch_recipe`, `film_studio_exit`, `open_pose_collection`, `pose_entry`, `pose_switch`, `select_darkroom_tool`, `history_item_open`
  - Post-action & exit: `result_save`, `result_share`, `result_exit`, `pose_save`, `pose_share`, `pose_preview_exit`
- **Skip Reasons (`skip_reason`):** `premium`, `already_showing`, `ads_disabled`, `placement_disabled`, `first_session_grace`, `session_cap`, `session_grace`, `post_paywall_grace`, `post_rating_grace`, `placement_frequency`, `cooldown`, `not_loaded`, `show_timeout`, `show_failed`.

## 5. Rating Prompt Events (Option A — Optical Delight Sheet)
- `rating_prompt_skipped` (`trigger`, `skip_reason`, optional `flow_type`, `item_id`)
- `rating_prompt_shown` (`trigger`, `variant="optical_delight_sheet"`, `platform`, optional `flow_type`, `item_id`)
- `rating_prompt_action` (`trigger`, `action="rate" | "dismiss"`, `platform`, optional `flow_type`, `item_id`)
- `rating_native_requested` (`trigger`, `used_fallback_url`, `platform`, optional `flow_type`, `item_id`)

