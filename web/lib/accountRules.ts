/**
 * Account rules shared by the server routes and the screens.
 *
 * Nothing here touches storage or the network, so the same checks run on both sides.
 */

export const ROLES = ["user", "mod", "admin"] as const;
export type Role = (typeof ROLES)[number];

/** The signed-in account, as the server reports it. */
export interface AuthUser {
  id: string;
  username: string;
  role: Role;
  /** ISO time the suspension ends, or null when the account is not suspended. */
  suspendedUntil: string | null;
}

/** Admins manage accounts; mods read reports and send messages. */
export function canModerate(role: Role): boolean {
  return role === "mod" || role === "admin";
}

export function canAdminister(role: Role): boolean {
  return role === "admin";
}

export function parseRole(value: unknown): Role {
  if (value === "user" || value === "mod" || value === "admin") return value;
  throw new Error(`Unknown role: ${String(value)}`);
}

const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,32}$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 200;

export function usernameProblem(username: string): string | null {
  if (!USERNAME_PATTERN.test(username.trim())) {
    return "A username is 3 to 32 letters, digits, dots, dashes or underscores.";
  }
  return null;
}

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `The password needs at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) return "The password is too long.";
  return null;
}

/** The key usernames are unique by: case-insensitive, trimmed. */
export function normaliseUsername(username: string): string {
  return username.trim().toLocaleLowerCase();
}

export type DurationUnit = "hours" | "days";

const MAX_SUSPENSION_DAYS = 3650;
const HOUR_MS = 3_600_000;

/** When a suspension of `amount` hours or days, starting now, ends. Null when out of range. */
export function suspensionEnd(
  now: Date,
  amount: number,
  unit: DurationUnit
): Date | null {
  if (!Number.isInteger(amount) || amount < 1) return null;
  const hours = unit === "days" ? amount * 24 : amount;
  if (hours > MAX_SUSPENSION_DAYS * 24) return null;
  return new Date(now.getTime() + hours * HOUR_MS);
}

export function isSuspended(suspendedUntil: Date | null, now: Date): boolean {
  return suspendedUntil !== null && suspendedUntil.getTime() > now.getTime();
}

/** How long is left, in words: "2 d 4 h", "3 h 20 min", "45 min". */
export function remainingText(until: Date, now: Date): string {
  const minutes = Math.max(
    1,
    Math.ceil((until.getTime() - now.getTime()) / 60_000)
  );
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${mins} min`;
  return `${mins} min`;
}

export function suspensionMessage(until: Date, now: Date): string {
  return `This account is suspended until ${until.toLocaleString()} (${remainingText(until, now)} left).`;
}
