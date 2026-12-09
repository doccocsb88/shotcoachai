#!/usr/bin/env node
/**
 * Build and publish the OTA Pose Collection catalog manifest (`pose-collection/catalog.json`)
 * to Cloudflare R2 with short cache-control (`public, max-age=60, must-revalidate`)
 * so installed apps pick up new/updated R2 pose collections without rebuilding.
 *
 * Usage:
 *   npm run publish:poses
 *   npm run publish:poses -- --collection coffee_minimal
 *   npm run publish:poses -- --all-assets
 *   npm run publish:poses -- --dry-run
 *   npm run publish:poses -- --no-verify
 */

import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import {
  ASSETS_COLLECTIONS_DIR,
  MOBILE_ROOT,
  buildRemoteCatalogManifest,
  getR2CollectionIds,
  loadR2PublicBaseUrl
} from './lib/pose-catalog-builder.mjs';

const MANIFEST_LOCAL_PATH = path.join(MOBILE_ROOT, 'assets/pose-collection/catalog.json');
const UPLOADER_SCRIPT = path.join(MOBILE_ROOT, 'scripts/upload-r2-assets.mjs');
const MANIFEST_CACHE_CONTROL = 'public, max-age=60, must-revalidate';

function parseArgs(argv) {
  const options = {
    collections: [],
    allAssets: false,
    dryRun: false,
    verify: true
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--collection' || arg === '-c') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error(`Missing collection id after ${arg}`);
      }
      options.collections.push(value);
      i += 1;
    } else if (arg === '--all-assets') {
      options.allAssets = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--no-verify') {
      options.verify = false;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Usage: npm run publish:poses [-- [options]]',
          '',
          'Options:',
          '  --collection, -c <id>  Upload assets for a specific R2 collection first (repeatable)',
          '  --all-assets           Upload assets for every R2 collection before publishing catalog.json',
          '  --dry-run              Write local assets/pose-collection/catalog.json without uploading',
          '  --no-verify            Skip post-upload HTTP GET verification'
        ].join('\n')
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function runUploader(args) {
  execFileSync(process.execPath, [UPLOADER_SCRIPT, ...args], {
    cwd: MOBILE_ROOT,
    stdio: 'inherit'
  });
}

async function verifyRemoteManifest(expectedCollections, expectedPoses) {
  const r2Base = loadR2PublicBaseUrl();
  const url = `${r2Base}/pose-collection/catalog.json?t=${Date.now()}`;
  console.log(`\n[Verify] GET ${url}`);

  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' }
  });
  if (!response.ok) {
    throw new Error(`Verification failed: HTTP ${response.status}`);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected content-type: ${contentType}`);
  }
  const payload = await response.json();
  if (payload?.schemaVersion !== 1 || !Array.isArray(payload?.collections)) {
    throw new Error('Verification failed: invalid catalog payload schema');
  }
  const actualPoses = payload.collections.reduce(
    (sum, col) => sum + (Array.isArray(col.poses) ? col.poses.length : 0),
    0
  );
  if (payload.collections.length !== expectedCollections || actualPoses !== expectedPoses) {
    throw new Error(
      `Verification mismatch: expected ${expectedCollections} collections / ${expectedPoses} poses, got ${payload.collections.length} / ${actualPoses}`
    );
  }
  console.log(
    `[Verify] OK — HTTP ${response.status}, ${payload.collections.length} collections, ${actualPoses} poses.`
  );
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const r2Ids = getR2CollectionIds();
  if (r2Ids.length === 0) {
    throw new Error(`No R2 collections found in ${ASSETS_COLLECTIONS_DIR}`);
  }

  const collectionsToUpload = options.allAssets ? r2Ids : options.collections;
  for (const collectionId of collectionsToUpload) {
    const colDir = path.join(ASSETS_COLLECTIONS_DIR, collectionId);
    if (!fs.existsSync(colDir)) {
      throw new Error(`Collection directory not found: ${colDir}`);
    }
    const uploaderArgs = [
      `assets/pose-collection/collections/${collectionId}`,
      '--prefix',
      `pose-collection/collections/${collectionId}`
    ];
    if (options.dryRun) {
      uploaderArgs.push('--dry-run');
    }
    console.log(`\n[Publish] Uploading collection assets: ${collectionId}`);
    runUploader(uploaderArgs);
  }

  const manifest = buildRemoteCatalogManifest(r2Ids);
  const totalPoses = manifest.collections.reduce((sum, col) => sum + col.poses.length, 0);

  fs.mkdirSync(path.dirname(MANIFEST_LOCAL_PATH), { recursive: true });
  fs.writeFileSync(MANIFEST_LOCAL_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `\n[Publish] Wrote ${MANIFEST_LOCAL_PATH} (${manifest.collections.length} collections, ${totalPoses} poses, ${Object.keys(manifest.kindLabels).length} kindLabels)`
  );

  if (options.dryRun) {
    runUploader([
      'assets/pose-collection/catalog.json',
      '--prefix',
      'pose-collection',
      '--overwrite',
      '--cache-control',
      MANIFEST_CACHE_CONTROL,
      '--dry-run'
    ]);
    return;
  }

  runUploader([
    'assets/pose-collection/catalog.json',
    '--prefix',
    'pose-collection',
    '--overwrite',
    '--cache-control',
    MANIFEST_CACHE_CONTROL
  ]);

  if (options.verify) {
    await verifyRemoteManifest(manifest.collections.length, totalPoses);
  }
}

main().catch(err => {
  console.error('[Publish] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
