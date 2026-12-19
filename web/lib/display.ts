/**
 * The size of this computer's screen, in centimetres, kept in this browser.
 *
 * A browser cannot read a screen's physical size, only its pixels. The degree measurements
 * need the physical size, so the operator enters it once for each computer. The pixel
 * size is read from the screen itself.
 */

/** Where the screen size is kept. */
export const SCREEN_SIZE_STORAGE_KEY = "sightpath.screenSizeCm";

/** Physical screen size in centimetres. */
export interface ScreenSizeCm {
  widthCm: number;
  heightCm: number;
}

/** The range a screen width or height can be entered in, in centimetres. */
export const SCREEN_DIMENSION_MIN_CM = 10;
export const SCREEN_DIMENSION_MAX_CM = 120;

export function isValidScreenDimensionCm(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= SCREEN_DIMENSION_MIN_CM &&
    value <= SCREEN_DIMENSION_MAX_CM
  );
}

/** The screen size saved for this computer, or null when it has not been entered yet. */
export function loadScreenSizeCm(): ScreenSizeCm | null {
  try {
    const raw = window.localStorage.getItem(SCREEN_SIZE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const candidate = parsed as Partial<ScreenSizeCm>;
    if (
      typeof candidate.widthCm !== "number" ||
      typeof candidate.heightCm !== "number" ||
      !isValidScreenDimensionCm(candidate.widthCm) ||
      !isValidScreenDimensionCm(candidate.heightCm)
    ) {
      return null;
    }
    return { widthCm: candidate.widthCm, heightCm: candidate.heightCm };
  } catch {
    return null;
  }
}

/** Keep this computer's screen size. Returns false when the browser refused to store it. */
export function saveScreenSizeCm(size: ScreenSizeCm): boolean {
  try {
    window.localStorage.setItem(SCREEN_SIZE_STORAGE_KEY, JSON.stringify(size));
    return true;
  } catch {
    return false;
  }
}

/** The screen's pixel size and the camera's pixel size, as the browser reports them. */
export interface DisplayResolution {
  screenWidthPx: number;
  screenHeightPx: number;
}

/** The screen resolution the browser reports for this computer. */
export function readScreenResolution(): DisplayResolution {
  return {
    screenWidthPx: window.screen.width * (window.devicePixelRatio || 1),
    screenHeightPx: window.screen.height * (window.devicePixelRatio || 1),
  };
}
