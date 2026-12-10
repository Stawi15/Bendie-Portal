/**
 * Spreadsheet formula injection (048c; shared by every CSV writer since 067a, FR-022, research R8).
 *
 * A CSV cell that starts with = + - @ (or a tab / carriage return) can run as a formula when the
 * file is opened in a spreadsheet app. Such values get a leading apostrophe, which spreadsheets
 * show as plain text. Plain numbers like "-5" or "12.5" stay as they are. Our own CSV import
 * removes that apostrophe again (`unescapeCsvCell`), so a downloaded file can be re-imported.
 */
const RISKY_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

export function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (PLAIN_NUMBER.test(s)) return s;
  return RISKY_START.test(s) ? `'${s}` : s;
}

/** Undoes `escapeCsvCell` on import: "'=x" → "=x", "'+254…" → "+254…". Other apostrophes stay. */
export function unescapeCsvCell(value: string): string {
  return /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value;
}
