/**
 * The patient list, kept in this browser.
 *
 * The browser version has no server and no database: the patient list and the runs filed
 * under each patient live in the operator's own browser storage. That keeps the promise the
 * app makes on its home screen - nothing is sent anywhere - while still letting a clinic
 * file a session under the patient it belongs to.
 *
 * Hosted patient data is a different matter: it needs the access control, audit trail,
 * residency and deletion design in docs/adr/0005-phi-regulatory-posture.md before any of it
 * leaves the machine. Until then this list is a local label, not a clinical record.
 */

import type { Patient, ProtocolSession } from "./types";

/** The range a pupil distance can be entered in, in centimetres: the desktop's range. */
export const PUPIL_DISTANCE_MIN_CM = 4;
export const PUPIL_DISTANCE_MAX_CM = 8;

/** The reference the desktop corrects degree measurements against: 63 mm. */
export const REFERENCE_PUPIL_DISTANCE_MM = 63;

/** Whether a pupil distance (cm) is in the accepted range. */
export function isValidPupilDistanceCm(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= PUPIL_DISTANCE_MIN_CM &&
    value <= PUPIL_DISTANCE_MAX_CM
  );
}

/**
 * The factor that scales degree measurements for one patient's interpupillary distance,
 * as the desktop does: a wider eye spacing moves the iris further per degree of gaze.
 * Returns 1 when no valid pupil distance is recorded.
 */
export function pupilDistanceScale(
  pupilDistanceCm: number | undefined
): number {
  if (pupilDistanceCm === undefined || !isValidPupilDistanceCm(pupilDistanceCm))
    return 1;
  return REFERENCE_PUPIL_DISTANCE_MM / (pupilDistanceCm * 10);
}

/** Where the patient list is kept. */
export const PATIENT_STORAGE_KEY = "sightpath.patients";

/** The patients, oldest first. */
export function loadPatients(): Patient[] {
  try {
    const raw = window.localStorage.getItem(PATIENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isPatient);
  } catch {
    return [];
  }
}

/** Keep the patient list. Returns false when the browser refused to store it. */
export function savePatients(patients: Patient[]): boolean {
  try {
    window.localStorage.setItem(PATIENT_STORAGE_KEY, JSON.stringify(patients));
    return true;
  } catch {
    return false;
  }
}

/** A patient record as it comes back from storage. */
export function isPatient(value: unknown): value is Patient {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<Patient>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.createdAt === "string" &&
    (candidate.ownerId === undefined || typeof candidate.ownerId === "string")
  );
}

/**
 * The patients one account added.
 *
 * Patients saved before accounts existed have no owner; they are kept in storage but shown
 * to no account.
 */
export function patientsOwnedBy(
  patients: Patient[],
  accountId: string
): Patient[] {
  return patients.filter((patient) => patient.ownerId === accountId);
}

/** Build a patient record. The identifier is derived from the name and the moment. */
export function createPatient(input: {
  name: string;
  ownerId: string;
  pupilDistanceCm: number;
  now?: Date;
}): Patient {
  const created = input.now ?? new Date();
  return {
    id: `${created.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: input.name.trim(),
    ownerId: input.ownerId,
    pupilDistanceCm: input.pupilDistanceCm,
    createdAt: created.toISOString(),
  };
}

/** Add a patient to the list and keep it. Returns the new list, or null when it failed. */
export function addPatient(
  patients: Patient[],
  input: { name: string; ownerId: string; pupilDistanceCm: number }
): { patients: Patient[]; patient: Patient } | null {
  const patient = createPatient(input);
  const next = [...patients, patient];
  if (!savePatients(next)) return null;
  return { patients: next, patient };
}

/** Change a patient's name. */
export function updatePatient(
  patients: Patient[],
  id: string,
  changes: { name?: string }
): Patient[] | null {
  const next = patients.map((patient) =>
    patient.id === id && changes.name !== undefined
      ? { ...patient, name: changes.name.trim() }
      : patient
  );
  if (!savePatients(next)) return null;
  return next;
}

/** Remove a patient. The runs filed under them are kept; they simply lose their patient. */
export function deletePatient(
  patients: Patient[],
  id: string
): Patient[] | null {
  const next = patients.filter((patient) => patient.id !== id);
  if (!savePatients(next)) return null;
  return next;
}

/** The patient with that identifier, if there is one. */
export function patientById(
  patients: Patient[],
  id: string | null | undefined
): Patient | null {
  if (!id) return null;
  return patients.find((patient) => patient.id === id) ?? null;
}

/**
 * The runs of one patient.
 *
 * A null patient id means every patient: the runs that could not be filed under anyone, and
 * the runs from before the patient list existed.
 */
export function sessionsForPatient(
  sessions: ProtocolSession[],
  patientId: string | null
): ProtocolSession[] {
  if (patientId === null) return sessions;
  return sessions.filter((session) => session.patientId === patientId);
}

/**
 * The name the way a patient list is written: the last name first.
 *
 * "Ada Lovelace" becomes "Lovelace, Ada", and a single name is left alone. The list is
 * sorted by the same name, so the order matches what is read.
 */
export function surnameFirst(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name.trim();
  const last = parts[parts.length - 1];
  const first = parts.slice(0, -1).join(" ");
  return `${last}, ${first}`;
}

/** The key the patient list is ordered by: the last name, then the first name. */
export function surnameSortKey(patient: Patient): string {
  return surnameFirst(patient.name).toLocaleLowerCase();
}

/** The patients, ordered by last name. */
export function sortBySurname(patients: Patient[]): Patient[] {
  return [...patients].sort((left, right) =>
    surnameSortKey(left).localeCompare(surnameSortKey(right))
  );
}

/** The name to show for a patient, last name first. */
export function patientLabel(patient: Patient | null): string {
  if (!patient) return "No patient selected";
  return surnameFirst(patient.name);
}

/**
 * Whether a patient matches a search typed in the patient list, by either part of the name.
 * An empty search matches everyone.
 */
export function matchesPatientSearch(patient: Patient, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  return patient.name.toLocaleLowerCase().includes(needle);
}
