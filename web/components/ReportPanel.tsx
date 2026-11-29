"use client";

import { useEffect, useState } from "react";

import { canModerate, type Role } from "../lib/accountRules";
import { fileReport, listReports, type ReportRow } from "../lib/client/api";

export interface ReportPanelProps {
  role: Role;
}

/**
 * Report anything, and (for admins and mods) read the reports that were filed.
 */
export function ReportPanel({ role }: ReportPanelProps) {
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const moderator = canModerate(role);

  useEffect(() => {
    if (!moderator) return;
    void listReports().then((result) => {
      if (result.ok) setReports(result.reports);
      else setError(result.error);
    });
  }, [moderator]);

  const send = async () => {
    const result = await fileReport(body);
    if (!result.ok) {
      setStatus(result.error);
      return;
    }
    setBody("");
    setStatus("Thanks. Your report has been sent to the admins and mods.");
  };

  return (
    <section className="sp-card">
      <h2 className="sp-subtitle">Report</h2>
      <p className="sp-text-dim">
        Report anything about the site, a user, or a message. Reports go to the
        admins and mods; they do not include your patients or runs.
      </p>
      <div className="sp-field">
        <label className="sp-label" htmlFor="report-body">
          What happened?
        </label>
        <textarea
          id="report-body"
          className="sp-select"
          rows={4}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </div>
      <div className="sp-actions" style={{ marginTop: "0.75rem" }}>
        <button
          type="button"
          className="sp-button sp-button--primary"
          onClick={() => void send()}
          disabled={body.trim() === ""}
        >
          Send report
        </button>
      </div>
      {status !== null && <p className="sp-text-dim">{status}</p>}

      {moderator && (
        <>
          <h3 className="sp-subtitle" style={{ marginTop: "1.5rem" }}>
            Reports
          </h3>
          {error !== null && (
            <p className="sp-notice sp-notice--error">{error}</p>
          )}
          {error === null && reports.length === 0 && (
            <p className="sp-empty">No reports.</p>
          )}
          <ul>
            {reports.map((report) => (
              <li className="sp-history-item" key={report.id}>
                <div>
                  <div className="sp-history-pattern">
                    From {report.reporter}
                  </div>
                  <div className="sp-history-meta">
                    {new Date(report.created_at).toLocaleString()}
                  </div>
                  <p>{report.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
