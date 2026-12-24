#!/usr/bin/env node
/**
 * Upload localized Google Play Store listings, 9:16 phone screenshots, and
 * 1024x500 Feature Graphics via the Google Play Android Developer API v3.
 *
 * Zero third-party dependencies (Node built-ins + global fetch only).
 *
 * Usage:
 *   node scripts/upload-playstore-metadata.mjs --dry-run
 *   node scripts/upload-playstore-metadata.mjs --validate
 *   node scripts/upload-playstore-metadata.mjs --commit
 *   node scripts/upload-playstore-metadata.mjs --commit --send-for-review
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const DEFAULT_PACKAGE = 'co.q7labs.shotcoachai';
const DEFAULT_ASO_MD = path.join(REPO_ROOT, 'store-listing/android/ASO_METADATA_LOCALIZATIONS.md');
const DEFAULT_ASSETS_ROOT = path.join(REPO_ROOT, 'store-listing/android');
const FALLBACK_KEY_PATHS = [
  path.join(REPO_ROOT, 'android/keys/play-service-account.json'),
  path.resolve(REPO_ROOT, '../clone-android/keys/android-emoj-eb1188e082f0.json'),
];

const LOCALE_TO_FOLDER = {
  'en-US': 'en',
  vi: 'vi',
  'pt-BR': 'pt-BR',
  id: 'id',
  'ru-RU': 'ru',
  ms: 'ms',
  th: 'th',
  'ja-JP': 'ja',
  'ko-KR': 'ko',
};

const ORDERED_SLIDE_FILES = [
  '01-editorial-hero.png',
  '02-effortless-posing.png',
  '03-step-into-frame.png',
  '04-film-35mm.png',
  '05-instant-upgrade.png',
  '06-lifestyle-finale.png',
];
const FEATURE_GRAPHIC_FILE = 'feature-graphic-1024x500.png';

function printHelp() {
  console.log(`Usage: node scripts/upload-playstore-metadata.mjs [options]

Modes (defaults to --dry-run if neither --validate nor --commit is set):
  --dry-run            Parse ASO markdown & verify local PNG files only (no network)
  --validate           Upload into a temporary Play edit, run edits.validate, then delete edit
  --commit             Upload, validate, and commit (with changesNotSentForReview=true)
  --send-for-review    Used with --commit to submit changes directly for Google Play review

Options:
  --key <path>         Path to Google Play service account JSON key
  --package <id>       Android applicationId (default: ${DEFAULT_PACKAGE})
  --langs <csv>        Comma-separated Play locales (e.g. pt-BR,id,ru-RU,ms,th,ja-JP)
  --skip-text          Skip updating title / shortDescription / fullDescription
  --skip-images        Skip updating phoneScreenshots & featureGraphic
  -h, --help           Show this help message
`);
}

function parseArgs(argv) {
  const opts = {
    mode: 'dry-run',
    sendForReview: false,
    keyPath: null,
    packageName: DEFAULT_PACKAGE,
    langs: null,
    skipText: false,
    skipImages: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.mode = 'dry-run';
    else if (arg === '--validate') opts.mode = 'validate';
    else if (arg === '--commit') opts.mode = 'commit';
    else if (arg === '--send-for-review') opts.sendForReview = true;
    else if (arg === '--skip-text') opts.skipText = true;
    else if (arg === '--skip-images') opts.skipImages = true;
    else if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--key') opts.keyPath = argv[++i];
    else if (arg === '--package') opts.packageName = argv[++i];
    else if (arg === '--langs') {
      opts.langs = argv[++i]
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (opts.sendForReview && opts.mode !== 'commit') {
    throw new Error('--send-for-review can only be used together with --commit');
  }
  return opts;
}

function resolveServiceAccountPath(explicitKeyPath) {
  const candidates = [];
  if (explicitKeyPath) candidates.push(path.resolve(explicitKeyPath));
  if (process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) {
    candidates.push(path.resolve(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON));
  }
  candidates.push(...FALLBACK_KEY_PATHS);

  for (const p of candidates) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      return p;
    }
  }
  throw new Error(
    `Google Play service account JSON not found. Checked:\n  - ${candidates.join('\n  - ')}`
  );
}

function dedentBlock(raw) {
  return raw
    .split(/\r?\n/)
    .map(line => (line.startsWith('  ') ? line.slice(2) : line))
    .join('\n');
}

function parseAsoMarkdown(mdPath) {
  const content = fs.readFileSync(mdPath, 'utf8');
  const sectionRe =
    /### 3\.\d+ [^\n]+\(`([^`]+)`\)\r?\n\r?\n- \*\*App Name \(\d+\/30\):\*\* `([^`]+)`\r?\n- \*\*Short Description \(\d+\/80\):\*\* `([^`]+)`\r?\n- \*\*Full Description:\*\*\r?\n  ```text\r?\n([\s\S]*?)\r?\n  ```/g;

  const locales = [];
  let match;
  while ((match = sectionRe.exec(content)) !== null) {
    const [, language, title, shortDescription, fullRaw] = match;
    const fullDescription = dedentBlock(fullRaw);
    locales.push({
      language,
      title,
      shortDescription,
      fullDescription,
    });
  }

  if (locales.length === 0) {
    throw new Error(`No locale sections parsed from ${mdPath}`);
  }
  return locales;
}

function prepareLocalePlan(parsedLocales, filterLangs) {
  const byLang = new Map(parsedLocales.map(item => [item.language, item]));
  const targetLangs = filterLangs || parsedLocales.map(item => item.language);

  const plan = [];
  for (const lang of targetLangs) {
    const entry = byLang.get(lang);
    if (!entry) {
      throw new Error(
        `Locale "${lang}" not found in ASO markdown. Available: ${Array.from(byLang.keys()).join(', ')}`
      );
    }
    const folder = LOCALE_TO_FOLDER[lang];
    if (!folder) {
      throw new Error(`No local asset folder mapping defined for Play locale "${lang}"`);
    }

    if (entry.title.length > 30) {
      throw new Error(`${lang} title exceeds 30 chars (${entry.title.length})`);
    }
    if (entry.shortDescription.length > 80) {
      throw new Error(`${lang} shortDescription exceeds 80 chars (${entry.shortDescription.length})`);
    }
    if (entry.fullDescription.length > 4000) {
      throw new Error(`${lang} fullDescription exceeds 4000 chars (${entry.fullDescription.length})`);
    }

    const screenshotsDir = path.join(DEFAULT_ASSETS_ROOT, folder, 'phone-1080x1920');
    const screenshots = ORDERED_SLIDE_FILES.map(fname => path.join(screenshotsDir, fname));
    for (const file of screenshots) {
      if (!fs.existsSync(file)) {
        throw new Error(`Missing screenshot for ${lang}: ${file}`);
      }
    }

    const featureGraphic = path.join(DEFAULT_ASSETS_ROOT, folder, FEATURE_GRAPHIC_FILE);
    if (!fs.existsSync(featureGraphic)) {
      throw new Error(`Missing feature graphic for ${lang}: ${featureGraphic}`);
    }

    plan.push({
      ...entry,
      folder,
      screenshots,
      featureGraphic,
    });
  }
  return plan;
}

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(serviceAccountPath) {
  const raw = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
  if (raw.type !== 'service_account' || !raw.client_email || !raw.private_key) {
    throw new Error(`Invalid service account JSON at ${serviceAccountPath}`);
  }

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({
      iss: raw.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: raw.token_uri || 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer
    .sign(raw.private_key)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const resp = await fetch(raw.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claim}.${signature}`,
    }),
  });
  const data = await resp.json();
  if (!resp.ok || !data.access_token) {
    throw new Error(`OAuth token exchange failed (${resp.status}): ${data.error_description || data.error || 'unknown error'}`);
  }
  return {
    accessToken: data.access_token,
    clientEmail: raw.client_email,
  };
}

async function apiRequest(url, { method = 'GET', token, headers = {}, body, allow404 = false } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...headers,
    },
    body,
  });

  if (allow404 && res.status === 404) {
    return { status: 404, data: null };
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { rawText: text };
    }
  }

  if (!res.ok) {
    const detail = data?.error?.message || text || `HTTP ${res.status}`;
    const err = new Error(`${method} ${url} failed (${res.status}): ${detail}`);
    err.status = res.status;
    err.apiData = data;
    throw err;
  }

  return { status: res.status, data };
}

async function replaceImages(baseApi, baseUpload, token, editId, language, imageType, filePaths) {
  await apiRequest(`${baseApi}/edits/${editId}/listings/${language}/${imageType}`, {
    method: 'DELETE',
    token,
    allow404: true,
  });

  for (let idx = 0; idx < filePaths.length; idx += 1) {
    const filePath = filePaths[idx];
    const pngBytes = fs.readFileSync(filePath);
    await apiRequest(
      `${baseUpload}/edits/${editId}/listings/${language}/${imageType}?uploadType=media`,
      {
        method: 'POST',
        token,
        headers: { 'Content-Type': 'image/png' },
        body: pngBytes,
      }
    );
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const parsed = parseAsoMarkdown(DEFAULT_ASO_MD);
  const plan = prepareLocalePlan(parsed, opts.langs);

  console.log(`Package: ${opts.packageName} | Mode: ${opts.mode} | Locales: ${plan.length}`);
  for (const item of plan) {
    console.log(
      `  [${item.language}] title=${item.title.length}/30 short=${item.shortDescription.length}/80 full=${item.fullDescription.length}/4000 | folder=${item.folder} (6 slides + 1 feature)`
    );
  }

  if (opts.mode === 'dry-run') {
    const totalScreenshots = plan.reduce((sum, x) => sum + x.screenshots.length, 0);
    console.log(
      `Dry-run OK: ${plan.length} locales, ${totalScreenshots} screenshots, ${plan.length} feature graphics verified on disk.`
    );
    return;
  }

  const keyPath = resolveServiceAccountPath(opts.keyPath);
  const { accessToken, clientEmail } = await getAccessToken(keyPath);
  console.log(`Authenticated via ${clientEmail} (${keyPath})`);

  const baseApi = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${opts.packageName}`;
  const baseUpload = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${opts.packageName}`;

  const { data: edit } = await apiRequest(`${baseApi}/edits`, {
    method: 'POST',
    token: accessToken,
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const editId = edit.id;
  console.log(`Opened Play edit: ${editId}`);

  let committed = false;
  try {
    for (const item of plan) {
      if (!opts.skipText) {
        await apiRequest(`${baseApi}/edits/${editId}/listings/${item.language}`, {
          method: 'PUT',
          token: accessToken,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: item.language,
            title: item.title,
            shortDescription: item.shortDescription,
            fullDescription: item.fullDescription,
          }),
        });
        console.log(`  ✓ ${item.language}: updated text listing`);
      }

      if (!opts.skipImages) {
        await replaceImages(
          baseApi,
          baseUpload,
          accessToken,
          editId,
          item.language,
          'phoneScreenshots',
          item.screenshots
        );
        console.log(`  ✓ ${item.language}: uploaded ${item.screenshots.length} phoneScreenshots (01..06)`);

        await replaceImages(
          baseApi,
          baseUpload,
          accessToken,
          editId,
          item.language,
          'featureGraphic',
          [item.featureGraphic]
        );
        console.log(`  ✓ ${item.language}: uploaded 1 featureGraphic`);
      }
    }

    await apiRequest(`${baseApi}/edits/${editId}:validate`, {
      method: 'POST',
      token: accessToken,
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    console.log(`edits.validate OK for ${plan.length} locale(s).`);

    if (opts.mode === 'commit') {
      const commitQuery = opts.sendForReview ? '' : '?changesNotSentForReview=true';
      const { data: commitRes } = await apiRequest(`${baseApi}/edits/${editId}:commit${commitQuery}`, {
        method: 'POST',
        token: accessToken,
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      committed = true;
      console.log(
        `Committed edit ${commitRes?.id || editId} (${opts.sendForReview ? 'sent for review' : 'held with changesNotSentForReview=true'}).`
      );
    }
  } finally {
    if (!committed) {
      try {
        await apiRequest(`${baseApi}/edits/${editId}`, {
          method: 'DELETE',
          token: accessToken,
        });
        console.log(`Deleted temporary/uncommitted edit ${editId}.`);
      } catch (cleanupErr) {
        console.error(`Warning: failed to delete edit ${editId}: ${cleanupErr.message}`);
      }
    }
  }
}

main().catch(err => {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
});
