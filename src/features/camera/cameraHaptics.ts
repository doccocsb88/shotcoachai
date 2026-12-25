import * as Haptics from 'expo-haptics';

export function triggerShutterHaptic(enabled: boolean): void {
  if (!enabled) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
}

export function triggerControlHaptic(enabled: boolean): void {
  if (!enabled) return;
  void Haptics.selectionAsync().catch(() => undefined);
}

const GUIDANCE_HAPTIC_COOLDOWN_MS = 2500;
let lastGuidanceHapticAt = 0;

/** Shares one cooldown with the horizon lock so the two guides never buzz back to back. */
export function triggerPowerPointLockHaptic(enabled: boolean): void {
  if (!enabled || Date.now() - lastGuidanceHapticAt < GUIDANCE_HAPTIC_COOLDOWN_MS) return;
  lastGuidanceHapticAt = Date.now();
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function triggerHorizonLockHaptic(
  enabled: boolean,
  isTargetAngleLock = false
): void {
  if (!enabled) return;
  lastGuidanceHapticAt = Date.now();
  const style = isTargetAngleLock
    ? Haptics.ImpactFeedbackStyle.Medium
    : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(style).catch(() => undefined);
}
