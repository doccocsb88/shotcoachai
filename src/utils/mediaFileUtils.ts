import * as FileSystem from 'expo-file-system/legacy';

export const SAFE_MEDIA_ERROR_MESSAGES = [
  'Photo library permission was denied.',
  'Sharing is not available on this device.'
] as const;

export function deleteFileQuietly(uri: string | null | undefined): void {
  if (!uri || !uri.startsWith('file://')) return;
  void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}
