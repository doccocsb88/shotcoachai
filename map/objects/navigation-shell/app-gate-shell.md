---
type: object
cluster: navigation-shell
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Root launch gate (loading -> onboarding -> onboarding_paywall -> main) and splash synchronization.
entity: App.tsx
---

# AppGate Shell

Root application shell (`AppRootShell`) managing the pre-navigation `AppGate` state machine (`'loading' | 'onboarding' | 'onboarding_paywall' | 'main'`) and native splash handoff.

## Why this shape

Separating `AppGate` above `NavigationContainer` prevents authenticated/onboarded route stacks from mounting until theme preferences, onboarding status, Firebase session, and entitlements have hydrated.

## Shape

- Gates: `'loading'` -> `'onboarding'` (if `@shotcoach/onboarding_complete` !== `'1'`) -> `'onboarding_paywall'` (if not premium) -> `'main'` (`AppNavigator`).
- Splash handoff: holds native splash via `SplashScreen.preventAutoHideAsync()` until both `LoadingScreen` layout and `useStudioThemeStore.hydrateStudioPrefs()` finish, with a `350ms` safety timeout and a `1050ms` minimum loading beat.
- Reset flow (`handleResetFlow`): clears `@shotcoach/onboarding_complete` and `@shotcoach/ai_processing_consent`, blocks ads for the reset session, and returns `gate` to `'onboarding'`.

Citations: `App.tsx:29-248`, `src/services/storage/onboardingStorage.ts:3-20`, `src/services/storage/aiProcessingConsentStorage.ts:3-20`

## Connected to

- **owns:** `AppGate`, `LoadingScreen` overlay, `StudioToast`, `RatingPromptSheet`
- **owned-by:** `index.ts` -> `App()`
- **joins:** `AppNavigator`, `OnboardingScreen`, `PaywallScreen`, `useStudioThemeStore`, `FirebaseSession`, `UserManager`, `RatingManager`, `AdsManager`
- **looks-like-but-is-not:** `NavigationOverlays` in `AppNavigator.tsx` (in-app `SettingView`, `PaywallScreen`, and `AppWebView` modals mounted *inside* `gate === 'main'`)

## If you change this

- **Hits:** `src/features/onboarding/LoadingScreen.tsx`, `src/features/onboarding/OnboardingScreen.tsx`, `src/core/navigation/AppNavigator.tsx`, `src/services/storage/onboardingStorage.ts`, `src/services/storage/aiProcessingConsentStorage.ts`
- **Does not hit:** `RootStackParamList` routes or backend API contracts

## Surfaces

| Surface | Role |
|---|---|
| `App.tsx` | drives boot sequence, gate transitions, and global overlays |
| `SettingView` | invokes `onResetFlow` to replay onboarding/consent |

## See

- Source: [App.tsx](../../../App.tsx)
- Onboarding storage: [src/services/storage/onboardingStorage.ts](../../../src/services/storage/onboardingStorage.ts)
- AI consent storage: [src/services/storage/aiProcessingConsentStorage.ts](../../../src/services/storage/aiProcessingConsentStorage.ts)
