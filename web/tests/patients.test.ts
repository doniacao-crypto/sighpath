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
  loadPatients,
  patientById,
  patientLabel,
  savePatients,
  sessionsForPatient,
  sortBySurname,
  surnameFirst,
  updatePatient,
} from "../lib/patients";
import type { Patient, ProtocolSession, TestSession } from "../lib/types";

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
  it("stores a patient and reads it back", () => {
    const result = addPatient([], {
      name: "  Ada Lovelace ",
      reference: " R-17 ",
    });

    expect(result).not.toBeNull();
    const patient = result!.patient;
    expect(patient.name).toBe("Ada Lovelace");
    expect(patient.reference).toBe("R-17");

    const stored = loadPatients();
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(patient.id);
  });

  it("changes a patient's details", () => {
    const patient = createPatient({ name: "Grace Hopper", reference: "R-2" });
    savePatients([patient]);

    const updated = updatePatient([patient], patient.id, {
      name: "Grace B. Hopper",
      dateOfBirth: "1906-12-09",
    });

    expect(updated).not.toBeNull();
    expect(updated![0].name).toBe("Grace B. Hopper");
    expect(updated![0].reference).toBe("R-2");
    expect(updated![0].dateOfBirth).toBe("1906-12-09");
    expect(loadPatients()[0].dateOfBirth).toBe("1906-12-09");
  });

  it("removes a patient and leaves the others", () => {
    const first = createPatient({ name: "One" });
    const second = createPatient({ name: "Two" });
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
      JSON.stringify([
        { id: 1 },
        {
          id: "x",
          name: "Ok",
          reference: "",
          dateOfBirth: "",
          createdAt: "now",
        },
      ])
    );

    const stored = loadPatients();
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe("Ok");
  });

  it("finds a patient by their identifier", () => {
    const patient = createPatient({ name: "Katherine" });
    const patients: Patient[] = [patient];

    expect(patientById(patients, patient.id)?.name).toBe("Katherine");
    expect(patientById(patients, null)).toBeNull();
    expect(patientById(patients, "missing")).toBeNull();
  });

  it("shows the name with the reference and the date of birth", () => {
    const patient = createPatient({
      name: "Katherine",
      reference: "R-9",
      dateOfBirth: "1918-08-26",
    });

    expect(patientLabel(patient)).toBe("Katherine (R-9 · 1918-08-26)");
    expect(patientLabel(null)).toBe("No patient selected");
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
      createPatient({ name: "Ada Lovelace" }),
      createPatient({ name: "Grace Hopper" }),
      createPatient({ name: "Alan Turing" }),
    ];

    // Ordered by surname: Hopper, Lovelace, Turing.
    expect(sortBySurname(patients).map((patient) => patient.name)).toEqual([
      "Grace Hopper",
      "Ada Lovelace",
      "Alan Turing",
    ]);
  });

  it("shows the name the way the list does", () => {
    const patient = createPatient({ name: "Ada Lovelace", reference: "R-17" });

    expect(patientLabel(patient)).toBe("Lovelace, Ada (R-17)");
  });
});
