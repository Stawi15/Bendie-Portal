'use client';

import { useRecordsChanged } from '@/lib/ai/useRecordsChanged';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { ReorderButtons } from '@/components/data/ReorderButtons';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { FaqInspector } from '@/components/entities/FaqInspector';
import { reorderWithin, saveOrder } from '@/lib/content/order';
import {
  FAQ_CSV_COLUMNS,
  FAQ_CSV_SAMPLES,
  faqSections,
  importFaqRow,
  listFaqs,
  matchesFaqSearch,
  parseFaqCsvRow,
  type Faq,
  type FaqCsvRow,
} from '@/lib/content/faqs';

/*
 * Feature 035 — FAQs in the Studio 2.0 layout: a table by section and saved order
 * (search, section filter), ↑/↓ within a section while unfiltered, and the FAQ
 * inspector beside it (`?faq=<id>|new`).
 */

export function FaqsPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const startRequest = useLatestRequest();
  const record = useRecordParam('faq');
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [section, setSection] = useState('');
  const [csvOpen, setCsvOpen] = useState(false);
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    const signal = startRequest();
    const { data, error } = await listFaqs(supabase, eventId).abortSignal(signal);
    if (signal.aborted) return;
    if (error) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setFaqs((data ?? []) as Faq[]);
    setStatus('ready');
  }, [eventId, startRequest]);

  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);
  // 059: a Copilot proposal was approved or undone: show the saved FAQs.
  useRecordsChanged('faqs', () => void load());

  const sections = useMemo(() => faqSections(faqs), [faqs]);
  const shown = useMemo(() => faqs.filter((f) => matchesFaqSearch(f, search) && (!section || f.section === section)), [faqs, search, section]);
  const filtered = !!search.trim() || !!section;
  const inSavedOrder = !search.trim(); // a section filter keeps the section's order intact

  const openId = record.openId;
  const openFaq = openId && openId !== 'new' ? (faqs.find((f) => f.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openFaq;

  useEffect(() => {
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!faqs.some((f) => f.id === openId)) {
      toast.error('That FAQ couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, faqs]);

  const move = async (faq: Faq, dir: 'up' | 'down') => {
    const updates = reorderWithin(faqs, faq.id, dir, (f) => f.section);
    if (!updates.length) return;
    setMoving(true);
    const { error } = await saveOrder(supabase, 'faqs', updates);
    setMoving(false);
    if (error) toast.error(error);
    await load();
  };
  const positionIn = (faq: Faq) => {
    const list = faqs.filter((f) => f.section === faq.section);
    const i = list.findIndex((f) => f.id === faq.id);
    return { canUp: i > 0, canDown: i < list.length - 1 };
  };

  const columns: DataTableColumn<Faq>[] = [
    {
      id: 'question',
      header: 'Question',
      cell: (f) => (
        <span className="block min-w-0">
          <span className="block font-medium text-on-surface truncate">{f.question}</span>
          <span className="block text-xs text-on-surface-variant truncate">{f.answer}</span>
        </span>
      ),
    },
    { id: 'section', header: 'Section', className: 'w-[22%]', cell: (f) => <span className="text-on-surface-variant truncate block">{f.section}</span> },
    ...(inSavedOrder
      ? [
          {
            id: 'order',
            header: 'Order',
            className: 'w-[96px]',
            cell: (f: Faq) => <ReorderButtons label={f.question} {...positionIn(f)} onMove={(d) => void move(f, d)} disabled={moving} />,
          },
        ]
      : []),
  ];

  const addButton = (
    <button type="button" onClick={() => void record.open('new')} className="btn-primary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add
      </span>{' '}
      {section ? `Add to ${section}` : 'Add FAQ'}
    </button>
  );
  const importButton = (
    <button type="button" onClick={() => setCsvOpen(true)} className="btn-secondary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        upload_file
      </span>{' '}
      Import spreadsheet
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader
          sectionKey="faqs"
          desc={`${faqs.length} question${faqs.length !== 1 ? 's' : ''} across ${sections.length} section${sections.length !== 1 ? 's' : ''}`}
        />
        <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:flex-shrink-0">
          {importButton}
          {addButton}
        </div>
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the FAQs." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : faqs.length === 0 ? (
        <DataTable.Empty icon="help" title="No FAQs yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Answers to the questions attendees ask most — grouped into sections in the app’s Help screen.
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {addButton}
            {importButton}
          </div>
        </DataTable.Empty>
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(f) => f.id}
          onOpenRow={(f) => void record.open(f.id)}
          selectedRowId={openFaq?.id ?? null}
          label="FAQs"
          rowLabel={(f) => f.question}
          renderListItem={(f) => (
            <span className="block min-w-0">
              <span className="block text-xs text-on-surface-variant">{f.section}</span>
              <span className="block font-medium text-sm text-on-surface truncate">{f.question}</span>
            </span>
          )}
        >
          <DataTable.Toolbar>
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search question, answer, section…" label="Search FAQs" />
            <DataTable.Filter label="Section" allLabel="All sections" value={section} onChange={setSection} options={sections.map((s) => ({ value: s, label: s }))} />
            <DataTable.Reset active={filtered} onReset={() => { setSearch(''); setSection(''); }}>
              Reset filters
            </DataTable.Reset>
          </DataTable.Toolbar>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No FAQs match">
              <button type="button" onClick={() => { setSearch(''); setSection(''); }} className="btn-secondary mt-4">
                Reset filters
              </button>
            </DataTable.Empty>
          ) : (
            <DataTable.Body />
          )}
        </DataTable.Root>
      )}

      <RightPanel.Portal open={inspectorOpen} title={openId === 'new' ? 'New FAQ' : 'FAQ'} onClose={() => void record.close()}>
        {inspectorOpen && (
          <>
            {openFaq && (
              <div className="flex items-center justify-between gap-2 mb-4 text-sm text-on-surface-variant">
                <span>Position in “{openFaq.section}”</span>
                <ReorderButtons label={openFaq.question} {...positionIn(openFaq)} onMove={(d) => void move(openFaq, d)} disabled={moving} />
              </div>
            )}
            <FaqInspector
              key={openId ?? 'none'}
              eventId={eventId}
              faq={openFaq}
              faqs={faqs}
              defaultSection={section || undefined}
              onCancel={() => void record.close()}
              onSaved={async (id, wasNew) => {
                await load();
                if (wasNew) record.replaceWith(id);
              }}
              onDeleted={() => {
                const deletedId = openId;
                record.leave();
                setFaqs((prev) => prev.filter((f) => f.id !== deletedId));
                void load();
              }}
            />
          </>
        )}
      </RightPanel.Portal>

      <CsvImportModal<FaqCsvRow>
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={() => void load()}
        title="Import FAQs"
        templateFilename="faqs-template.csv"
        columns={FAQ_CSV_COLUMNS}
        sampleRows={FAQ_CSV_SAMPLES}
        parseRow={parseFaqCsvRow}
        importRow={(row) => importFaqRow(supabase, eventId, row, faqs)}
      />
    </div>
  );
}
