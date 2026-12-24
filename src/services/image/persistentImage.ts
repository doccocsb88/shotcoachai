import * as FileSystem from 'expo-file-system/legacy';

const IMAGE_DIR = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory}shotcoach-images/`;
let imageDirSeq = 0;
let ensureImageDirPromise: Promise<void> | null = null;

function createUniqueFileSuffix(): string {
  imageDirSeq += 1;
  return `${Date.now()}-${imageDirSeq}-${Math.random().toString(36).slice(2, 6)}`;
}

export function resolveLocalImageUri(imageUri: string | undefined): string | undefined {
  if (!imageUri) return undefined;
  if (imageUri.startsWith('http') || imageUri.startsWith('mock_')) return imageUri;

  // Fix changing iOS simulator/device UUIDs by extracting the filename
  // and appending it to the current app's document/cache directory.
  const match = imageUri.match(/shotcoach-images\/([^/]+)$/);
  if (match) {
    return `${IMAGE_DIR}${match[1]}`;
  }

  return imageUri;
}

export async function persistImageFile(imageUri: string, filePrefix: string): Promise<string> {
  const resolvedUri = resolveLocalImageUri(imageUri);
  if (!resolvedUri || resolvedUri.startsWith('mock_') || resolvedUri.startsWith('http')) {
    return resolvedUri || imageUri;
  }

  const sourceUri = normalizeFileUri(resolvedUri);
  if (sourceUri.startsWith(IMAGE_DIR)) {
    return sourceUri;
  }

  await ensureImageDir();
  const info = await FileSystem.getInfoAsync(sourceUri);
  if (!info.exists) {
    return resolvedUri;
  }

  const dest = `${IMAGE_DIR}${filePrefix}-${createUniqueFileSuffix()}${inferExtension(resolvedUri)}`;
  await FileSystem.copyAsync({
    from: sourceUri,
    to: dest
  });
  return dest;
}

/** Deletes only our own copies under IMAGE_DIR; anything else (Photos, cache, remote) is left alone. */
export async function deletePersistedImages(imageUris: string[]): Promise<void> {
  await Promise.all(
    imageUris.map(async imageUri => {
      const resolved = resolveLocalImageUri(imageUri);
      if (!resolved) return;
      const fileUri = normalizeFileUri(resolved);
      if (!fileUri.startsWith(IMAGE_DIR)) return;
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => undefined);
    })
  );
}

export async function writeBase64ImageToPersistentStorage(
  base64: string,
  filePrefix = 'ai-guide'
): Promise<string> {
  await ensureImageDir();
  const fileUri = `${IMAGE_DIR}${filePrefix}-${createUniqueFileSuffix()}.png`;

  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64
  });

  return fileUri;
}

export function normalizeFileUri(imageUri: string): string {
  if (imageUri.startsWith('file://')) {
    return imageUri;
  }
  if (imageUri.startsWith('/')) {
    return `file://${imageUri}`;
  }
  return imageUri;
}

async function ensureImageDir(): Promise<void> {
  if (!ensureImageDirPromise) {
    ensureImageDirPromise = (async () => {
      const info = await FileSystem.getInfoAsync(IMAGE_DIR);
      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(IMAGE_DIR, { intermediates: true });
      }
    })().catch(error => {
      ensureImageDirPromise = null;
      throw error;
    });
  }
  return ensureImageDirPromise;
}

function inferExtension(imageUri: string): string {
  const withoutQuery = imageUri.split('?')[0].toLowerCase();
  if (withoutQuery.endsWith('.png')) return '.png';
  if (withoutQuery.endsWith('.webp')) return '.webp';
  if (withoutQuery.endsWith('.heic')) return '.heic';
  if (withoutQuery.endsWith('.jpeg')) return '.jpeg';
  return '.jpg';
}
