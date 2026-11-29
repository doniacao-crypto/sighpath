"use client";

import { useEffect, useState } from "react";

import { canAdminister, canModerate, type Role } from "../lib/accountRules";
import {
  changeUser,
  listUsers,
  sendMessage,
  type AdminUserRow,
} from "../lib/client/api";

export interface AdminPanelProps {
  role: Role;
  selfId: string;
}

/**
 * Admin: manage accounts. Mod and admin: send a message to any user.
 */
export function AdminPanel({ role, selfId }: AdminPanelProps) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [recipientId, setRecipientId] = useState("");
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState<"hours" | "days">("days");

  const admin = canAdminister(role);
  const moderator = canModerate(role);

  const reload = async () => {
    const result = await listUsers();
    if (result.ok) setUsers(result.users);
    else setError(result.error);
  };

  useEffect(() => {
    if (admin) void reload();
    else if (moderator) {
      void listUsers().then((result) => {
        if (result.ok) setUsers(result.users);
      });
    }
  }, [admin, moderator]);

  const act = async (id: string, change: Parameters<typeof changeUser>[1]) => {
    const result = await changeUser(id, change);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setNotice("Saved.");
    await reload();
  };

  const suspend = (id: string) => {
    const parsed = Number(amount);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setError("Enter a whole number of hours or days.");
      return;
    }
    void act(id, { action: "suspend", amount: parsed, unit });
  };

  const send = async () => {
    const result = await sendMessage(recipientId, message);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMessage("");
    setError(null);
    setNotice("Message sent.");
  };

  return (
    <section className="sp-card">
      <h2 className="sp-subtitle">Admin</h2>
      {error !== null && <p className="sp-notice sp-notice--error">{error}</p>}
      {notice !== null && <p className="sp-text-dim">{notice}</p>}

      <h3 className="sp-subtitle" style={{ marginTop: "1rem" }}>
        Send a message
      </h3>
      <div className="sp-field">
        <label className="sp-label" htmlFor="message-recipient">
          To
        </label>
        <select
          id="message-recipient"
          className="sp-select"
          value={recipientId}
          onChange={(event) => setRecipientId(event.target.value)}
        >
          <option value="">Choose a user</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.username}
            </option>
          ))}
        </select>
      </div>
      <div className="sp-field" style={{ marginTop: "0.5rem" }}>
        <label className="sp-label" htmlFor="message-body">
          Message
        </label>
        <textarea
          id="message-body"
          className="sp-select"
          rows={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>
      <div className="sp-actions" style={{ marginTop: "0.5rem" }}>
        <button
          type="button"
          className="sp-button sp-button--primary"
          onClick={() => void send()}
          disabled={recipientId === "" || message.trim() === ""}
        >
          Send
        </button>
      </div>

      {admin && (
        <>
          <h3 className="sp-subtitle" style={{ marginTop: "1.5rem" }}>
            Accounts
          </h3>
          <div className="sp-field-row">
            <div className="sp-field">
              <label className="sp-label" htmlFor="suspend-amount">
                Suspend for
              </label>
              <input
                id="suspend-amount"
                className="sp-select"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            <div className="sp-field">
              <label className="sp-label" htmlFor="suspend-unit">
                Unit
              </label>
              <select
                id="suspend-unit"
                className="sp-select"
                value={unit}
                onChange={(event) =>
                  setUnit(event.target.value as "hours" | "days")
                }
              >
                <option value="hours">hours</option>
                <option value="days">days</option>
              </select>
            </div>
          </div>
          <ul>
            {users.map((user) => {
              const self = user.id === selfId;
              const suspendedUntil = user.suspended_until
                ? new Date(user.suspended_until)
                : null;
              const suspended =
                suspendedUntil !== null && suspendedUntil > new Date();
              return (
                <li className="sp-history-item" key={user.id}>
                  <div>
                    <div className="sp-history-pattern">
                      {user.username} · {user.role}
                      {suspended && suspendedUntil !== null
                        ? ` · suspended until ${suspendedUntil.toLocaleString()}`
                        : ""}
                    </div>
                  </div>
                  <div className="sp-actions">
                    {user.role !== "mod" && user.role !== "admin" && (
                      <button
                        type="button"
                        className="sp-button"
                        disabled={self}
                        onClick={() =>
                          void act(user.id, { action: "setRole", role: "mod" })
                        }
                      >
                        Make mod
                      </button>
                    )}
                    {user.role === "mod" && (
                      <button
                        type="button"
                        className="sp-button"
                        disabled={self}
                        onClick={() =>
                          void act(user.id, { action: "setRole", role: "user" })
                        }
                      >
                        Remove mod
                      </button>
                    )}
                    {suspended ? (
                      <button
                        type="button"
                        className="sp-button"
                        disabled={self}
                        onClick={() =>
                          void act(user.id, { action: "unsuspend" })
                        }
                      >
                        Lift suspension
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="sp-button"
                        disabled={self}
                        onClick={() => suspend(user.id)}
                      >
                        Suspend
                      </button>
                    )}
                    <button
                      type="button"
                      className="sp-button sp-button--danger"
                      disabled={self}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete ${user.username}? This cannot be undone.`
                          )
                        ) {
                          void act(user.id, { action: "delete" });
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
