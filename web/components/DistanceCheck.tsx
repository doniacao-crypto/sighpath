"use client";

import { useEffect, useState } from "react";

import {
  distanceInstruction,
  distanceStatus,
  estimateDistanceCm,
  type DistanceStatus,
} from "../lib/distance";

export interface DistanceCheckProps {
  /** Reads the newest distance between the irises, in camera pixels, or null. */
  readInterPupilPx(): number | null;
  /** The camera picture width in pixels, or 0 before the camera is open. */
  readFrameWidthPx(): number;
  /** The patient's recorded pupil distance in centimetres. */
  pupilDistanceCm: number;
  /** Called with the status whenever it changes, so the start button can be gated. */
  onStatus(status: DistanceStatus | null): void;
}

/**
 * Shows how far the patient sits from the camera, in plain words, and tells the parent
 * whether the distance is right so it can hold back calibration or a test.
 *
 * The distance is an estimate from face size, not a measurement; it is labelled that way.
 */
export function DistanceCheck({
  readInterPupilPx,
  readFrameWidthPx,
  pupilDistanceCm,
  onStatus,
}: DistanceCheckProps) {
  const [distanceCm, setDistanceCm] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const estimate = estimateDistanceCm({
        interPupilPx: readInterPupilPx() ?? 0,
        pupilDistanceCm,
        frameWidthPx: readFrameWidthPx(),
      });
      setDistanceCm(estimate);
      onStatus(estimate === null ? null : distanceStatus(estimate));
    }, 250);
    return () => window.clearInterval(timer);
  }, [readInterPupilPx, readFrameWidthPx, pupilDistanceCm, onStatus]);

  if (distanceCm === null) {
    return (
      <div className="sp-notice sp-notice--info" style={{ marginTop: "1rem" }}>
        <span className="sp-notice-title">Looking for your face</span>
        <p>Sit facing the camera so SightPath can see both eyes.</p>
      </div>
    );
  }

  const status = distanceStatus(distanceCm);
  return (
    <div
      className={`sp-notice ${status === "ok" ? "sp-notice--info" : "sp-notice--warn"}`}
      style={{ marginTop: "1rem" }}
    >
      <span className="sp-notice-title">
        About {Math.round(distanceCm)} cm from the camera (estimate)
      </span>
      <p>{distanceInstruction(status)}</p>
    </div>
  );
}
