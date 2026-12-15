'use client';

import { useContext, useEffect, useState, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  type ColumnSpec,
  type RowResult,
  parseCsvText,
  downloadCsv,
  downloadCsvTemplate,
  runWithConcurrency,
} from '@/lib/csvImport';
import {
  type ColumnMapping,
  type ParsedSheet,
  SpreadsheetImportError,
  applyColumnMappings,
  buildCorrectedRows,
  findDuplicateSources,
  needsColumnReview,
  parseSpreadsheetFile,
  suggestColumnMappings,
  unmatchedRequired,
} from '@/lib/spreadsheetImport';
import { knownErrorMessage } from '@/lib/userFacingError';
import { DismissibleTip } from '@/components/portal/DismissibleTip';
import { useConfirm } from '@/contexts/ConfirmContext';
import { OrganizationContext } from '@/contexts/OrganizationContext';
import { useShell } from '@/components/shell/ShellContext';
import { documentReadError, readDocument, useDocumentImportAvailable, type DocumentReadResult } from '@/lib/ai/useDocumentImport';
import { readBrief } from '@/lib/ai/briefStore';

// `notice` (Feature 017): an optional note on a row that WAS imported, e.g. a value the importer had to limit.
type ImportOutcome = { rowIndex: number; success: boolean; error?: string; notice?: string };

/**
 * Feature 020 — opt-in "Replace existing items". Safe replace: the new rows are imported first and the
 * items that existed when the import started (`existingIds`, snapshotted then) are deleted only if every
 * row imported; otherwise everything is kept and the result says so.
 */
export type CsvReplaceOption = {
  existingIds: number[];
  /** Plural noun for the items, e.g. "checklist items". */
  itemLabel: string;
  deleteExisting: (ids: number[]) => Promise<{ deleted?: number; error?: string }>;
};

type ImportMode = 'add' | 'replace';
type ReplaceOutcome = { status: 'replaced'; deleted: number } | { status: 'kept'; reason: 'incomplete' | 'failed'; error?: string } | null;

type CsvImportModalProps<T> = {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
  title: string;
  templateFilename: string;
  columns: ColumnSpec[];
  sampleRows: Record<string, string>[];
  parseRow: (raw: Record<string, string>, rowIndex: number) => RowResult<T>;
  importRow: (data: T) => Promise<{ error?: string; notice?: string }>;
  /** Optional one-time setup run once with all valid rows before the per-row import loop starts (e.g. batching account creation into a single request). */
  beforeImport?: (validData: T[]) => Promise<void>;
  /** Feature 020 — when given and there are existing items, the preview offers Add (default) / Replace. */
  replaceOption?: CsvReplaceOption;
  /** Feature 021 — cross-row checks after the per-row parse (may add errors, e.g. duplicates across rows). */
  refineResults?: (results: RowResult<T>[]) => RowResult<T>[];
  /** Feature 021 — file-level, non-blocking warnings shown in the preview (e.g. a room over capacity). */
  previewWarnings?: (validData: T[]) => string[];
  /** Feature 021 — grouped import used instead of the per-row loop; returns one outcome per row it handled. */
  importAll?: (validData: T[]) => Promise<{ rowIndex: number; error?: string; notice?: string }[]>;
  /** Feature 057 — offer "Draft with Copilot" (Studio 2.0, Copilot on): the agenda (057a) or the Planner run of show (057b). */
  copilotDraft?: { kind: 'agenda' | 'production'; eventId: string };
  /** Feature 067c — rows handed over by the Copilot's "Where this goes" (Review): the window opens on the preview with them. */
  copilotRows?: { headers: string[]; rows: Record<string, string>[]; note: string } | null;
};

/** Feature 023 adds `sheet` (choose a worksheet) and `map` (match your columns) between pick and preview. */
type Step = 'pick' | 'sheet' | 'map' | 'preview' | 'result';

/** Feature 023 — status chip text and token classes for each column-match state. */
const MATCH_STATUS: Record<ColumnMapping['confidence'], { label: string; className: string }> = {
  exact: { label: 'Matched', className: 'bg-primary/10 text-primary' },
  suggested: { label: 'Suggested', className: 'bg-tertiary-fixed/40 text-on-tertiary-fixed-variant' },
  manual: { label: 'Chosen by you', className: 'bg-surface-container-low text-on-surface' },
  unmapped: { label: 'Not matched', className: 'bg-surface-container-low text-on-surface-variant' },
};

/** `people.csv` → `people`; used to name the corrected-CSV and error-report downloads. */
const fileStem = (filename: string) => filename.replace(/\.csv$/i, '');

/** First non-empty cell of a row, shortened — identifies the row even when blank lines shift numbering. */
function firstValue(raw: Record<string, string> | undefined): string {
  const value = Object.values(raw ?? {}).find((v) => typeof v === 'string' && v.trim());
  if (!value) return '';
  const trimmed = value.trim();
  return trimmed.length > 40 ? `${trimmed.slice(0, 40)}…` : trimmed;
}

/**
 * Feature 016 (reliability pass): keep an import error readable. Known technical
 * failures get plain language; other messages (e.g. an API's own "Participant not
 * found") pass through unless they look like raw database text.
 */
function readableImportError(message: string | undefined): string {
  if (!message) return 'This row couldn’t be imported. Check its values and try again.';
  const known = knownErrorMessage(message);
  if (known) return known;
  if (/constraint|relation |column |violates|syntax error|PGRST|JSON/i.test(message)) {
    console.error('[csv import]', message);
    return 'This row couldn’t be imported. Check its values and try again.';
  }
  return message;
}
/** Feature 016 Data Entry UX pass — the two ways a batch of rows can enter this same modal. Both converge on the identical `ParsedCsv` shape immediately, so every downstream step (`parseRow`, preview, `runWithConcurrency` import) is 100% shared, never duplicated per source. */
type SourceMode = 'file' | 'paste' | 'document' | 'draft';
/** Feature 057 — the draft tab's words for each kind. */
const DRAFT_TEXT = {
  agenda: {
    intro: 'Describe the programme you want. Copilot drafts it on the event’s days with your existing speakers and rooms, checks it for clashes and gaps, and shows it below for you to check before anything is imported.',
    notice: 'Your instructions, the event’s days, speakers, rooms and sessions are sent to the AI provider.',
    aria: 'What should the agenda look like?',
    placeholder: 'e.g. Day two: a 9:00 keynote, three parallel workshops after a coffee break, lunch at 12:30, a closing panel at 14:00.',
    what: 'the agenda',
    internal: null as string | null,
  },
  production: {
    intro: 'Describe what the run of show needs. Copilot drafts a production row for each session in the Bendie Planner programme (with mics, slides, screen and stage notes), checks it, and shows it below for you to check before anything is imported.',
    notice: 'Your instructions, the event’s Planner programme and production rows are sent to the AI provider.',
    aria: 'What should the run of show include?',
    placeholder: 'e.g. A 20-minute soundcheck before each keynote, handheld mics for panels, slides on the main screen for every talk, a 10-minute changeover between sessions in Hall A.',
    what: 'the run of show',
    internal: 'Internal: these rows stay in Bendie Planner; attendees never see them.' as string | null,
  },
};
const DRAFT_ERRORS: Record<string, string> = {
  needs_event_dates: 'Set the event’s dates first (Event details), then draft the agenda.',
  needs_programme: 'Add the programme in Bendie Planner’s Agenda first, then draft the run of show.',
  planner_unavailable: 'Bendie Planner isn’t ready for this event yet. Try again once it’s set up.',
  forbidden: 'You can’t manage production for this event, so Copilot can’t draft it.',
};

