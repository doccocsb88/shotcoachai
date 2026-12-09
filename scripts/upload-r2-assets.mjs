#!/usr/bin/env node
/**
 * Zero-dependency Cloudflare R2 asset uploader using AWS Signature Version 4.
 *
 * Usage:
 *   node scripts/upload-r2-assets.mjs <localPath> [--prefix <remotePrefix>] [--dry-run] [--overwrite] [--cache-control <value>]
 *   node scripts/upload-r2-assets.mjs --test
 */

import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const EMPTY_SHA256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const DEFAULT_CACHE_CONTROL = "public, max-age=31536000, immutable";
const CONCURRENCY = 5;

const MIME_TYPES = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
};

/**
 * Load key=value pairs from .env into process.env without overwriting existing env vars.
 */
function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function getConfig() {
  loadDotEnv(path.join(REPO_ROOT, ".env"));

  const required = [
    "R2_ENDPOINT",
    "R2_BUCKET",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
  ];
  const missing = required.filter((k) => !process.env[k]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required R2 environment variable(s): ${missing.join(", ")}`
    );
  }

  return {
    endpoint: process.env.R2_ENDPOINT.trim().replace(/\/+$/, ""),
    bucket: process.env.R2_BUCKET.trim(),
    accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim(),
    publicUrl: process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "") || "",
  };
}

function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function md5Hex(data) {
  return crypto.createHash("md5").update(data).digest("hex");
}

function hmacSha256(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function encodeRfc3986Segment(segment) {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeKeyPath(key) {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .filter(Boolean)
    .map(encodeRfc3986Segment)
    .join("/");
}

function formatAmzDates(date = new Date()) {
  const iso = date.toISOString();
  const dateStamp = iso.slice(0, 10).replace(/-/g, "");
  const amzDate = `${dateStamp}T${iso.slice(11, 19).replace(/:/g, "")}Z`;
  return { dateStamp, amzDate };
}

/**
 * Send a SigV4-signed request to Cloudflare R2 S3-compatible endpoint.
 */
async function signedR2Request(config, method, key, options = {}) {
  const { body, headers: extraHeaders = {} } = options;
  const encodedKey = encodeKeyPath(key);
  const url = new URL(`${config.endpoint}/${config.bucket}/${encodedKey}`);

  const payloadHash = body !== undefined ? sha256Hex(body) : EMPTY_SHA256;
  const { dateStamp, amzDate } = formatAmzDates();
  const region = "auto";
  const service = "s3";

  const canonicalHeaders =
    `host:${url.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    method,
    url.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers = {
    "x-amz-date": amzDate,
    "x-amz-content-sha256": payloadHash,
    Authorization: authorization,
    ...extraHeaders,
  };

  return fetch(url.toString(), {
    method,
    headers,
    body,
  });
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || "application/octet-stream";
}

function normalizeRemotePrefix(prefix) {
  if (!prefix) return "";
  return prefix.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

async function collectFiles(targetPath) {
  const resolved = path.resolve(targetPath);
  const stat = await fsp.stat(resolved);
  if (stat.isFile()) {
    const name = path.basename(resolved);
    if (name === ".DS_Store" || name.startsWith(".")) {
      return [];
    }
    return [{ fullPath: resolved, relativePath: name }];
  }

  if (!stat.isDirectory()) {
    throw new Error(`Unsupported path type: ${resolved}`);
  }

  const results = [];
  async function walk(dir) {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === ".DS_Store" || entry.name.startsWith(".")) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        results.push({
          fullPath,
          relativePath: path.relative(resolved, fullPath).replace(/\\/g, "/"),
        });
      }
    }
  }
  await walk(resolved);
  return results;
}

function printUsage() {
  console.log(
    [
      "Usage:",
      "  node scripts/upload-r2-assets.mjs <localPath> [--prefix <remotePrefix>] [--dry-run] [--overwrite] [--cache-control <value>]",
      "  node scripts/upload-r2-assets.mjs --test",
    ].join("\n")
  );
}

function parseArgs(argv) {
  const args = {
    test: false,
    dryRun: false,
    overwrite: false,
    prefix: "",
    cacheControl: DEFAULT_CACHE_CONTROL,
    localPath: "",
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--test") {
      args.test = true;
    } else if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--overwrite") {
      args.overwrite = true;
    } else if (token === "--prefix") {
      const val = argv[++i];
      if (val === undefined) throw new Error("Missing value for --prefix");
      args.prefix = normalizeRemotePrefix(val);
    } else if (token === "--cache-control") {
      const val = argv[++i];
      if (val === undefined)
        throw new Error("Missing value for --cache-control");
      args.cacheControl = val;
    } else if (token === "--help" || token === "-h") {
      printUsage();
      process.exit(0);
    } else if (token.startsWith("--")) {
      throw new Error(`Unknown option: ${token}`);
    } else if (!args.localPath) {
      args.localPath = token;
    } else {
      throw new Error(`Unexpected extra argument: ${token}`);
    }
  }

  return args;
}

