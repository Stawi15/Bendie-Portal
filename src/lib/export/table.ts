/**
 * Feature 048c — read-only exports (doc 19: attendees, speakers, sessions, travel as CSV/XLSX).
 * A table is built in the browser from data the person can already read (RLS applies to every
 * read), then downloaded. Nothing is sent anywhere.
 */
import Papa from 'papaparse';
import { downloadBlob } from '@/lib/csvImport';

export type ExportTable = { headers: string[]; rows: string[][] };
export type ExportFormat = 'csv' | 'xlsx';

/**
 * Spreadsheet formula injection: a cell that starts with = + - @ (or a tab / carriage return)
 * can run as a formula when the file is opened. Such values get a leading apostrophe, which
 * spreadsheets show as plain text. Negative numbers like "-5" stay as they are.
 */
export function safeCell(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  if (/^-?\d+(\.\d+)?$/.test(s)) return s;
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function sanitizeTable(t: ExportTable): ExportTable {
  return { headers: t.headers.map(safeCell), rows: t.rows.map((r) => r.map(safeCell)) };
}

/** "Studio Test Summit 2027", "Speakers" → "studio-test-summit-2027-speakers-2026-12-03". */
export function exportFileName(eventName: string | null | undefined, list: string, now = new Date()): string {
  const slug = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_]+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 60);
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return [slug(eventName ?? '') || 'event', slug(list), day].join('-');
}

/**
 * CSV text with a UTF-8 byte-order mark (048c review): without it, Excel on Windows opens the
 * file as the local code page and shows accented names as garbled characters.
 */
export function toCsv(t: ExportTable): string {
  return '\uFEFF' + Papa.unparse({ fields: t.headers, data: t.rows });
}

export async function downloadTable(baseName: string, sheetName: string, table: ExportTable, format: ExportFormat): Promise<void> {
  const t = sanitizeTable(table);
  if (format === 'csv') {
    downloadBlob(`${baseName}.csv`, new Blob([toCsv(t)], { type: 'text/csv;charset=utf-8;' }));
    return;
  }
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName.slice(0, 31) || 'Export');
  ws.addRow(t.headers);
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  for (const r of t.rows) ws.addRow(r);
  ws.columns.forEach((col, i) => {
    const longest = Math.max(t.headers[i]?.length ?? 0, ...t.rows.map((r) => (r[i] ?? '').length));
    col.width = Math.min(60, Math.max(10, longest + 2));
  });
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(`${baseName}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}
