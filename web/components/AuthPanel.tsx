"use client";

import { useState } from "react";

import type { AuthUser } from "../lib/accountRules";
import { currentUser, login, register } from "../lib/client/api";

export interface AuthPanelProps {
  onSignedIn(user: AuthUser): void;
}

/**
 * Sign in to SightPath. Anyone without an account can create one below the form.
 *
 * The admin signs in here with the admin username and the admin password; that password is
 * never shown or created in the app. A suspended account is refused, and the message says
 * until when.
 */
export function AuthPanel({ onSignedIn }: AuthPanelProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async (result: { ok: boolean; error?: string }) => {
    if (!result.ok) {
      setBusy(false);
      setError(result.error ?? "Something went wrong. Try again.");
      return;
    }
    const me = await currentUser();
    setBusy(false);
    if (!me.ok) {
      setError("Signed in, but the account could not be loaded. Try again.");
      return;
    }
    onSignedIn(me.user);
  };

  const signIn = async () => {
    setBusy(true);
    setError(null);
    await finish(await login(username, password));
  };

  const createAccount = async () => {
    setBusy(true);
    setError(null);
    await finish(await register(newUsername, newPassword));
  };

  return (
    <div>
      <section className="sp-card">
        <h2 className="sp-subtitle">Sign in</h2>
        <div className="sp-field-row">
          <div className="sp-field">
            <label className="sp-label" htmlFor="auth-username">
              Username
            </label>
            <input
              id="auth-username"
              className="sp-select"
              value={username}
              autoComplete="username"
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>
          <div className="sp-field">
            <label className="sp-label" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              className="sp-select"
              value={password}
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
        </div>
        <div className="sp-actions" style={{ marginTop: "0.75rem" }}>
          <button
            type="button"
            className="sp-button sp-button--primary"
            onClick={() => void signIn()}
            disabled={busy || username.trim() === "" || password === ""}
          >
            Sign in
          </button>
        </div>
      </section>

      <section className="sp-card" style={{ marginTop: "1rem" }}>
        <h2 className="sp-subtitle">Don&apos;t have an account? Create one</h2>
        <p className="sp-text-dim">
          Usernames are 3 to 32 letters, digits, dots, dashes or underscores.
          Passwords are at least 8 characters.
        </p>
        <div className="sp-field-row">
          <div className="sp-field">
            <label className="sp-label" htmlFor="new-username">
              New username
            </label>
            <input
              id="new-username"
              className="sp-select"
              value={newUsername}
              autoComplete="off"
              onChange={(event) => setNewUsername(event.target.value)}
            />
          </div>
          <div className="sp-field">
            <label className="sp-label" htmlFor="new-password">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              className="sp-select"
              value={newPassword}
              autoComplete="new-password"
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </div>
        </div>
        <div className="sp-actions" style={{ marginTop: "0.75rem" }}>
          <button
            type="button"
            className="sp-button"
            onClick={() => void createAccount()}
            disabled={busy || newUsername.trim() === "" || newPassword === ""}
          >
            Create account
          </button>
        </div>
      </section>

      {error !== null && (
        <p
          className="sp-notice sp-notice--error"
          style={{ marginTop: "0.75rem" }}
        >
          {error}
        </p>
      )}
    </div>
  );
}
