"use client";

import { sessionSummary } from "../lib/sessions";
import { SessionComparison } from "./SessionComparison";
import type { ProtocolSession } from "../lib/types";

export interface HistoryPanelProps {
  sessions: ProtocolSession[];
  /** Whose runs are shown; "All patients" when no patient is selected. */
  patientLabel: string;
  /** False when no patient is selected: the history needs one. */
  hasPatient: boolean;
  /** Open the patient list, to choose whose runs to show. */
  onShowPatients(): void;
  onDelete(id: string): void;
}

export function HistoryPanel({
  sessions,
  patientLabel,
  hasPatient,
  onShowPatients,
  onDelete,
}: HistoryPanelProps) {
  // The two newest runs of the same protocol can be compared, the way the desktop app
  // compares two sessions.
  const comparable = (() => {
    if (sessions.length < 2) return null;
    const [current, baseline] = sessions;
    if (current.protocol !== baseline.protocol) return null;
    return { baseline, current };
  })();

  return (
    <section className="sp-card">
      <div className="sp-status">
        <div>
          <h2 className="sp-subtitle">Session history</h2>
          <p className="sp-text-dim">
            {patientLabel} · the last{" "}
            {sessions.length === 0 ? "0" : sessions.length} run
            {sessions.length === 1 ? "" : "s"} stored in this browser. Nothing
            is sent anywhere.
          </p>
        </div>
        <button
          type="button"
          className="sp-button"
          onClick={onShowPatients}
          title="Choose whose runs the history shows"
        >
          Choose patient
        </button>
      </div>

      {!hasPatient ? (
        <div className="sp-notice sp-notice--info">
          <span className="sp-notice-title">Choose a patient</span>
          <p>
            The history shows one patient's runs. Choose the patient this
            session belongs to and their runs appear here.
          </p>
        </div>
      ) : sessions.length === 0 ? (
        <p className="sp-empty">
          No sessions yet for this patient. Run a test to create the first one.
        </p>
      ) : (
        <ul>
          {sessions.map((session) => {
            const summary = sessionSummary(session);
            return (
              <li className="sp-history-item" key={session.id}>
                <div>
                  <div className="sp-history-pattern">{summary.title}</div>
                  <div className="sp-history-meta">
                    {new Date(summary.startedAt).toLocaleString()} ·{" "}
                    {session.durationSeconds} s
                  </div>
                </div>
                <div className="sp-history-metrics">{summary.headline}</div>
                <button
                  type="button"
                  className="sp-button sp-button--danger"
                  onClick={() => onDelete(session.id)}
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {comparable && (
        <>
          <h3 className="sp-subtitle" style={{ marginTop: "1.5rem" }}>
            Compared with the previous run
          </h3>
          <SessionComparison
            baseline={comparable.baseline}
            current={comparable.current}
          />
        </>
      )}
    </section>
  );
}
