import * as Haptics from 'expo-haptics';

export function triggerShutterHaptic(enabled: boolean): void {
  if (!enabled) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
}

export function triggerControlHaptic(enabled: boolean): void {
  if (!enabled) return;
  void Haptics.selectionAsync().catch(() => undefined);
}

export function triggerHorizonLockHaptic(
  enabled: boolean,
  isTargetAngleLock = false
): void {
  if (!enabled) return;
  const style = isTargetAngleLock
    ? Haptics.ImpactFeedbackStyle.Medium
    : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(style).catch(() => undefined);
}
