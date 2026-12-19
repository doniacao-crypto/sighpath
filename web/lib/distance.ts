/**
 * Estimate how far the patient's eyes are from the webcam, from the size of the face in the
 * picture.
 *
 * A pinhole camera maps a real length to pixels: pixels = focal * length / distance. The
 * pupil distance is a real length the operator recorded, so distance = focal * pupil / pixels.
 *
 * The focal length is not measured. It is assumed from a horizontal field of view, the same
 * assumption the desktop app makes (62 degrees). The docs (webcam-gaze-tracking-accuracy.md)
 * show this can be off by tens of percent, so the result is an approximate distance, not a
 * measurement, and the UI labels it that way.
 */

/** The horizontal field of view the desktop assumes for a typical webcam, in degrees. */
export const ASSUMED_HORIZONTAL_FOV_DEG = 62;

/** The range the patient should sit in, in centimetres: the comfortable viewing band. */
export const TOO_CLOSE_BELOW_CM = 50;
export const TOO_FAR_ABOVE_CM = 70;

/** Focal length in pixels for a frame of this width, from the assumed field of view. */
export function focalLengthPx(
  frameWidthPx: number,
  hfovDeg = ASSUMED_HORIZONTAL_FOV_DEG
): number {
  const halfAngle = (hfovDeg * Math.PI) / 360;
  return frameWidthPx / 2 / Math.tan(halfAngle);
}

/**
 * Approximate eye-to-camera distance in cm.
 *
 * `interPupilPx` is the distance between the two pupils in the picture; `pupilDistanceCm` is
 * the patient's recorded pupil distance; `frameWidthPx` is the camera picture width.
 * Returns null when the inputs cannot give a distance (no face, or a zero size).
 */
export function estimateDistanceCm(input: {
  interPupilPx: number;
  pupilDistanceCm: number;
  frameWidthPx: number;
}): number | null {
  if (
    input.interPupilPx <= 0 ||
    input.pupilDistanceCm <= 0 ||
    input.frameWidthPx <= 0
  ) {
    return null;
  }
  const focal = focalLengthPx(input.frameWidthPx);
  return (focal * input.pupilDistanceCm) / input.interPupilPx;
}

/** How the patient's distance compares with the comfortable band. */
export type DistanceStatus = "tooClose" | "ok" | "tooFar";

export function distanceStatus(distanceCm: number): DistanceStatus {
  if (distanceCm < TOO_CLOSE_BELOW_CM) return "tooClose";
  if (distanceCm > TOO_FAR_ABOVE_CM) return "tooFar";
  return "ok";
}

/** The instruction to show, in plain words. */
export function distanceInstruction(status: DistanceStatus): string {
  if (status === "tooClose")
    return "Move back a little. You are too close to the camera.";
  if (status === "tooFar")
    return "Move closer. You are too far from the camera.";
  return "Good distance. Stay here.";
}
