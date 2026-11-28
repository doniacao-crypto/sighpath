"use client";

import { useState } from "react";

import { sortBySurname, surnameFirst } from "../lib/patients";
import type { Patient } from "../lib/types";

export interface PatientPanelProps {
  patients: Patient[];
  /** The patient whose runs the history shows; null means every patient. */
  selectedPatientId: string | null;
  /** How many runs each patient has. */
  runCounts: Record<string, number>;
  onSelect(id: string | null): void;
  onAdd(input: {
    name: string;
    reference?: string;
    dateOfBirth?: string;
  }): void;
  onDelete(id: string): void;
  onClose(): void;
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
  onClose,
}: PatientPanelProps) {
  const [name, setName] = useState("");
  const [reference, setReference] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");

  const canAdd = name.trim().length > 0;

  const add = () => {
    if (!canAdd) return;
    onAdd({ name, reference, dateOfBirth });
    setName("");
    setReference("");
    setDateOfBirth("");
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
        <button type="button" className="sp-button" onClick={onClose}>
          Close
        </button>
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

      {patients.length === 0 ? (
        <p className="sp-empty">No patients yet.</p>
      ) : (
        <ul>
          {sortBySurname(patients).map((patient) => {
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
                    {[
                      patient.reference,
                      patient.dateOfBirth,
                      `${runCounts[patient.id] ?? 0} run${
                        (runCounts[patient.id] ?? 0) === 1 ? "" : "s"
                      }`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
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
          <label className="sp-label" htmlFor="patient-name">
            Name
          </label>
          <input
            id="patient-name"
            className="sp-select"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="The patient this run belongs to"
          />
        </div>
        <div className="sp-field">
          <label className="sp-label" htmlFor="patient-reference">
            Reference
          </label>
          <input
            id="patient-reference"
            className="sp-select"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Clinic record number, if there is one"
          />
        </div>
        <div className="sp-field">
          <label className="sp-label" htmlFor="patient-dob">
            Date of birth
          </label>
          <input
            id="patient-dob"
            className="sp-select"
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(event.target.value)}
            placeholder="YYYY-MM-DD, if recorded"
          />
        </div>
      </div>
      <div className="sp-actions" style={{ marginTop: "0.75rem" }}>
        <button
          type="button"
          className="sp-button sp-button--primary"
          onClick={add}
          disabled={!canAdd}
          title={canAdd ? undefined : "A patient needs a name"}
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
