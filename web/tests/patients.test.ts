/**
 * The patient list and the runs filed under it.
 *
 * The list lives in the browser's storage on the operator's own machine, so the tests give
 * the helpers a storage of their own.
 */

import { beforeEach, describe, expect, it } from "vitest";

import {
  addPatient,
  createPatient,
  deletePatient,
  isValidPupilDistanceCm,
  loadPatients,
  matchesPatientSearch,
  patientById,
  patientLabel,
  pupilDistanceScale,
  savePatients,
  sessionsForPatient,
  sortBySurname,
  surnameFirst,
  updatePatient,
} from "../lib/patients";
import type { Patient, ProtocolSession, TestSession } from "../lib/types";

const OWNER = "account-1";
const PUPIL_CM = 6.3;

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  clear(): void {
    this.values.clear();
  }
}

function session(id: string, patientId?: string): TestSession {
  return {
    protocol: "pursuit",
    id,
    startedAt: "2026-01-01T00:00:00.000Z",
    pattern: "horizontal",
    durationSeconds: 10,
    screen: {
      widthPx: 1920,
      heightPx: 1080,
      widthCm: 53.1,
      heightCm: 29.9,
      viewingDistanceCm: 60,
    },
    frames: [],
    metrics: {
      trackingRatio: 100,
      directionMatch: 90,
      speedMatch: 80,
      smoothScore: 95,
      headStillness: 99,
      avgDistancePx: 100,
      pursuitGain: 0.8,
      accuracyDegrees: 2.5,
      phaseLagMs: 0,
      totalFrames: 300,
      validFrames: 300,
    },
    ...(patientId === undefined ? {} : { patientId }),
  };
}

beforeEach(() => {
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: new MemoryStorage(),
  };
});

describe("the patient list", () => {
  it("stores a patient with their pupil distance and reads it back", () => {
    const result = addPatient([], {
      name: "  Ada Lovelace ",
      ownerId: OWNER,
      pupilDistanceCm: PUPIL_CM,
    });

    expect(result).not.toBeNull();
    const patient = result!.patient;
    expect(patient.name).toBe("Ada Lovelace");
    expect(patient.pupilDistanceCm).toBe(PUPIL_CM);

    const stored = loadPatients();
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(patient.id);
  });

  it("changes a patient's name", () => {
    const patient = createPatient({
      name: "Grace Hopper",
      ownerId: OWNER,
      pupilDistanceCm: PUPIL_CM,
    });
    savePatients([patient]);

    const updated = updatePatient([patient], patient.id, {
      name: "Grace B. Hopper",
    });

    expect(updated).not.toBeNull();
    expect(updated![0].name).toBe("Grace B. Hopper");
    expect(loadPatients()[0].name).toBe("Grace B. Hopper");
  });

  it("removes a patient and leaves the others", () => {
    const first = createPatient({
      name: "One",
      ownerId: OWNER,
      pupilDistanceCm: PUPIL_CM,
    });
    const second = createPatient({
      name: "Two",
      ownerId: OWNER,
      pupilDistanceCm: PUPIL_CM,
    });
    savePatients([first, second]);

    const remaining = deletePatient([first, second], first.id);

    expect(remaining).not.toBeNull();
    expect(remaining!.map((patient) => patient.name)).toEqual(["Two"]);
    expect(loadPatients()).toHaveLength(1);
  });

  it("ignores rubbish in the storage", () => {
    (
      globalThis as unknown as { window: { localStorage: MemoryStorage } }
    ).window.localStorage.setItem(
      "sightpath.patients",
      JSON.stringify([{ id: 1 }, { id: "x", name: "Ok", createdAt: "now" }])
    );

    const stored = loadPatients();
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe("Ok");
  });

  it("finds a patient by their identifier", () => {
    const patient = createPatient({
      name: "Katherine",
      ownerId: OWNER,
      pupilDistanceCm: PUPIL_CM,
    });
    const patients: Patient[] = [patient];

    expect(patientById(patients, patient.id)?.name).toBe("Katherine");
    expect(patientById(patients, null)).toBeNull();
    expect(patientById(patients, "missing")).toBeNull();
  });

  it("shows the name last name first, and no name when none is selected", () => {
    const patient = createPatient({
      name: "Ada Lovelace",
      ownerId: OWNER,
      pupilDistanceCm: PUPIL_CM,
    });

    expect(patientLabel(patient)).toBe("Lovelace, Ada");
    expect(patientLabel(null)).toBe("No patient selected");
  });

  it("matches a search on either part of the name", () => {
    const patient = createPatient({
      name: "Ada Lovelace",
      ownerId: OWNER,
      pupilDistanceCm: PUPIL_CM,
    });

    expect(matchesPatientSearch(patient, "ada")).toBe(true);
    expect(matchesPatientSearch(patient, "LOVE")).toBe(true);
    expect(matchesPatientSearch(patient, "turing")).toBe(false);
    expect(matchesPatientSearch(patient, "   ")).toBe(true);
  });
});

