import * as FileSystem from 'expo-file-system/legacy';

const TIMING_LOG_FILE = 'shotcoach-timing.jsonl';

declare global {
  // eslint-disable-next-line no-var
  var __SHOTCOACH_TIMING_LOGS__: Array<{ timestamp: string; stage: string; payload: Record<string, unknown> }> | undefined;
}

export function recordShotCoachTiming(stage: string, payload: Record<string, unknown>): void {
  const entry = {
    timestamp: new Date().toISOString(),
    stage,
    payload
  };

  console.log(`[ShotCoach][Timing][${stage}]`, payload);

  if (!globalThis.__SHOTCOACH_TIMING_LOGS__) {
    globalThis.__SHOTCOACH_TIMING_LOGS__ = [];
  }
  globalThis.__SHOTCOACH_TIMING_LOGS__.push(entry);
  if (globalThis.__SHOTCOACH_TIMING_LOGS__.length > 100) {
    globalThis.__SHOTCOACH_TIMING_LOGS__.shift();
  }

  void appendTimingLineToDocument(entry);
}

async function appendTimingLineToDocument(entry: {
  timestamp: string;
  stage: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  try {
    const dir = FileSystem.documentDirectory;
    if (!dir) {
      return;
    }

    const fileUri = `${dir}${TIMING_LOG_FILE}`;
    const line = `${JSON.stringify(entry)}\n`;
    const info = await FileSystem.getInfoAsync(fileUri);
    const existing = info.exists ? await FileSystem.readAsStringAsync(fileUri) : '';
    await FileSystem.writeAsStringAsync(fileUri, `${existing}${line}`);
  } catch {
    // Best-effort diagnostic logging only.
  }
}
