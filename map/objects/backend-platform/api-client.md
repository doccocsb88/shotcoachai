---
type: object
cluster: backend-platform
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: HTTP transport to Vercel backend (ApiClient, 5 POST routes, 401/403 token retry, timeouts).
entity: src/services/api/ApiClient.ts
---

# ApiClient

Typed HTTP client (`ApiClient`, singleton `shotCoachApiClient`) targeting the external Vercel backend (`DEFAULT_BASE_URL` = `https://shotcoachai-backend.vercel.app`).

## Why this shape

Centralizes Firebase Auth + App Check header injection, one-shot `401`/`403` forced token refresh retry, `AbortController` timeouts (`90s` default, `300s` for image generation), and server-timing telemetry in one transport class.

## Shape

- Base URL: `EXPO_PUBLIC_SHOTCOACH_API_URL ?? 'https://shotcoachai-backend.vercel.app'`.
- Five POST routes: `/api/v1/coach/analyze`, `/api/v1/coach/direct-edit`, `/api/v1/images/edit`, `/api/v1/tools/edit`, `/api/v1/recipes/apply`.
- Auth retry: on HTTP `401` or `403` with `didRetry === false`, calls `authHeadersProvider(true)` (`FirebaseSession.getRequestHeaders(true)`) and retries once.
- Errors: throws `ShotCoachApiError(message, status, details)` (status `0` on abort/timeout).

Citations: `src/services/api/ApiClient.ts:9-367`

## Connected to

- **owns:** `ShotCoachApiError`, 5 request/response DTO contracts
- **owned-by:** singleton `shotCoachApiClient`
- **joins:** `FirebaseSession` (`getRequestHeaders`), `shotCoachBackendService`, `timingLogger`
- **looks-like-but-is-not:** `src/services/openai/` (legacy folder name; live calls go through `shotCoachBackendService` -> `ApiClient`)

## If you change this

- **Hits:** `src/services/api/shotCoachBackendService.ts`, `src/services/firebase/firebaseSession.ts`, `src/services/errors/appError.ts`, `src/services/tracking/trackingConfig.ts` (`normalizeErrorCode`), external backend (`shotcoachai-backend.vercel.app`)
- **Does not hit:** `UserManager`, `PurchaseService`, or `PoseCollection`

## Surfaces

| Surface | Role |
|---|---|
| `shotCoachBackendService` | invokes all 5 API methods |
| `FirebaseSession` | supplies `Authorization` and `X-Firebase-AppCheck` headers |
| External Vercel backend | serves `/api/v1/*` routes |

## See

- Source: [src/services/api/ApiClient.ts](../../../src/services/api/ApiClient.ts)
- Timing logger: [src/services/api/timingLogger.ts](../../../src/services/api/timingLogger.ts)
