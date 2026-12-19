/**
 * Distance from the webcam and head stillness across the protocols.
 */

import { describe, expect, it } from "vitest";

import {
  distanceInstruction,
  distanceStatus,
  estimateDistanceCm,
  focalLengthPx,
} from "../lib/distance";
import { headStillnessFromSamples, headStillnessScore } from "../lib/metrics";

describe("the distance estimate", () => {
  it("grows as the face gets smaller in the picture", () => {
    const near = estimateDistanceCm({
      interPupilPx: 200,
      pupilDistanceCm: 6.3,
      frameWidthPx: 1280,
    });
    const far = estimateDistanceCm({
      interPupilPx: 100,
      pupilDistanceCm: 6.3,
      frameWidthPx: 1280,
    });

    expect(near).not.toBeNull();
    expect(far).not.toBeNull();
    expect(far!).toBeGreaterThan(near!);
    // Half the picture size means twice the distance.
    expect(far! / near!).toBeCloseTo(2, 9);
  });

  it("follows the pinhole model: focal length times real length over picture length", () => {
    const focal = focalLengthPx(1280);
    const distance = estimateDistanceCm({
      interPupilPx: 150,
      pupilDistanceCm: 6.3,
      frameWidthPx: 1280,
    });
    expect(distance).toBeCloseTo((focal * 6.3) / 150, 9);
  });

  it("returns null when there is no face or no size to measure", () => {
    expect(
      estimateDistanceCm({
        interPupilPx: 0,
        pupilDistanceCm: 6.3,
        frameWidthPx: 1280,
      })
    ).toBeNull();
    expect(
      estimateDistanceCm({
        interPupilPx: 150,
        pupilDistanceCm: 6.3,
        frameWidthPx: 0,
      })
    ).toBeNull();
  });

  it("classifies too close, in range, and too far, with plain instructions", () => {
    expect(distanceStatus(40)).toBe("tooClose");
    expect(distanceStatus(60)).toBe("ok");
    expect(distanceStatus(80)).toBe("tooFar");
    expect(distanceInstruction("tooClose")).toMatch(/Move back/);
    expect(distanceInstruction("tooFar")).toMatch(/Move closer/);
  });
});

describe("head stillness", () => {
  it("scores a head that never moves as fully still", () => {
    const samples = Array.from({ length: 30 }, () => ({
      headPitch: 5,
      headYaw: -3,
    }));
    expect(headStillnessScore(samples)).toBeCloseTo(100, 9);
  });

  it("scores a head that moves far from its neutral pose as not still", () => {
    const samples = [
      { headPitch: 0, headYaw: 0 },
      { headPitch: 0, headYaw: 0 },
      { headPitch: 0, headYaw: 0 },
      { headPitch: 40, headYaw: 40 },
    ];
    expect(headStillnessScore(samples)).toBeLessThan(100);
  });

  it("returns null for runs recorded before head pose was captured", () => {
    const oldSamples: { headPitch?: number; headYaw?: number }[] = [{}, {}];
    expect(headStillnessFromSamples(oldSamples)).toBeNull();
  });

  it("uses only the samples that carry a head pose when some do not", () => {
    const mixed = [
      { x: 1, y: 2 },
      { headPitch: 5, headYaw: 5 },
      { headPitch: 5, headYaw: 5 },
    ];
    expect(headStillnessFromSamples(mixed)).toBeCloseTo(100, 9);
  });
});
