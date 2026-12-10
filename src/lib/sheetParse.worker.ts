/**
 * Feature 067a review — reads a spreadsheet for the Copilot off the main thread, so a large or
 * hostile workbook can't freeze the page and the 15-second limit can really stop it
 * (worker.terminate()). Same parser and caps as everywhere else (spreadsheetImport.ts).
 */
import { MAX_COPILOT_COLUMNS, parseSpreadsheetFile, SpreadsheetImportError } from './spreadsheetImport';

type WorkerScope = { onmessage: ((e: MessageEvent<File>) => void) | null; postMessage: (message: unknown) => void };
const scope = self as unknown as WorkerScope;

scope.onmessage = async (e) => {
  try {
    const workbook = await parseSpreadsheetFile(e.data, { maxColumns: MAX_COPILOT_COLUMNS });
    scope.postMessage({ ok: true, workbook });
  } catch (err) {
    scope.postMessage({
      ok: false,
      code: err instanceof SpreadsheetImportError ? err.code : 'unreadable',
      message: err instanceof SpreadsheetImportError ? err.message : 'We couldn’t read that file. Check it opens on your computer.',
    });
  }
};
