"use client";

import { useState } from "react";

import {
  matchesPatientSearch,
  sortBySurname,
  surnameFirst,
} from "../lib/patients";
import type { Patient } from "../lib/types";

export interface PatientPanelProps {
  patients: Patient[];
  /** The patient whose runs the history shows; null means every patient. */
  selectedPatientId: string | null;
  /** How many runs each patient has. */
  runCounts: Record<string, number>;
  onSelect(id: string | null): void;
  onAdd(input: { name: string }): void;
  onDelete(id: string): void;
}

/**
 * The patient list.
 *
 * It lives in this browser, on the operator's own machine: nothing about a patient is sent
 * anywhere. Selecting a patient is what tells the history whose runs to show.
 */
export function PatientPanel({
  patients,
  selectedPatientId,
  runCounts,
  onSelect,
  onAdd,
  onDelete,
}: PatientPanelProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [query, setQuery] = useState("");

  const canAdd = firstName.trim().length > 0 && lastName.trim().length > 0;

  const shownPatients = sortBySurname(patients).filter((patient) =>
    matchesPatientSearch(patient, query)
  );

  const add = () => {
    if (!canAdd) return;
    onAdd({ name: `${firstName.trim()} ${lastName.trim()}` });
    setFirstName("");
    setLastName("");
  };

  return (
    <section className="sp-card">
      <div className="sp-status">
        <div>
          <h2 className="sp-subtitle">Patients</h2>
          <p className="sp-text-dim">
            {patients.length === 0
              ? "No patients yet. Add the first one below."
              : `${patients.length} patient${patients.length === 1 ? "" : "s"} in this browser.`}{" "}
            The list stays on this computer: nothing about a patient is sent
            anywhere.
          </p>
        </div>
      </div>

      <div className="sp-actions" style={{ marginBottom: "1rem" }}>
        <button
          type="button"
          className={`sp-button${selectedPatientId === null ? " sp-button--primary" : ""}`}
          onClick={() => onSelect(null)}
          title="Show the runs of every patient"
        >
          All patients
        </button>
      </div>

      <div className="sp-field" style={{ marginBottom: "0.75rem" }}>
        <label className="sp-label" htmlFor="patient-search">
          Search patients
        </label>
        <input
          id="patient-search"
          className="sp-select"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Last name or first name"
        />
      </div>

      {patients.length === 0 ? (
        <p className="sp-empty">No patients yet.</p>
      ) : shownPatients.length === 0 ? (
        <p className="sp-empty">
          No patient matches &quot;{query.trim()}&quot;.
        </p>
      ) : (
        <ul>
          {shownPatients.map((patient) => {
            const selected = patient.id === selectedPatientId;
            return (
              <li className="sp-history-item" key={patient.id}>
                <button
                  type="button"
                  className="sp-button sp-button--small"
                  onClick={() => onSelect(selected ? null : patient.id)}
                  title={
                    selected
                      ? "Stop filtering the history by this patient"
                      : "Show only the runs of this patient"
                  }
                >
                  {selected ? "● Selected" : "Select"}
                </button>
                <div>
                  <div className="sp-history-pattern">
                    {surnameFirst(patient.name)}
                  </div>
                  <div className="sp-history-meta">
                    {`${runCounts[patient.id] ?? 0} run${
                      (runCounts[patient.id] ?? 0) === 1 ? "" : "s"
                    }`}
                  </div>
                </div>
                <button
                  type="button"
                  className="sp-button sp-button--danger"
                  onClick={() => onDelete(patient.id)}
                  title="Remove the patient from this browser"
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <h3 className="sp-subtitle" style={{ marginTop: "1.5rem" }}>
        Add a patient
      </h3>
      <div className="sp-field-row">
        <div className="sp-field">
          <label className="sp-label" htmlFor="patient-first-name">
            First name
          </label>
          <input
            id="patient-first-name"
            className="sp-select"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            placeholder="Given name"
          />
        </div>
        <div className="sp-field">
          <label className="sp-label" htmlFor="patient-last-name">
            Last name
          </label>
          <input
            id="patient-last-name"
            className="sp-select"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            placeholder="Family name"
          />
        </div>
      </div>
      <div className="sp-actions" style={{ marginTop: "0.75rem" }}>
        <button
          type="button"
          className="sp-button sp-button--primary"
          onClick={add}
          disabled={!canAdd}
          title={canAdd ? undefined : "A patient needs a first and last name"}
        >
          Add patient
        </button>
      </div>

      <div className="sp-notice sp-notice--warn" style={{ marginTop: "1rem" }}>
        <span className="sp-notice-title">
          A local label, not a clinical record
        </span>
        <p>
          This list is stored in this browser, unencrypted, on this computer
          only. It is not backed up, it does not sync between machines, and it
          is not the place for a clinical record: hosted patient data needs the
          access control, audit trail, residency and deletion design in{" "}
          <code>docs/adr/0005-phi-regulatory-posture.md</code> first.
        </p>
      </div>
    </section>
  );
}
