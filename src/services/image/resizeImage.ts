import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';

const MAX_LONG_EDGE = 1536;
const MAX_FILE_SIZE_BYTES = 2_400_000;
const JPEG_COMPRESSION = 0.82;
const COACH_MAX_LONG_EDGE = 1024;
const COACH_MAX_FILE_SIZE_BYTES = 450_000;
const COACH_JPEG_COMPRESSION = 0.82;

export interface PreparedImage {
  uri: string;
  mimeType: string;
}

export interface ResizeImageOptions {
  maxLongEdge?: number;
  maxFileSizeBytes?: number;
  jpegCompression?: number;
  normalizeUnknownFileSize?: boolean;
}

export const COACH_IMAGE_PRESET: ResizeImageOptions = {
  maxLongEdge: COACH_MAX_LONG_EDGE,
  maxFileSizeBytes: COACH_MAX_FILE_SIZE_BYTES,
  jpegCompression: COACH_JPEG_COMPRESSION,
  normalizeUnknownFileSize: true
};

export async function resizeImageIfNeeded(
  uri: string,
  mimeType = 'image/jpeg',
  options: ResizeImageOptions = {}
): Promise<PreparedImage> {
  const startedAt = Date.now();
  const maxLongEdge = options.maxLongEdge ?? MAX_LONG_EDGE;
  const maxFileSizeBytes = options.maxFileSizeBytes ?? MAX_FILE_SIZE_BYTES;
  const jpegCompression = options.jpegCompression ?? JPEG_COMPRESSION;
  const normalizeUnknownFileSize = options.normalizeUnknownFileSize ?? false;
  const size = await getImageSize(uri);
  const longEdge = Math.max(size.width, size.height);
  const fileInfo = await FileSystem.getInfoAsync(uri);
  const fileSize = fileInfo.exists ? fileInfo.size ?? 0 : 0;
  const shouldNormalizeToJpeg =
    mimeType !== 'image/jpeg' ||
    (normalizeUnknownFileSize && fileSize === 0) ||
    fileSize > maxFileSizeBytes;

  if (longEdge <= maxLongEdge && !shouldNormalizeToJpeg) {
    if (__DEV__) {
      console.log('[ShotCoach][ImageResize]', {
        action: 'skip',
        presetMaxLongEdge: maxLongEdge,
        presetMaxBytes: maxFileSizeBytes,
        presetCompression: jpegCompression,
        normalizeUnknownFileSize,
        srcWidth: size.width,
        srcHeight: size.height,
        srcBytes: fileSize,
        srcMimeType: mimeType,
        outWidth: size.width,
        outHeight: size.height,
        outBytes: fileSize,
        ms: Date.now() - startedAt
      });
    }
    return { uri, mimeType };
  }

  const resize =
    size.width >= size.height
      ? { width: maxLongEdge }
      : { height: maxLongEdge };

  const result = await ImageManipulator.manipulateAsync(
    uri,
    longEdge > maxLongEdge ? [{ resize }] : [],
    {
      compress: jpegCompression,
      format: ImageManipulator.SaveFormat.JPEG
    }
  );

  if (__DEV__) {
    const outInfo = await FileSystem.getInfoAsync(result.uri);
    console.log('[ShotCoach][ImageResize]', {
      action: longEdge > maxLongEdge ? 'resize_and_compress' : 'recompress',
      presetMaxLongEdge: maxLongEdge,
      presetMaxBytes: maxFileSizeBytes,
      presetCompression: jpegCompression,
      normalizeUnknownFileSize,
      srcWidth: size.width,
      srcHeight: size.height,
      srcBytes: fileSize,
      srcMimeType: mimeType,
      outWidth: result.width,
      outHeight: result.height,
      outBytes: outInfo.exists ? outInfo.size ?? 0 : 0,
      ms: Date.now() - startedAt
    });
  }

  return {
    uri: result.uri,
    mimeType: 'image/jpeg'
  };
}

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      reject
    );
  });
}
