#!/usr/bin/env node
/**
 * Build, merge, and publish the OTA Pose Collection catalog manifest (`pose-collection/catalog.json`)
 * to Cloudflare R2, verify live availability, and automatically clean up published local staging
 * assets so copies are not retained locally after R2 upload.
 *
 * Usage:
 *   npm run publish:poses
 *   npm run publish:poses -- --collection coffee_minimal
 *   npm run publish:poses -- --all-assets
 *   npm run publish:poses -- --remove old_pack_id
 *   npm run publish:poses -- --keep-local
 *   npm run publish:poses -- --dry-run
 *   npm run publish:poses -- --no-verify
 */

import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import {
  MOBILE_ROOT,
  R2_COLLECTIONS_DIR,
  R2_MANIFEST_PATH,
  buildRemoteCatalogManifest,
  fetchRemoteCatalogManifest,
  getR2CollectionIds,
  loadR2PublicBaseUrl,
  mergeRemoteAndLocalManifests
} from './lib/pose-catalog-builder.mjs';

const UPLOADER_SCRIPT = path.join(MOBILE_ROOT, 'scripts/upload-r2-assets.mjs');
const MANIFEST_CACHE_CONTROL = 'public, max-age=60, must-revalidate';

function parseArgs(argv) {
  const options = {
    collections: [],
    removeIds: [],
    allAssets: false,
    keepLocal: false,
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
    } else if (arg === '--remove') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error(`Missing collection id after ${arg}`);
      }
      options.removeIds.push(value);
      i += 1;
    } else if (arg === '--all-assets') {
      options.allAssets = true;
    } else if (arg === '--keep-local') {
      options.keepLocal = true;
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
          '  --collection, -c <id>  Upload & publish specific local staging collection(s) (repeatable)',
          '  --all-assets           Upload & publish all local staging collections in R2 staging dir',
          '  --remove <id>          Remove a collection from remote R2 catalog.json (repeatable)',
          '  --keep-local           Keep local staging assets & catalog.json after publish',
          `  --dry-run              Preview merge, uploads, and cleanup without mutating R2 or local files`,
          '  --no-verify            Skip post-upload HTTP GET verification (also skips local deletion)'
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

async function verifyAssetUrl(url) {
  let res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
  if (res.status === 405 || res.status === 501) {
    res = await fetch(url, { method: 'GET', cache: 'no-store' });
  }
  if (!res.ok) {
    throw new Error(`Verification failed for ${url}: HTTP ${res.status}`);
  }
}

async function verifyRemoteManifest(expectedCollections, expectedPoses, expectedIds, removedIds, uploadedCollections) {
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

  const remoteIdSet = new Set(payload.collections.map(col => col.id));
  for (const id of expectedIds) {
    if (!remoteIdSet.has(id)) {
      throw new Error(`Verification failed: newly published collection "${id}" missing from remote catalog.json`);
    }
  }
  for (const id of removedIds) {
    if (remoteIdSet.has(id)) {
      throw new Error(`Verification failed: removed collection "${id}" still present in remote catalog.json`);
    }
  }

  for (const col of uploadedCollections) {
    if (col.coverImageKey) {
      await verifyAssetUrl(col.coverImageKey);
    }
    const firstOutline = col.poses?.[0]?.overlayImageKey;
    if (firstOutline) {
      await verifyAssetUrl(firstOutline);
    }
  }

  console.log(
    `[Verify] OK — HTTP ${response.status}, ${payload.collections.length} collections, ${actualPoses} poses, asset spot-checks passed.`
  );
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const localIds = getR2CollectionIds();
  const localIdSet = new Set(localIds);

  let targetIds = [];
  if (options.collections.length > 0) {
    for (const id of options.collections) {
      const colDir = path.join(R2_COLLECTIONS_DIR, id);
      if (!fs.existsSync(colDir) || !localIdSet.has(id)) {
        throw new Error(
          `Collection "${id}" not found with _collection.json + collection_metadata.json in ${R2_COLLECTIONS_DIR}`
        );
      }
    }
    targetIds = [...new Set(options.collections)];
  } else if (options.allAssets || (options.removeIds.length === 0 && localIds.length > 0)) {
    targetIds = localIds;
  }

  if (targetIds.length === 0 && options.removeIds.length === 0) {
    throw new Error(
      `No local staging collections found in ${R2_COLLECTIONS_DIR}. Place new collections there to publish, or pass --remove <id> to unpublish from R2.`
    );
  }

  console.log(`[Publish] Fetching current remote catalog.json from R2...`);
  const { status: remoteStatus, manifest: remoteManifest } = await fetchRemoteCatalogManifest();
  console.log(
    remoteStatus === 'ok'
      ? `[Publish] Remote catalog loaded (${remoteManifest.collections.length} existing collections).`
      : `[Publish] Remote catalog not found (404); bootstrapping initial manifest.`
  );

  const localManifest = targetIds.length > 0 ? buildRemoteCatalogManifest(targetIds) : null;
  const mergedManifest = mergeRemoteAndLocalManifests(remoteManifest, localManifest, {
    removeIds: options.removeIds
  });

  if (mergedManifest.collections.length === 0) {
    throw new Error('Refusing to publish empty catalog.json (0 collections after merge).');
  }

  for (const collectionId of targetIds) {
    const colDir = path.join(R2_COLLECTIONS_DIR, collectionId);
    const uploaderArgs = [
      colDir,
      '--prefix',
      `pose-collection/collections/${collectionId}`
    ];
    if (options.dryRun) {
      uploaderArgs.push('--dry-run');
    }
    console.log(`\n[Publish] Uploading collection assets: ${collectionId}`);
    runUploader(uploaderArgs);
  }

  const totalPoses = mergedManifest.collections.reduce((sum, col) => sum + col.poses.length, 0);

  if (options.dryRun) {
    const previewManifestPath = path.join(R2_MANIFEST_PATH);
    console.log(
      `\n[Publish][Dry-Run] Merged manifest: ${mergedManifest.collections.length} collections, ${totalPoses} poses, ${Object.keys(mergedManifest.kindLabels).length} kindLabels`
    );
    console.log(`[Publish][Dry-Run] Would write and upload ${previewManifestPath} -> pose-collection/catalog.json`);
    if (!options.keepLocal) {
      for (const id of targetIds) {
        console.log(`[Cleanup][Dry-Run] Would delete local staging collection: ${path.join(R2_COLLECTIONS_DIR, id)}`);
      }
      console.log(`[Cleanup][Dry-Run] Would delete temporary manifest: ${R2_MANIFEST_PATH}`);
    } else {
      console.log('[Cleanup][Dry-Run] --keep-local set; local staging files would be retained.');
    }
    return;
  }

  fs.mkdirSync(path.dirname(R2_MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(R2_MANIFEST_PATH, `${JSON.stringify(mergedManifest, null, 2)}\n`, 'utf8');
  console.log(
    `\n[Publish] Wrote ${R2_MANIFEST_PATH} (${mergedManifest.collections.length} collections, ${totalPoses} poses, ${Object.keys(mergedManifest.kindLabels).length} kindLabels)`
  );

  runUploader([
    R2_MANIFEST_PATH,
    '--prefix',
    'pose-collection',
    '--overwrite',
    '--cache-control',
    MANIFEST_CACHE_CONTROL
  ]);

  if (options.verify) {
    await verifyRemoteManifest(
      mergedManifest.collections.length,
      totalPoses,
      targetIds,
      options.removeIds,
      localManifest?.collections ?? []
    );
  }

  if (!options.keepLocal) {
    if (!options.verify) {
      console.log('[Cleanup] Skipped local deletion because --no-verify was passed.');
      return;
    }
    for (const id of targetIds) {
      const colDir = path.join(R2_COLLECTIONS_DIR, id);
      fs.rmSync(colDir, { recursive: true, force: true });
      console.log(`[Cleanup] Deleted local staging collection: ${colDir}`);
    }
    fs.rmSync(R2_MANIFEST_PATH, { force: true });
    console.log(`[Cleanup] Deleted temporary manifest: ${R2_MANIFEST_PATH}`);
  }
}

main().catch(err => {
  console.error('[Publish] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
