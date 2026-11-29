/**
 * Calls to the server routes, from the browser.
 *
 * Every call sends the session cookie. Errors come back as the server's own message so the
 * screens can show it as written.
 */

import type { AuthUser, Role } from "../accountRules";

export interface ApiFailure {
  ok: false;
  status: number;
  error: string;
  suspendedUntil?: string;
}

export type ApiResult<T> = ({ ok: true } & T) | ApiFailure;

async function call<T extends object>(
  path: string,
  init?: { method?: string; body?: unknown }
): Promise<ApiResult<T>> {
  const response = await fetch(path, {
    method: init?.method ?? (init?.body === undefined ? "GET" : "POST"),
    headers:
      init?.body === undefined
        ? undefined
        : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: "same-origin",
  });
  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error:
        typeof data.error === "string"
          ? data.error
          : "The server did not respond as expected.",
      suspendedUntil:
        typeof data.suspendedUntil === "string"
          ? data.suspendedUntil
          : undefined,
    };
  }
  return { ok: true, ...(data as T) };
}

export function currentUser(): Promise<ApiResult<{ user: AuthUser }>> {
  return call<{ user: AuthUser }>("/api/auth/me");
}

export function login(
  username: string,
  password: string
): Promise<ApiResult<object>> {
  return call("/api/auth/login", { body: { username, password } });
}

export function register(
  username: string,
  password: string
): Promise<ApiResult<object>> {
  return call("/api/auth/register", { body: { username, password } });
}

export function logout(): Promise<ApiResult<object>> {
  return call("/api/auth/logout", { body: {} });
}

export function fileReport(body: string): Promise<ApiResult<object>> {
  return call("/api/reports", { body: { body } });
}

export interface ReportRow {
  id: string;
  body: string;
  status: string;
  created_at: string;
  reporter: string;
}

export function listReports(): Promise<ApiResult<{ reports: ReportRow[] }>> {
  return call<{ reports: ReportRow[] }>("/api/reports");
}

export interface InboxRow {
  id: string;
  body: string;
  read_at: string | null;
  created_at: string;
  sender: string;
}

export function inbox(): Promise<ApiResult<{ messages: InboxRow[] }>> {
  return call<{ messages: InboxRow[] }>("/api/messages");
}

export function sendMessage(
  recipientId: string,
  body: string
): Promise<ApiResult<object>> {
  return call("/api/messages", { body: { recipientId, body } });
}

export interface AdminUserRow {
  id: string;
  username: string;
  role: Role;
  suspended_until: string | null;
  created_at: string;
}

export function listUsers(): Promise<ApiResult<{ users: AdminUserRow[] }>> {
  return call<{ users: AdminUserRow[] }>("/api/admin/users");
}

export function changeUser(
  id: string,
  change:
    | { action: "setRole"; role: Role }
    | { action: "suspend"; amount: number; unit: "hours" | "days" }
    | { action: "unsuspend" }
    | { action: "delete" }
): Promise<ApiResult<object>> {
  return call(`/api/admin/users/${encodeURIComponent(id)}`, { body: change });
}
