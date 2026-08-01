/**
 * Shared utility functions used across multiple backend modules.
 * Extracted to avoid copy-pasting these helpers in every controller.
 */

/** Safely stringify an unknown error into a message string. */
export function stringifyError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Convert a Date (or Date-like value) to an ISO string, or null on invalid/falsy input. */
export function formatDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Build a human-readable name from a user-like object, falling back to email or 'Unknown'. */
export function formatPersonName(
  user: { first_name?: string | null; last_name?: string | null; email?: string | null } | null | undefined,
): string {
  if (!user) return 'Unknown';
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
  return name || user.email || 'Unknown';
}