/** 055 document results; 057a drafts reuse the same path with `origin: 'draft'` and the checker's warnings. */
type CopilotRows = DocumentReadResult & { origin?: 'document' | 'draft' | 'copilot'; warnings?: string[]; droppedExisting?: number };

/** Feature 055 — `people.csv` → "people" (the items an import window adds, in plain words). */
const itemWords = (templateFilename: string) => fileStem(templateFilename).replace(/[-_]+/g, ' ').replace(/\btemplate\b/gi, '').replace(/\s+/g, ' ').trim() || 'items';

export function CsvImportModal<T>({
  open,
  onClose,
  onImported,
  title,
  templateFilename,
  columns,
  sampleRows,
  parseRow,
  importRow,
  beforeImport,
  replaceOption,
  refineResults,
  previewWarnings,
  importAll,
  copilotDraft,
  copilotRows,
}: CsvImportModalProps<T>) {
  const confirm = useConfirm();
  const [step, setStep] = useState<Step>('pick');
  const [sourceMode, setSourceMode] = useState<SourceMode>('file');
  const [pasteText, setPasteText] = useState('');
  const [rawColumns, setRawColumns] = useState<string[]>([]);
  // Feature 023 — the chosen source sheet and its column matches.
  const [reading, setReading] = useState(false);
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [sourceHeaders, setSourceHeaders] = useState<string[]>([]);
  const [sourceRows, setSourceRows] = useState<Record<string, string>[]>([]);
  const [sourceRowNumbers, setSourceRowNumbers] = useState<number[] | undefined>(undefined);
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [usedMapping, setUsedMapping] = useState(false);
  const [results, setResults] = useState<RowResult<T>[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [outcomes, setOutcomes] = useState<ImportOutcome[]>([]);
  const [importMode, setImportMode] = useState<ImportMode>('add');
  const [replaceOutcome, setReplaceOutcome] = useState<ReplaceOutcome>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Feature 055 — "Read a document" (Studio 2.0 with the organisation's Copilot on).
  const { shell } = useShell();
  const organizationId = useContext(OrganizationContext)?.organizationId ?? null;
  const documentAvailable = useDocumentImportAvailable(organizationId, open && shell === 'v2');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docText, setDocText] = useState('');
  const [docReading, setDocReading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<CopilotRows | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftBrief, setDraftBrief] = useState(false);
  const docInputRef = useRef<HTMLInputElement>(null);
  // Feature 067c — rows from the Copilot's sorter go straight to the preview, once per hand-off.
  const takeRowsRef = useRef<((r: CopilotRows) => void) | null>(null);
  const takenRowsRef = useRef<object | null>(null);
  useEffect(() => {
    if (!open || !copilotRows || takenRowsRef.current === copilotRows) return;
    takenRowsRef.current = copilotRows;
    takeRowsRef.current?.({
      headers: copilotRows.headers,
      rows: copilotRows.rows,
      sources: copilotRows.rows.map(() => ''),
      unverified: copilotRows.rows.map(() => []),
      notImported: [],
      truncated: false,
      cutRows: false,
      documentName: copilotRows.note,
      origin: 'copilot',
    });
  }, [open, copilotRows]);

  if (!open) return null;

  /** Returns to the 'pick' step without forgetting which source mode (file vs. paste) the user was already using. */
  const resetToPick = () => {
    setStep('pick');
    setPasteText('');
    setRawColumns([]);
    setReading(false);
    setSheets([]);
    setSelectedSheetIndex(0);
    setSourceHeaders([]);
    setSourceRows([]);
    setSourceRowNumbers(undefined);
    setMappings([]);
    setUsedMapping(false);
    setResults([]);
    setPreparing(false);
    setImporting(false);
    setImportProgress(0);
    setOutcomes([]);
    setImportMode('add');
    setReplaceOutcome(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setDocFile(null);
    setDocText('');
    setDocReading(false);
    setDocError(null);
    setDocResult(null);
    // 057a: the draft's instructions are kept, so "Change the instructions" starts from them.
    if (docInputRef.current) docInputRef.current.value = '';
  };

  const handleClose = () => {
    resetToPick();
    setSourceMode('file');
    onClose();
  };

  /**
   * Row number for a parsed row. Excel rows carry their real worksheet row (Feature 023).
   * CSV and pasted rows count the header as row 1 (so the first data row is row 2); the
   * parser skips blank lines, so after an empty spreadsheet row these numbers run ahead of
   * the spreadsheet — flagged rows are therefore also shown with their first value (see
   * `rowLabel`) so they can be found either way.
   */
  const sheetRow = (rowIndex: number) => sourceRowNumbers?.[rowIndex] ?? rowIndex + 2;

  /** Parses rows into the preview. Only reached with every required column present (Feature 023 — the matching step handles missing ones). */
  const applyParsedRows = (headers: string[], rows: Record<string, string>[]) => {
    setRawColumns(headers);
    const parsed = rows.map((raw, i) => parseRow(raw, i));
    setResults(refineResults ? refineResults(parsed) : parsed);
    setStep('preview');
  };

  /**
   * Feature 023 — one entry point for every source (CSV, pasted rows, a worksheet). Files that
   * already match the template go straight to the preview with their rows untouched, exactly as
   * before; anything else goes to the matching step first.
   */
  const startFromSheet = (sheet: ParsedSheet) => {
    const suggested = suggestColumnMappings(sheet.headers, columns);
    setSourceHeaders(sheet.headers);
    setSourceRows(sheet.rows);
    setSourceRowNumbers(sheet.rowNumbers);
    setMappings(suggested);
    if (!needsColumnReview(sheet.headers, columns, suggested)) {
      setUsedMapping(false);
      applyParsedRows(sheet.headers, sheet.rows);
      return;
    }
    setUsedMapping(true);
    setStep('map');
  };

  const handleFile = async (file: File) => {
    setReading(true);
    try {
      const workbook = await parseSpreadsheetFile(file);
      setSheets(workbook.sheets);
      setSelectedSheetIndex(0);
      if (workbook.sheets.length > 1) setStep('sheet');
      else startFromSheet(workbook.sheets[0]);
    } catch (err) {
      if (err instanceof SpreadsheetImportError) {
        toast.error(err.message);
      } else {
        toast.error('We couldn’t read that file. Choose a CSV or Excel (.xlsx) file and try again.');
        console.error(err);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setReading(false);
    }
  };

  const handleParsePastedText = () => {
    if (!pasteText.trim()) return;
    try {
      const { headers, rows } = parseCsvText(pasteText);
      if (rows.length === 0) {
        toast.error('No rows found. Copy the header row (the column names) together with the rows below it.');
        return;
      }
      setSheets([]);
      startFromSheet({ name: 'Pasted rows', headers, rows });
    } catch (err) {
      toast.error('We couldn’t read the pasted rows. Copy them straight from Excel or Google Sheets, including the header row.');
      console.error(err);
    }
  };

  /**
   * Feature 055 — the document's rows arrive in the template's own columns, so they go straight
   * to the same preview, checks and import as any other source (no matching step).
   */
  const handleReadDocument = async () => {
    if (!organizationId || docReading || (!docFile && !docText.trim())) return;
    setDocReading(true);
    setDocError(null);
    const eventId = window.location.pathname.match(/\/portal\/events\/([0-9a-f-]{36})/i)?.[1] ?? null;
    const out = await readDocument(
      organizationId,
      docFile ? { file: docFile } : { text: docText },
      { columns, example: sampleRows[0], itemLabel: itemWords(templateFilename), screen: itemWords(templateFilename), eventId }
    );
    setDocReading(false);
    if (!out.ok) {
      setDocError(out.message);
      return;
    }
    takeCopilotRows({ ...out.result, origin: 'document' });
  };

  /** Feature 057a — a Copilot draft goes through the same preview as a document. */
  const takeCopilotRows = (r: CopilotRows) => {
    setSheets([]);
    setSourceHeaders(r.headers);
    setSourceRows(r.rows);
    setSourceRowNumbers(r.rows.map((_, i) => i + 1));
    setMappings(columns.map((c) => ({ targetKey: c.key, sourceHeader: r.headers.includes(c.key) ? c.key : null, confidence: 'exact' as const })));
    setUsedMapping(false);
    setDocResult(r);
    applyParsedRows(r.headers, r.rows);
  };
  takeRowsRef.current = takeCopilotRows;

  const handleDraft = async () => {
    if (!organizationId || !copilotDraft || docReading || !draftText.trim()) return;
    setDocReading(true);
    setDocError(null);
    const brief = draftBrief ? readBrief(copilotDraft.eventId)?.text : undefined;
    try {
      const res = await fetch(`/api/organizations/${organizationId}/ai-draft`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: copilotDraft.kind,
          eventId: copilotDraft.eventId,
          instructions: draftText,
          brief,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          columns: columns.map(({ key, label, required }) => ({ key, label, required: !!required })),
          example: sampleRows[0],
        }),
      });
      const json = (await res.json().catch(() => null)) as (CopilotRows & { error?: string }) | null;
      if (!res.ok || !json || json.error) {
        const what = DRAFT_TEXT[copilotDraft.kind].what;
        setDocError(
          (json?.error && DRAFT_ERRORS[json.error]) ||
            (json?.error === 'nothing_found'
              ? `Copilot couldn’t draft ${what} from that. Add more detail and try again.`
              : json?.error === 'copilot_unavailable' || json?.error === 'copilot_busy' || !json?.error
                ? `Copilot couldn’t draft ${what} right now (the AI providers are busy). Try again in a minute.`
                : documentReadError(json?.error, itemWords(templateFilename)))
        );
        return;
      }
      takeCopilotRows({
        ...json,
        sources: json.rows.map(() => ''),
        unverified: json.rows.map(() => []),
        notImported: [],
        truncated: false,
        cutRows: false,
        origin: 'draft',
      });
    } catch {
      setDocError(`Copilot couldn’t draft ${DRAFT_TEXT[copilotDraft.kind].what} right now. Check your connection and try again.`);
    } finally {
      setDocReading(false);
    }
  };

  // Feature 023 — matching step.
  const updateMapping = (targetKey: string, sourceHeader: string | null) => {
    setMappings((current) =>
      current.map((m) => (m.targetKey === targetKey ? { ...m, sourceHeader, confidence: sourceHeader ? 'manual' : 'unmapped' } : m))
    );
  };
  const duplicateSources = findDuplicateSources(mappings);
  const missingRequired = unmatchedRequired(columns, mappings);
  const mappingReady = duplicateSources.length === 0 && missingRequired.length === 0;

  const confirmMappings = () => {
    if (!mappingReady) return;
    const rows = applyColumnMappings(sourceRows, mappings, columns);
    const mappedKeys = columns.map((c) => c.key).filter((key) => mappings.find((m) => m.targetKey === key)?.sourceHeader);
    applyParsedRows(mappedKeys, rows);
  };

  const backFromMapping = () => {
    if (sheets.length > 1) setStep('sheet');
    else resetToPick();
  };

  const columnLabel = (key: string) => (usedMapping || docResult ? (columns.find((c) => c.key === key)?.label ?? key) : key);

  const rowLabel = (rowIndex: number) => {
    const value = firstValue(results.find((r) => r.rowIndex === rowIndex)?.raw);
    return value ? `Row ${sheetRow(rowIndex)} — ${value}` : `Row ${sheetRow(rowIndex)}`;
  };

  const humanizeRowError = (message: string) =>
    columns.reduce((text, c) => text.replace(new RegExp(`\\b${c.key}\\b`, 'g'), `“${c.label}”`), message);

  const validRows = results.filter((r) => r.errors.length === 0 && r.data !== undefined);
  const invalidRows = results.filter((r) => r.errors.length > 0);
  const fileWarnings = previewWarnings && validRows.length > 0 ? previewWarnings(validRows.map((r) => r.data as T)) : [];

  const existingCount = replaceOption?.existingIds.length ?? 0;
  const canReplace = existingCount > 0;
  const replacing = canReplace && importMode === 'replace';

  const handleImport = async () => {
    // Snapshot now: only items that existed before this import can be removed by it.
    const idsToReplace = replacing && replaceOption ? [...replaceOption.existingIds] : [];
    if (replacing && replaceOption) {
      const ok = await confirm({
        title: `Replace existing ${replaceOption.itemLabel}`,
        message: `Import ${validRows.length} row${validRows.length !== 1 ? 's' : ''} and then delete the ${idsToReplace.length} existing ${replaceOption.itemLabel}? The existing items are only deleted if every row imports — otherwise everything is kept. This cannot be undone.`,
        confirmLabel: 'Import and replace',
        destructive: true,
      });
      if (!ok) return;
    }

    if (beforeImport) {
      setPreparing(true);
      try {
        await beforeImport(validRows.map((r) => r.data as T));
      } catch (err) {
        toast.error('We couldn’t prepare this import. Some rows may not be added — check the results.');
        console.error(err);
      }
      setPreparing(false);
    }

    setImporting(true);
    setImportProgress(0);
    let done = 0;

    let importOutcomes: ImportOutcome[];
    if (importAll) {
      // Feature 021 — grouped import (e.g. several rows describe one breakout room).
      try {
        const results = await importAll(validRows.map((r) => r.data as T));
        const byRow = new Map(results.map((r) => [r.rowIndex, r]));
        importOutcomes = validRows.map((row) => {
          const r = byRow.get(row.rowIndex);
          const error = r ? r.error : 'This row wasn’t imported.';
          return { rowIndex: row.rowIndex, success: !error, error, notice: error ? undefined : r?.notice };
        });
      } catch (err) {
        console.error('[csv import] grouped import failed', err);
        importOutcomes = validRows.map((row) => ({
          rowIndex: row.rowIndex,
          success: false,
          error: err instanceof Error ? err.message : 'Unexpected error during import',
        }));
      }
      setImportProgress(validRows.length);
    } else {
      importOutcomes = await runWithConcurrency(
        validRows,
        5,
        async (row) => {
          const { error, notice } = await importRow(row.data as T);
          done += 1;
          setImportProgress(done);
          return { rowIndex: row.rowIndex, success: !error, error, notice: error ? undefined : notice } as ImportOutcome;
        },
        (row, _index, error) => {
          done += 1;
          setImportProgress(done);
          return {
            rowIndex: row.rowIndex,
            success: false,
            error: error instanceof Error ? error.message : 'Unexpected error during import',
          } as ImportOutcome;
        }
      );
    }

    if (replacing && replaceOption) {
      const allImported = invalidRows.length === 0 && importOutcomes.length > 0 && importOutcomes.every((o) => o.success);
      if (!allImported) {
        setReplaceOutcome({ status: 'kept', reason: 'incomplete' });
      } else {
        try {
          const { deleted, error } = await replaceOption.deleteExisting(idsToReplace);
          setReplaceOutcome(error ? { status: 'kept', reason: 'failed', error } : { status: 'replaced', deleted: deleted ?? idsToReplace.length });
        } catch (err) {
          console.error('[csv import] replace failed', err);
          setReplaceOutcome({ status: 'kept', reason: 'failed' });
        }
      }
    }

    setOutcomes(importOutcomes);
    setImporting(false);
    setStep('result');
    onImported();
  };

  const succeededCount = outcomes.filter((o) => o.success).length;
  const failedDuringImport = outcomes.filter((o) => !o.success);
  const importedWithNotice = outcomes.filter((o) => o.success && o.notice);

  // Feature 023 — both downloads are built in the browser; nothing is sent anywhere.
  const downloadCorrectedCsv = () =>
    downloadCsv(`${fileStem(templateFilename)}-corrected.csv`, columns.map((c) => c.key), buildCorrectedRows(sourceRows, columns, mappings));

  const downloadErrorReport = () =>
    downloadCsv(`${fileStem(templateFilename)}-errors.csv`, ['Row', 'First value', 'Reason'], [
      ...invalidRows.map((r) => ({ Row: String(sheetRow(r.rowIndex)), 'First value': firstValue(r.raw), Reason: r.errors.map(humanizeRowError).join(' ') })),
      ...failedDuringImport.map((o) => ({
        Row: String(sheetRow(o.rowIndex)),
        'First value': firstValue(results.find((r) => r.rowIndex === o.rowIndex)?.raw),
        Reason: readableImportError(o.error),
      })),
    ]);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-[20px] panel-shadow p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <h2 className="font-headline-sm text-headline-sm text-on-surface mb-4">{title}</h2>

        {step === 'pick' && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Import from spreadsheet</p>
              <p className="text-sm text-on-surface-variant mt-0.5">
                Upload an Excel (.xlsx) or CSV file, or paste the rows straight from your spreadsheet.
              </p>
            </div>

            <DismissibleTip id="csv-which-files" title="Which files can I use?" showAgainLabel="Which files can I use?">
              An Excel workbook (<span className="font-medium">.xlsx</span>) or a CSV file. Older <span className="font-medium">.xls</span> files need
              re-saving first: in Excel choose <span className="font-medium">File → Save As → Excel Workbook (.xlsx)</span>. From Google Sheets choose{' '}
              <span className="font-medium">File → Download → Microsoft Excel (.xlsx)</span>. Or skip the file and use{' '}
              <span className="font-medium">Paste from spreadsheet</span>.
            </DismissibleTip>

            <div className="flex gap-1 bg-surface-container-low rounded-xl p-1 w-fit">
              <button
                type="button"
                onClick={() => setSourceMode('file')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${sourceMode === 'file' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
              >
                Upload file
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('paste')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${sourceMode === 'paste' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
              >
                Paste from spreadsheet
              </button>
              {documentAvailable && (
                <button
                  type="button"
                  onClick={() => setSourceMode('document')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1 ${sourceMode === 'document' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">auto_awesome</span>
                  Read a document
                </button>
              )}
              {documentAvailable && copilotDraft && (
                <button
                  type="button"
                  onClick={() => setSourceMode('draft')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1 ${sourceMode === 'draft' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">edit_note</span>
                  Draft with Copilot
                </button>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide mb-2">
                Your spreadsheet should have these columns
              </p>
              <div className="border border-outline-variant rounded-xl overflow-x-auto">
                <table className="w-full text-xs min-w-[500px]">
                  <thead className="bg-surface-container-low/50">
                    <tr>
                      {columns.map((c) => (
                        <th key={c.key} className="text-left px-3 py-2 font-semibold text-on-surface whitespace-nowrap align-top">
                          <span className="block">{c.label}</span>
                          <span className={`block text-[10px] font-medium ${c.required ? 'text-error' : 'text-on-surface-variant'}`}>
                            {c.required ? 'Required' : 'Optional'}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30">
                    {sampleRows.map((row, i) => (
                      <tr key={i}>
                        {columns.map((c) => (
                          <td key={c.key} className="px-3 py-2 whitespace-nowrap text-on-surface-variant">
                            {row[c.key] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="hint mt-1">
                The first row should hold the column names. If yours are named differently, you&apos;ll be asked to match them to the columns above. The example rows show the expected format. Optional columns can be left empty or left out.
              </p>
            </div>

            <button
              type="button"
              onClick={() => downloadCsvTemplate(templateFilename, columns, sampleRows)}
              className="btn-secondary text-sm py-1.5 w-fit"
            >
              <span className="material-symbols-outlined text-[18px]">download</span> Download example spreadsheet (CSV)
            </button>

            {sourceMode === 'draft' && copilotDraft ? (
              <div className="space-y-3">
                <p className="text-sm text-on-surface-variant">{DRAFT_TEXT[copilotDraft.kind].intro}</p>
                <p className="text-xs text-on-surface-variant inline-flex items-start gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">info</span>
                  <span>{DRAFT_TEXT[copilotDraft.kind].notice}</span>
                </p>
                <textarea
                  className="input h-32 resize-none text-sm"
                  aria-label={DRAFT_TEXT[copilotDraft.kind].aria}
                  placeholder={DRAFT_TEXT[copilotDraft.kind].placeholder}
                  value={draftText}
                  maxLength={4000}
                  disabled={docReading}
                  onChange={(e) => {
                    setDraftText(e.target.value);
                    setDocError(null);
                  }}
                />
                {copilotDraft.kind === 'agenda' && readBrief(copilotDraft.eventId) && (
                  <label className="flex items-start gap-2 text-xs text-on-surface cursor-pointer">
                    <input type="checkbox" className="mt-0.5 accent-primary" checked={draftBrief} onChange={(e) => setDraftBrief(e.target.checked)} disabled={docReading} />
                    <span>Also use the brief from creating this event (“{readBrief(copilotDraft.eventId)?.documentName}”)</span>
                  </label>
                )}
                {docError && (
                  <p role="alert" className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-sm p-3">
                    {docError}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className="btn-primary text-xs py-1.5" onClick={() => void handleDraft()} disabled={docReading || !draftText.trim()}>
                    Draft
                  </button>
                  {docReading && (
                    <p className="text-xs text-on-surface-variant inline-flex items-center gap-1" role="status">
                      <span className="material-symbols-outlined text-[16px] animate-spin" aria-hidden="true">progress_activity</span>
                      Copilot is drafting and checking… this can take up to a minute.
                    </p>
                  )}
                </div>
              </div>
            ) : sourceMode === 'document' ? (
              <div className="space-y-3">
                <p className="text-sm text-on-surface-variant">
                  Copilot reads a PDF, Word (.docx) or text file, or pasted text, and fills in the columns above. You check every row in the preview before anything is imported.
                </p>
                <p className="text-xs text-on-surface-variant inline-flex items-start gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">info</span>
                  <span>The document&apos;s text is sent to the AI provider. Spreadsheets never are: use “Upload file” for those.</span>
                </p>
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt"
                  aria-label="Document to read"
                  disabled={docReading}
                  onChange={(e) => {
                    setDocFile(e.target.files?.[0] ?? null);
                    setDocError(null);
                  }}
                  className="block w-full text-sm text-on-surface-variant border border-outline-variant rounded-xl p-3 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-primary/10 file:text-primary file:text-sm file:font-medium disabled:opacity-60"
                />
                {(() => {
                  // Feature 056: the brief this event was created from (kept in this tab).
                  const eventId = typeof window !== 'undefined' ? (window.location.pathname.match(/\/portal\/events\/([0-9a-f-]{36})/i)?.[1] ?? null) : null;
                  const brief = readBrief(eventId);
                  if (!brief || docFile) return null;
                  return (
                    <button
                      type="button"
                      className="btn-secondary text-xs py-1.5 inline-flex items-center gap-1.5"
                      disabled={docReading}
                      onClick={() => {
                        setDocText(brief.text);
                        setDocError(null);
                      }}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">description</span>
                      Use the brief from creating this event (“{brief.documentName}”)
                    </button>
                  );
                })()}
                {!docFile && (
                  <textarea
                    className="input h-32 resize-none text-xs"
                    aria-label="Or paste the document's text"
                    placeholder="…or paste the document's text here (for example a programme or a speaker list)"
                    value={docText}
                    disabled={docReading}
                    onChange={(e) => {
                      setDocText(e.target.value);
                      setDocError(null);
                    }}
                  />
                )}
                {docError && (
                  <p role="alert" className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-sm p-3">
                    {docError}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className="btn-primary text-xs py-1.5" onClick={() => void handleReadDocument()} disabled={docReading || (!docFile && !docText.trim())}>
                    Read document
                  </button>
                  {docReading && (
                    <p className="text-xs text-on-surface-variant inline-flex items-center gap-1" role="status">
                      <span className="material-symbols-outlined text-[16px] animate-spin" aria-hidden="true">progress_activity</span>
                      Copilot is reading the document… this can take up to a minute.
                    </p>
                  )}
                </div>
              </div>
            ) : sourceMode === 'file' ? (
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx"
                  disabled={reading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                  }}
                  className="block w-full text-sm text-on-surface-variant border border-outline-variant rounded-xl p-3 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-primary/10 file:text-primary file:text-sm file:font-medium disabled:opacity-60"
                />
                {reading && (
                  <p className="text-xs text-on-surface-variant inline-flex items-center gap-1" role="status">
                    <span className="material-symbols-outlined text-[16px] animate-spin" aria-hidden="true">progress_activity</span>
                    Reading file…
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-on-surface-variant">
                  In Excel or Google Sheets, select your rows <span className="font-medium">including the header row</span>, copy them, and paste them here.
                </p>
                <textarea
                  className="input h-40 resize-none font-mono text-xs"
                  placeholder="Select and copy your rows (including the header row) from Excel or Google Sheets, then paste them here…"
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  data-gramm="false"
                  data-gramm_editor="false"
                  data-enable-grammarly="false"
                />
                <button type="button" className="btn-primary text-xs py-1.5" onClick={handleParsePastedText} disabled={!pasteText.trim()}>
                  Check pasted rows
                </button>
              </div>
            )}
          </div>
        )}

        {step === 'sheet' && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Choose a sheet</p>
              <p className="text-sm text-on-surface-variant mt-0.5">This workbook has {sheets.length} sheets with data. Which one should we import?</p>
            </div>
            <fieldset className="space-y-2">
              <legend className="sr-only">Sheet to import</legend>
              {sheets.map((sheet, index) => (
                <label key={`${sheet.name}-${index}`} className="flex items-center gap-3 rounded-xl border border-outline-variant p-3 cursor-pointer hover:bg-surface-container-low/50">
                  <input
                    type="radio"
                    name="csv-import-sheet"
                    className="accent-primary"
                    checked={selectedSheetIndex === index}
                    onChange={() => setSelectedSheetIndex(index)}
                  />
                  <span className="text-sm text-on-surface font-medium">{sheet.name}</span>
                  <span className="text-xs text-on-surface-variant ml-auto">
                    {sheet.rows.length.toLocaleString()} row{sheet.rows.length !== 1 ? 's' : ''}
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="flex gap-3 pt-2">
              <button className="btn-secondary" onClick={resetToPick}>
                Choose a different file
              </button>
              <button className="btn-primary" onClick={() => sheets[selectedSheetIndex] && startFromSheet(sheets[selectedSheetIndex])}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'map' && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Match your columns</p>
              <p className="text-sm text-on-surface-variant mt-0.5">
                Your column names don&apos;t all match ours. Check each match below, change any that are wrong, then continue. Nothing is imported until
                the next step.
              </p>
            </div>

            <div className="border border-outline-variant rounded-xl overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead className="bg-surface-container-low/50">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-on-surface-variant">Our column</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-on-surface-variant">Your column</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-on-surface-variant">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/30">
                  {columns.map((column) => {
                    const mapping = mappings.find((m) => m.targetKey === column.key);
                    const status = MATCH_STATUS[mapping?.confidence ?? 'unmapped'];
                    const isDuplicate = Boolean(mapping?.sourceHeader && duplicateSources.includes(mapping.sourceHeader));
                    const isMissing = Boolean(column.required && !mapping?.sourceHeader);
                    return (
                      <tr key={column.key}>
                        <td className="px-3 py-2 align-top">
                          <span className="block text-on-surface font-medium">{column.label}</span>
                          <span className={`block text-[10px] font-medium ${column.required ? 'text-error' : 'text-on-surface-variant'}`}>
                            {column.required ? 'Required' : 'Optional'}
                          </span>
                        </td>
                        <td className="px-3 py-2 align-top">
                          <select
                            className={`input py-1.5 text-sm ${isDuplicate || isMissing ? 'border-error' : ''}`}
                            aria-label={`Your column for ${column.label}`}
                            value={mapping?.sourceHeader ?? ''}
                            onChange={(e) => updateMapping(column.key, e.target.value || null)}
                          >
                            <option value="">— None —</option>
                            {/* T033: a blank heading (e.g. a CSV heading row ending in a comma) isn't offered — it would look like "None". */}
                            {sourceHeaders.filter((header) => header.trim() !== '').map((header) => (
                              <option key={header} value={header}>
                                {header}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 align-top">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${status.className}`}>{status.label}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {(missingRequired.length > 0 || duplicateSources.length > 0) && (
              <div className="bg-error/5 border border-error/20 rounded-xl p-4 space-y-1" role="alert">
                {missingRequired.length > 0 && (
                  <>
                    <p className="text-sm font-medium text-error">Choose a column for: {missingRequired.map((c) => c.label).join(', ')}.</p>
                    <p className="text-xs text-on-surface-variant">
                      If your file has no column for {missingRequired.length === 1 ? 'it' : 'them'}, add one to your spreadsheet or download the example
                      spreadsheet and copy your data into it, then try again.
                    </p>
                    <p className="text-xs text-on-surface-variant">Columns we found: {sourceHeaders.filter((header) => header.trim() !== '').join(', ')}.</p>
                  </>
                )}
                {duplicateSources.length > 0 && (
                  <p className="text-sm font-medium text-error">
                    Each column can only be used once: {duplicateSources.map((h) => `“${h}”`).join(', ')} {duplicateSources.length === 1 ? 'is' : 'are'} chosen
                    more than once.
                  </p>
                )}
                {missingRequired.length > 0 && (
                  <button
                    type="button"
                    onClick={() => downloadCsvTemplate(templateFilename, columns, sampleRows)}
                    className="btn-secondary text-sm py-1.5 w-fit mt-2"
                  >
                    <span className="material-symbols-outlined text-[18px]">download</span> Download example spreadsheet (CSV)
                  </button>
                )}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button className="btn-secondary" onClick={backFromMapping}>
                {sheets.length > 1 ? 'Choose a different sheet' : sourceMode === 'paste' ? 'Start over' : 'Choose a different file'}
              </button>
              <button className="btn-primary" onClick={confirmMappings} disabled={!mappingReady}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 border border-green-200 px-3 py-1 text-green-800">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">check_circle</span>
                Ready to import: <span className="font-semibold">{validRows.length}</span>
              </span>
              {invalidRows.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-amber-900">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">error</span>
                  Needs attention: <span className="font-semibold">{invalidRows.length}</span>
                </span>
              )}
            </div>
            {docResult && (
              <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface space-y-1" role="status">
                <p className="font-medium inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">auto_awesome</span>
                  {docResult.origin === 'draft'
                    ? `Copilot drafted ${results.length} row${results.length === 1 ? '' : 's'}.`
                    : docResult.origin === 'copilot'
                    ? `From Copilot: ${results.length} row${results.length === 1 ? '' : 's'} from ${docResult.documentName}.`
                    : `Copilot read ${results.length} row${results.length === 1 ? '' : 's'} from “${docResult.documentName}”.`}
                </p>
                <p className="text-on-surface-variant">
                  {docResult.origin === 'draft' ? (
                    <>
                      This is a proposal: check every row before importing. Nothing is saved until you import.
                      {copilotDraft && DRAFT_TEXT[copilotDraft.kind].internal && <span className="block mt-0.5">{DRAFT_TEXT[copilotDraft.kind].internal}</span>}
                    </>
                  ) : docResult.origin === 'copilot' ? (
                    <>Copilot placed these rows from what you shared. Check them before importing: nothing is saved until you import.</>
                  ) : (
                    <>
                      Each row shows where it came from. Values marked <span className="font-medium">Check</span> weren&apos;t found word for word in the document (often a reformatted date or time): check them before importing.
                    </>
                  )}
                </p>
                {!!docResult.droppedExisting && (
                  <p className="text-on-surface-variant">
                    {docResult.droppedExisting} row{docResult.droppedExisting === 1 ? '' : 's'} repeated sessions the agenda already has, so {docResult.droppedExisting === 1 ? 'it was' : 'they were'} left out.
                  </p>
                )}
                {docResult.warnings && docResult.warnings.length > 0 && (
                  <div className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg p-2 mt-1">
                    <p className="font-semibold">Check before importing ({docResult.warnings.length}):</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {docResult.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {docResult.truncated && <p className="text-on-surface-variant">The document is long, so only its first part was read. Import the rest separately.</p>}
                {docResult.cutRows && <p className="text-on-surface-variant">Only the first 500 rows are shown.</p>}
                {docResult.notImported.length > 0 && (
                  <p className="text-on-surface-variant">Not imported (no place for it here): {docResult.notImported.join('; ')}.</p>
                )}
              </div>
            )}
            {invalidRows.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 max-h-40 overflow-y-auto">
                <p className="text-xs font-semibold text-amber-900 mb-1">
                  {docResult
                    ? 'These rows won’t be imported. Download the corrected CSV to fix and import them, or add them by hand.'
                    : 'These rows won’t be imported. Fix them in your spreadsheet — you can import them afterwards on their own.'}
                </p>
                <p className="text-[11px] text-amber-900/80 mb-1">
                  {docResult
                    ? docResult.origin === 'draft'
                      ? 'Rows are numbered in the order Copilot drafted them, and each row is also shown with its first value.'
                      : docResult.origin === 'copilot'
                      ? 'Rows are numbered in the order Copilot placed them, and each row is also shown with its first value.'
                      : 'Rows are numbered in the order Copilot found them in the document, and each row is also shown with its first value.'
                    : sourceRowNumbers
                    ? 'Row numbers match your worksheet, and each row is also shown with its first value.'
                    : 'Row numbers count your header as row 1 and skip blank lines, so each row is also shown with its first value.'}
                </p>
                <ul className="space-y-0.5 text-xs text-amber-900">
                  {invalidRows.map((r) => (
                    <li key={r.rowIndex}>
                      <span className="font-semibold">{rowLabel(r.rowIndex)}:</span> {r.errors.map(humanizeRowError).join(' ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {fileWarnings.length > 0 && (
              <div className="rounded-xl border border-tertiary-container bg-tertiary-fixed/40 p-3 max-h-40 overflow-y-auto">
                <p className="text-xs font-semibold text-on-tertiary-fixed-variant mb-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">warning</span>
                  Check before importing — these won&apos;t stop the import:
                </p>
                <ul className="space-y-0.5 text-xs text-on-tertiary-fixed-variant list-disc pl-4">
                  {fileWarnings.map((w) => <li key={w}>{w}</li>)}
                </ul>
              </div>
            )}
            {canReplace && replaceOption && (
              <fieldset className="rounded-xl border border-outline-variant p-3 space-y-2">
                <legend className="px-1 text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  This event already has {existingCount} {replaceOption.itemLabel}
                </legend>
                <label className="flex items-start gap-2 text-sm text-on-surface cursor-pointer">
                  <input type="radio" name="csv-import-mode" className="mt-0.5 accent-primary" checked={importMode === 'add'} onChange={() => setImportMode('add')} disabled={importing || preparing} />
                  <span>
                    <span className="font-medium">Add to existing items</span>
                    <span className="block text-xs text-on-surface-variant">Keep the current {replaceOption.itemLabel} and add these rows.</span>
                  </span>
                </label>
                <label className="flex items-start gap-2 text-sm text-on-surface cursor-pointer">
                  <input type="radio" name="csv-import-mode" className="mt-0.5 accent-primary" checked={importMode === 'replace'} onChange={() => setImportMode('replace')} disabled={importing || preparing} />
                  <span>
                    <span className="font-medium">Replace existing items</span>
                    <span className="block text-xs text-on-surface-variant">
                      Delete the {existingCount} current {replaceOption.itemLabel} once every row has imported. If any row fails, nothing is deleted.
                    </span>
                  </span>
                </label>
                {replacing && invalidRows.length > 0 && (
                  <p className="text-xs text-amber-900">
                    {invalidRows.length} row{invalidRows.length !== 1 ? 's need' : ' needs'} attention, so the existing items will be kept. Fix those rows first to replace.
                  </p>
                )}
              </fieldset>
            )}
            <div className="border border-outline-variant rounded-xl overflow-auto max-h-96">
              <table className="w-full text-xs min-w-[600px]">
                <thead className="bg-surface-container-low/50 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold text-on-surface-variant" title="Row number in your spreadsheet (row 1 is the header row)">Row</th>
                    <th className="text-left px-3 py-2 font-semibold text-on-surface-variant">Status</th>
                    {rawColumns.map((h) => (
                      <th key={h} className="text-left px-3 py-2 font-semibold text-on-surface-variant whitespace-nowrap">
                        {columnLabel(h)}
                      </th>
                    ))}
                    {docResult?.origin === 'document' && <th className="text-left px-3 py-2 font-semibold text-on-surface-variant whitespace-nowrap">From the document</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/30">
                  {results.map((r) => (
                    <tr key={r.rowIndex} className={r.errors.length > 0 ? 'bg-error/5' : ''}>
                      <td className="px-3 py-2 text-on-surface-variant">{sheetRow(r.rowIndex)}</td>
                      <td className="px-3 py-2">
                        {r.errors.length > 0 ? (
                          <span className="text-error inline-flex items-center gap-1" title={r.errors.map(humanizeRowError).join(' ')}>
                            <span className="material-symbols-outlined text-[16px]">error</span> Needs attention
                          </span>
                        ) : (
                          <span className="text-green-700 inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[16px]">check_circle</span> Ready
                          </span>
                        )}
                      </td>
                      {rawColumns.map((h) => {
                        const check = !!docResult?.unverified[r.rowIndex]?.includes(h);
                        return (
                          <td key={h} className="px-3 py-2 whitespace-nowrap text-on-surface">
                            {r.raw[h] ?? ''}
                            {check && (
                              <span
                                className="ml-1.5 inline-flex items-center rounded-full border border-status-warning-border bg-status-warning-bg px-1.5 text-[10px] font-medium text-status-warning-fg"
                                title="Not found word for word in the document. Check this value."
                              >
                                Check
                              </span>
                            )}
                          </td>
                        );
                      })}
                      {docResult?.origin === 'document' && (
                        <td className="px-3 py-2 text-on-surface-variant max-w-[260px] truncate" title={docResult.sources[r.rowIndex] || undefined}>
                          {docResult.sources[r.rowIndex] ? `“${docResult.sources[r.rowIndex]}”` : '—'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={downloadCorrectedCsv} className="btn-secondary text-sm py-1.5 w-fit" disabled={importing || preparing}>
              <span className="material-symbols-outlined text-[18px]">download</span> Download corrected CSV
            </button>

            <div className="flex flex-wrap gap-3 pt-2">
              <button className="btn-secondary" onClick={resetToPick}>
                {sourceMode === 'paste' ? 'Start over' : sourceMode === 'document' ? 'Read a different document' : sourceMode === 'draft' ? 'Change the instructions' : 'Choose a different file'}
              </button>
              {usedMapping && (
                <button className="btn-secondary" onClick={() => setStep('map')} disabled={importing || preparing}>
                  Change column matches
                </button>
              )}
              <button
                className={replacing ? 'btn-danger' : 'btn-primary'}
                onClick={handleImport}
                disabled={validRows.length === 0 || importing || preparing}
              >
                {preparing
                  ? 'Preparing…'
                  : importing
                    ? `Importing… (${importProgress}/${validRows.length})`
                    : `Import ${validRows.length} ready row${validRows.length !== 1 ? 's' : ''}${replacing ? ' and replace' : ''}`}
              </button>
            </div>
          </div>
        )}

        {step === 'result' && (
          <div className="space-y-4">
            {/* Feature 016: honest partial-success reporting. The importer can only tell
                added vs. not added (it can't tell a duplicate from any other failure unless the
                server says so), so no duplicate counts are claimed. */}
            {(() => {
              const notImported = invalidRows.length + failedDuringImport.length;
              const tone =
                succeededCount === 0 ? 'border-error/30 bg-error/5 text-error' : notImported > 0 ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-green-200 bg-green-50 text-green-800';
              return (
                <div className={`border rounded-xl p-4 ${tone}`} role="status">
                  <p className="text-sm font-semibold">
                    {succeededCount === 0 ? 'Nothing was imported' : notImported > 0 ? 'Import partly complete' : 'Import complete'}
                  </p>
                  <p className="text-sm mt-1">
                    {succeededCount} added{notImported > 0 ? ` · ${notImported} not imported` : ''}.
                  </p>
                  {succeededCount > 0 && notImported > 0 && (
                    <p className="text-xs mt-2">
                      The {succeededCount} added row{succeededCount !== 1 ? 's are' : ' is'} saved. To add the rest, fix the rows listed below and import only those rows —
                      importing the whole file again would add the saved rows a second time.
                    </p>
                  )}
                </div>
              );
            })()}

            {replaceOutcome && replaceOption && (
              <div
                className={`border rounded-xl p-3 text-sm ${replaceOutcome.status === 'replaced' ? 'border-green-200 bg-green-50 text-green-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
                role="status"
              >
                {replaceOutcome.status === 'replaced'
                  ? `Replaced: ${replaceOutcome.deleted} previous ${replaceOption.itemLabel} deleted.`
                  : replaceOutcome.reason === 'incomplete'
                    ? `Not every row imported, so the previous ${replaceOption.itemLabel} were kept. Delete them yourself once you're happy with the list.`
                    : `The rows imported, but the previous ${replaceOption.itemLabel} couldn't be deleted${replaceOutcome.error ? ` (${replaceOutcome.error})` : ''}. Use Delete all or delete them one by one.`}
              </div>
            )}

            {(invalidRows.length > 0 || failedDuringImport.length > 0) && (
              <div className="border border-outline-variant rounded-xl overflow-auto max-h-64">
                <table className="w-full text-xs">
                  <thead className="bg-surface-container-low/50 sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold text-on-surface-variant">Row</th>
                      <th className="text-left px-3 py-2 font-semibold text-on-surface-variant">Not imported because</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30">
                    {invalidRows.map((r) => (
                      <tr key={`invalid-${r.rowIndex}`}>
                        <td className="px-3 py-2 text-on-surface-variant">{rowLabel(r.rowIndex)}</td>
                        <td className="px-3 py-2 text-error">{r.errors.map(humanizeRowError).join(' ')}</td>
                      </tr>
                    ))}
                    {failedDuringImport.map((o) => (
                      <tr key={`failed-${o.rowIndex}`}>
                        <td className="px-3 py-2 text-on-surface-variant">{rowLabel(o.rowIndex)}</td>
                        <td className="px-3 py-2 text-error">{readableImportError(o.error)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {(invalidRows.length > 0 || failedDuringImport.length > 0) && (
              <button type="button" onClick={downloadErrorReport} className="btn-secondary text-sm py-1.5 w-fit">
                <span className="material-symbols-outlined text-[18px]">download</span> Download error report
              </button>
            )}

            {importedWithNotice.length > 0 && (
              <div className="border border-outline-variant rounded-xl overflow-auto max-h-48">
                <table className="w-full text-xs">
                  <thead className="bg-surface-container-low/50 sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold text-on-surface-variant">Row</th>
                      <th className="text-left px-3 py-2 font-semibold text-on-surface-variant">Imported, with a note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30">
                    {importedWithNotice.map((o) => (
                      <tr key={`notice-${o.rowIndex}`}>
                        <td className="px-3 py-2 text-on-surface-variant">{rowLabel(o.rowIndex)}</td>
                        <td className="px-3 py-2 text-on-surface">{o.notice}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end">
              <button className="btn-primary" onClick={handleClose}>
                Done
              </button>
            </div>
          </div>
        )}

        {step !== 'result' && (
          <div className="flex justify-end mt-6 pt-4 border-t border-outline-variant">
            <button className="btn-secondary" onClick={handleClose}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
