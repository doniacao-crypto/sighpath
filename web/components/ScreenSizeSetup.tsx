"use client";

import { useState } from "react";

import {
  isValidScreenDimensionCm,
  saveScreenSizeCm,
  SCREEN_DIMENSION_MAX_CM,
  SCREEN_DIMENSION_MIN_CM,
  type ScreenSizeCm,
} from "../lib/display";

export interface ScreenSizeSetupProps {
  onSaved(size: ScreenSizeCm): void;
}

/**
 * Asks for this computer's screen size, once. The degree measurements need it.
 */
export function ScreenSizeSetup({ onSaved }: ScreenSizeSetupProps) {
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [error, setError] = useState<string | null>(null);

  const widthCm = Number(width);
  const heightCm = Number(height);
  const valid =
    width.trim() !== "" &&
    height.trim() !== "" &&
    isValidScreenDimensionCm(widthCm) &&
    isValidScreenDimensionCm(heightCm);

  const save = () => {
    if (!valid) return;
    const size = { widthCm, heightCm };
    if (!saveScreenSizeCm(size)) {
      setError("This browser refused to remember the screen size.");
      return;
    }
    onSaved(size);
  };

  return (
    <section className="sp-card">
      <h2 className="sp-subtitle">Tell SightPath about this screen</h2>
      <p className="sp-text-dim">
        Measure the width and height of the picture area of this computer&apos;s
        screen, in centimetres, with a ruler or tape. SightPath uses it to turn
        eye movement into degrees. It is asked once for each computer.
      </p>
      <div className="sp-field-row">
        <div className="sp-field">
          <label className="sp-label" htmlFor="screen-width-cm">
            Width (cm)
          </label>
          <input
            id="screen-width-cm"
            className="sp-select"
            inputMode="decimal"
            value={width}
            onChange={(event) => setWidth(event.target.value)}
            placeholder={`${SCREEN_DIMENSION_MIN_CM} to ${SCREEN_DIMENSION_MAX_CM}, e.g. 53.1`}
          />
        </div>
        <div className="sp-field">
          <label className="sp-label" htmlFor="screen-height-cm">
            Height (cm)
          </label>
          <input
            id="screen-height-cm"
            className="sp-select"
            inputMode="decimal"
            value={height}
            onChange={(event) => setHeight(event.target.value)}
            placeholder="e.g. 29.9"
          />
        </div>
      </div>
      {error !== null && (
        <p
          className="sp-notice sp-notice--error"
          style={{ marginTop: "0.75rem" }}
        >
          {error}
        </p>
      )}
      <div className="sp-actions" style={{ marginTop: "0.75rem" }}>
        <button
          type="button"
          className="sp-button sp-button--primary"
          onClick={save}
          disabled={!valid}
        >
          Save screen size
        </button>
      </div>
    </section>
  );
}
