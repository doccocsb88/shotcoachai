# Cloudflare R2 Asset Hosting & Upload

Reference guide for uploading and serving static assets for **ShotCoach AI** via Cloudflare R2.

## Bucket Overview

| Setting | Value |
|---|---|
| Cloudflare Account | `Mrhaihcmus@gmail.com's Account` (`8efd620ef1e06bbdd0b1efa41f2ea229`) |
| Bucket Name | `shotcoachai-assets` |
| Location | `Asia-Pacific (APAC)` |
| Default Storage Class | `Standard` |
| Isolation | Separate bucket from `talktobudda-media` |
| S3 API Endpoint | `https://8efd620ef1e06bbdd0b1efa41f2ea229.r2.cloudflarestorage.com` |
| Public Development URL (`r2.dev`) | `https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev` |
| API Token | `shotcoachai-assets-rw` (Account API Token, `Object Read & Write`, scoped strictly to `shotcoachai-assets`) |

## Environment Variables & Security

Local upload credentials live in the gitignored `.env` file (see `.env.example` for the template):

```env
R2_ACCOUNT_ID=8efd620ef1e06bbdd0b1efa41f2ea229
R2_BUCKET=shotcoachai-assets
R2_ENDPOINT=https://8efd620ef1e06bbdd0b1efa41f2ea229.r2.cloudflarestorage.com
R2_PUBLIC_URL=https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
```

> **Security rules:**
> - **Never** commit `R2_ACCESS_KEY_ID` or `R2_SECRET_ACCESS_KEY` to git or documentation.
> - **Never** prefix R2 credential variables with `EXPO_PUBLIC_` (Expo inlines `EXPO_PUBLIC_*` into the mobile app JS bundle).

## Upload CLI (`scripts/upload-r2-assets.mjs`)

Zero-dependency Node.js ESM script (uses AWS Signature Version 4 with `node:crypto` and `fetch`, auto-loads `.env`). Also exposed via `npm run upload:r2`.

### Options

| Argument / Flag | Description |
|---|---|
| `<localPath>` | File or directory to upload (directories are walked recursively; `.DS_Store` and dotfiles are skipped) |
| `--prefix <remotePrefix>` | Optional remote key prefix (e.g. `pose-collection` → `pose-collection/<relative-path>`) |
| `--dry-run` | Preview `PUT` operations and public URLs without uploading |
| `--overwrite` | Force upload even if remote object `ETag` matches local MD5 |
| `--cache-control <value>` | Custom `Cache-Control` header (default: `public, max-age=31536000, immutable`) |
| `--test` | Run a non-destructive smoke test (`PUT`, `HEAD` ETag check, public `r2.dev` `GET`, `DELETE`, post-delete `404` check) |

### Behavior

- **Unchanged file skip**: Unless `--overwrite` is set, the script issues a `HEAD` request first and skips files whose remote `ETag` already matches the local MD5 hash.
- **MIME types**: Automatically sets `Content-Type` for `.webp`, `.png`, `.jpg`, `.jpeg`, `.svg`, `.json`, `.gif`, `.mp4`, `.mov`, `.mp3`, `.wav`, `.pdf`, `.txt`, `.html`, `.css`, `.js` (fallback: `application/octet-stream`).
- **Concurrency**: Uploads up to 5 files concurrently.

### Examples

```bash
# 1. Verify credentials and public URL connectivity
npm run upload:r2 -- --test

# 2. Preview uploading a directory without modifying R2
npm run upload:r2 -- ../shotcoachai-r2-assets/pose-collection --prefix pose-collection --dry-run

# 3. Upload a directory to shotcoachai-assets/pose-collection/...
npm run upload:r2 -- ../shotcoachai-r2-assets/pose-collection --prefix pose-collection

# 4. Upload a single file to shotcoachai-assets/recipes/v2_recipes.json
npm run upload:r2 -- v2_recipes.json --prefix recipes
```

### Public URL Format

Uploaded objects are served at:

```text
https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/<prefix>/<relative-path>
```
