import type { LiveFilmCameraReadyEvent } from '../photo-recipes/components/LiveFilmCameraView';

export const DEFAULT_ZOOM_OPTIONS: number[] = [1, 2];

/**
 * 0.5×, 1×, 2×, plus one far step only on phones with a telephoto lens: 3, 4 or 5×, whichever
 * first reaches that lens (3× is a small crop on 2–2.5× lenses).
 */
export function getZoomOptions({
  hasUltrawide,
  telephotoZoom = 0,
  maxZoom = 2
}: Pick<LiveFilmCameraReadyEvent, 'hasUltrawide' | 'telephotoZoom' | 'maxZoom'>): number[] {
  const options = hasUltrawide ? [0.5, ...DEFAULT_ZOOM_OPTIONS] : [...DEFAULT_ZOOM_OPTIONS];
  if (telephotoZoom >= 1.9) {
    const far = Math.max(3, Math.ceil(telephotoZoom - 0.05));
    if (far <= 5) options.push(far);
  }
  return options.filter(option => option <= Math.max(1, maxZoom));
}