describe("the pupil distance", () => {
  it("accepts 4 to 8 cm and refuses anything else", () => {
    expect(isValidPupilDistanceCm(4)).toBe(true);
    expect(isValidPupilDistanceCm(8)).toBe(true);
    expect(isValidPupilDistanceCm(3.9)).toBe(false);
    expect(isValidPupilDistanceCm(8.1)).toBe(false);
    expect(isValidPupilDistanceCm(Number.NaN)).toBe(false);
  });

  it("scales degree measurements by 63 mm over the patient's distance", () => {
    // A 6.3 cm patient is the reference: no change.
    expect(pupilDistanceScale(6.3)).toBeCloseTo(1, 12);
    // A wider 7.0 cm spacing needs a smaller factor, so the error is reported larger.
    expect(pupilDistanceScale(7)).toBeCloseTo(63 / 70, 12);
  });

  it("leaves measurements unchanged when no valid pupil distance is recorded", () => {
    expect(pupilDistanceScale(undefined)).toBe(1);
    expect(pupilDistanceScale(9)).toBe(1);
  });
});

describe("the runs of a patient", () => {
  it("shows only the runs of the selected patient", () => {
    const sessions: ProtocolSession[] = [
      session("a", "patient-1"),
      session("b", "patient-2"),
      session("c", "patient-1"),
      session("d"),
    ];

    const forFirst = sessionsForPatient(sessions, "patient-1");
    expect(forFirst.map((entry) => entry.id)).toEqual(["a", "c"]);

    const forSecond = sessionsForPatient(sessions, "patient-2");
    expect(forSecond.map((entry) => entry.id)).toEqual(["b"]);

    const forAll = sessionsForPatient(sessions, null);
    expect(forAll).toHaveLength(4);
  });
});

describe("the order of the patient list", () => {
  it("puts the last name first", () => {
    expect(surnameFirst("Ada Lovelace")).toBe("Lovelace, Ada");
    expect(surnameFirst("  ada   byron  lovelace ")).toBe(
      "lovelace, ada byron"
    );
  });

  it("leaves a single name alone", () => {
    expect(surnameFirst("Prince")).toBe("Prince");
    expect(surnameFirst("  ")).toBe("");
  });

  it("orders the list by last name", () => {
    const patients = [
      createPatient({
        name: "Ada Lovelace",
        ownerId: OWNER,
        pupilDistanceCm: PUPIL_CM,
      }),
      createPatient({
        name: "Grace Hopper",
        ownerId: OWNER,
        pupilDistanceCm: PUPIL_CM,
      }),
      createPatient({
        name: "Alan Turing",
        ownerId: OWNER,
        pupilDistanceCm: PUPIL_CM,
      }),
    ];

    // Ordered by surname: Hopper, Lovelace, Turing.
    expect(sortBySurname(patients).map((patient) => patient.name)).toEqual([
      "Grace Hopper",
      "Ada Lovelace",
      "Alan Turing",
    ]);
  });
});