async function runSmokeTest(config) {
  const testKey = "_r2_smoke_test.txt";
  const payload = Buffer.from(`shotcoachai-r2-smoke-test:${Date.now()}\n`);
  const expectedMd5 = md5Hex(payload);

  console.log(`[R2 Test] Bucket: ${config.bucket}`);
  console.log(`[R2 Test] 1/5 PUT ${testKey}...`);
  const putRes = await signedR2Request(config, "PUT", testKey, {
    body: payload,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Length": String(payload.byteLength),
      "Cache-Control": "no-store",
    },
  });
  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`PUT failed (${putRes.status}): ${errText}`);
  }

  console.log(`[R2 Test] 2/5 HEAD ${testKey} (verify ETag)...`);
  const headRes = await signedR2Request(config, "HEAD", testKey);
  if (headRes.status !== 200) {
    throw new Error(`HEAD expected 200, got ${headRes.status}`);
  }
  const remoteEtag = (headRes.headers.get("etag") || "")
    .replace(/"/g, "")
    .toLowerCase();
  if (remoteEtag !== expectedMd5) {
    throw new Error(
      `ETag mismatch: expected ${expectedMd5}, got ${remoteEtag}`
    );
  }

  if (config.publicUrl) {
    const publicTarget = `${config.publicUrl}/${testKey}`;
    console.log(`[R2 Test] 3/5 GET ${publicTarget}...`);
    const pubRes = await fetch(publicTarget, { cache: "no-store" });
    if (pubRes.status !== 200) {
      throw new Error(`Public GET expected 200, got ${pubRes.status}`);
    }
    const pubText = await pubRes.text();
    if (pubText !== payload.toString("utf8")) {
      throw new Error("Public GET body did not match uploaded payload");
    }
  } else {
    console.log("[R2 Test] 3/5 Skipped public GET (R2_PUBLIC_URL not set)");
  }

  console.log(`[R2 Test] 4/5 DELETE ${testKey}...`);
  const delRes = await signedR2Request(config, "DELETE", testKey);
  if (delRes.status !== 200 && delRes.status !== 204) {
    const errText = await delRes.text();
    throw new Error(`DELETE failed (${delRes.status}): ${errText}`);
  }

  console.log(`[R2 Test] 5/5 HEAD ${testKey} (verify 404)...`);
  const headAfter = await signedR2Request(config, "HEAD", testKey);
  if (headAfter.status !== 404) {
    throw new Error(`Post-delete HEAD expected 404, got ${headAfter.status}`);
  }

  console.log("[R2 Test] All checks passed.");
}

async function runPool(items, concurrency, worker) {
  let nextIndex = 0;
  async function runner() {
    while (true) {
      const idx = nextIndex++;
      if (idx >= items.length) return;
      await worker(items[idx], idx);
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runner()
  );
  await Promise.all(workers);
}

async function runUpload(config, args) {
  if (!args.localPath) {
    printUsage();
    process.exit(1);
  }

  const files = await collectFiles(args.localPath);
  if (files.length === 0) {
    console.log("No files found to upload.");
    return;
  }

  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  const publicUrls = [];

  await runPool(files, CONCURRENCY, async (file) => {
    const key = args.prefix
      ? `${args.prefix}/${file.relativePath}`
      : file.relativePath;
    const content = await fsp.readFile(file.fullPath);
    const localMd5 = md5Hex(content);
    const contentType = getMimeType(file.fullPath);

    try {
      if (!args.overwrite) {
        const headRes = await signedR2Request(config, "HEAD", key);
        if (headRes.status === 200) {
          const remoteEtag = (headRes.headers.get("etag") || "")
            .replace(/"/g, "")
            .toLowerCase();
          if (remoteEtag === localMd5) {
            skipped++;
            console.log(`SKIP (unchanged): ${key}`);
            if (config.publicUrl) {
              publicUrls.push(`${config.publicUrl}/${encodeKeyPath(key)}`);
            }
            return;
          }
        }
      }

      if (args.dryRun) {
        uploaded++;
        console.log(
          `DRY-RUN PUT: ${key} (${contentType}, ${content.byteLength} bytes)`
        );
        if (config.publicUrl) {
          publicUrls.push(`${config.publicUrl}/${encodeKeyPath(key)}`);
        }
        return;
      }

      const putRes = await signedR2Request(config, "PUT", key, {
        body: content,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(content.byteLength),
          "Cache-Control": args.cacheControl,
        },
      });
      if (!putRes.ok) {
        const errText = await putRes.text();
        throw new Error(`HTTP ${putRes.status}: ${errText}`);
      }

      uploaded++;
      console.log(`UPLOADED: ${key} (${contentType}, ${content.byteLength} bytes)`);
      if (config.publicUrl) {
        publicUrls.push(`${config.publicUrl}/${encodeKeyPath(key)}`);
      }
    } catch (err) {
      failed++;
      console.error(`FAILED: ${key} -> ${err.message}`);
    }
  });

  console.log(
    `\nSummary (${args.dryRun ? "dry-run" : "live"}): uploaded=${uploaded}, skipped=${skipped}, failed=${failed}`
  );
  if (publicUrls.length > 0) {
    console.log("\nPublic URLs:");
    for (const u of publicUrls) {
      console.log(`  ${u}`);
    }
  }

  if (failed > 0) {
    process.exit(1);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = getConfig();
  if (args.test) {
    await runSmokeTest(config);
  } else {
    await runUpload(config, args);
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
