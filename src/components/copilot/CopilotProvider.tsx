'use client';

import type { ProposalView } from '@/lib/ai/proposals';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { CopilotLink, CopilotMessage, CopilotReply, SortPayload } from '@/lib/ai/shared';
import type { Attachment } from '@/lib/ai/attachments';
import type { AnalysisSheet } from '@/lib/ai/analysis/load';
import { planToHistoryLine } from '@/lib/ai/analysis/plan';
import { sortHistoryLine } from '@/lib/ai/sorter/check';
import { clearHandOffs, onDone } from '@/lib/copilotImport';

/*
 * Feature 036 — Copilot state for one event (Studio 2.0 layout). Lives in the event
 * workspace, so the conversation survives moving between the event's pages; it is
 * cleared on reload. Asks the server whether the Copilot is on for this event.
 */

export type ShownMessage = CopilotMessage & {
  links?: CopilotLink[];
  isDraft?: boolean;
  tools?: string[];
  proposals?: ProposalView[];
  /** 067a: what was attached to this question (sent with this turn only; kept in memory for "Try again"). */
  attachments?: Attachment[];
  /** 067b: a checked plan the browser runs under this reply. */
  analysis?: CopilotReply['analysis'];
  /** 067c: a checked "Where this goes" answer the browser builds into a card. */
  sort?: SortPayload;
  /** 067c: ID-like numbers the attachments route hid in this question's text. */
  blankedIds?: number;
};

/** 067c: the destinations of a sort answer, for its history line (names only). */
const sortKeys = (s: SortPayload) => [...new Set([...s.columns.map((c) => c.destination), ...Object.keys(s.importItems), ...Object.keys(s.proposalIds)])];

export type CopilotFailure = false | 'busy' | 'limit' | 'unavailable' | 'user_limit';

type Ctx = {
  enabled: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  messages: ShownMessage[];
  pending: boolean;
  failed: CopilotFailure;
  /** 067a: minutes until the person's own limit frees up (with failed = 'user_limit'). */
  retryAfterMinutes: number | null;
  send: (text: string, attachments?: Attachment[], sheets?: AnalysisSheet[], blankedIds?: number) => Promise<void>;
  /** 067c: "Where this goes" groups imported this conversation, and approval cards decided. */
  sortDone: Set<string>;
  proposalStatus: Record<string, ProposalView['status']>;
  reportProposal: (id: string, status: ProposalView['status']) => void;
  /** 067b: sheets attached in this conversation (shared columns only; never sent as rows). */
  analysisSheets: () => AnalysisSheet[];
  retry: () => Promise<void>;
  clear: () => void;
  page: string | null;
  /** 060: open the drawer with a request written in the box (not sent), e.g. from a step header. */
  compose: (text: string) => void;
  composed: { text: string; at: number } | null;
};

const CopilotCtx = createContext<Ctx | null>(null);
export const useCopilot = () => useContext(CopilotCtx);

/**
 * Feature 049b review: whether the Copilot is on for an event rarely changes, so the answer is
 * reused for 10 minutes per event instead of being asked on every page (≈0.4 s each).
 * Failures aren't kept.
 */
const availability = new Map<string, { at: number; on: Promise<boolean> }>();
const AVAILABILITY_TTL_MS = 10 * 60_000;
function copilotAvailable(eventId: string): Promise<boolean> {
  const hit = availability.get(eventId);
  if (hit && Date.now() - hit.at < AVAILABILITY_TTL_MS) return hit.on;
  const on = fetch(`/api/events/${eventId}/copilot`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { enabled?: boolean }) => j.enabled === true);
  availability.set(eventId, { at: Date.now(), on });
  on.catch(() => availability.delete(eventId));
  return on;
}

export function CopilotProvider({ eventId, children }: { eventId: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const page = pathname.split('/').filter(Boolean)[3] ?? null;
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ShownMessage[]>([]);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<CopilotFailure>(false);
  const [retryAfterMinutes, setRetryAfterMinutes] = useState<number | null>(null);
  const inflight = useRef<AbortController | null>(null);
  // 067b: parsed sheets from this conversation stay in browser memory for follow-up questions.
  const sheetsRef = useRef<AnalysisSheet[]>([]);
  // 067c: groups ticked off this conversation (memory only).
  const [sortDone, setSortDone] = useState<Set<string>>(() => new Set());
  const [proposalStatus, setProposalStatus] = useState<Record<string, ProposalView['status']>>({});
  useEffect(() => onDone((key) => setSortDone((d) => new Set(d).add(key))), []);
  const reportProposal = useCallback((id: string, status: ProposalView['status']) => setProposalStatus((m) => (m[id] === status ? m : { ...m, [id]: status })), []);

  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    sheetsRef.current = [];
    clearHandOffs();
    setSortDone(new Set());
    setProposalStatus({});
    setEnabled(false);
    copilotAvailable(eventId)
      .then((on) => !cancelled && setEnabled(on))
      .catch(() => !cancelled && setEnabled(false));
    return () => {
      cancelled = true;
      inflight.current?.abort();
    };
  }, [eventId]);

  const ask = useCallback(
    async (history: ShownMessage[]) => {
      inflight.current?.abort();
      const controller = new AbortController();
      inflight.current = controller;
      setPending(true);
      setFailed(false);
      setRetryAfterMinutes(null);
      // 067a: only the last question's attachments go with the request.
      const last = history[history.length - 1];
      const attachments = last?.role === 'user' && last.attachments?.length ? last.attachments : undefined;
      const blankedIds = last?.role === 'user' && last.blankedIds ? last.blankedIds : 0;
      try {
        const res = await fetch(`/api/events/${eventId}/copilot`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            // 067b: an answer that carried a plan goes back with it, so a follow-up can refine it.
            // 067c: a sort answer goes back with a "[sorted: …]" line (destinations only; the server strips it).
            messages: history.map(({ role, content, analysis, sort }) => ({
              role,
              content: analysis ? `${content}\n${planToHistoryLine(analysis.plan)}` : sort ? `${content}\n${sortHistoryLine(sortKeys(sort))}` : content,
            })),
            page,
            ...(attachments ? { attachments } : {}),
            ...(blankedIds ? { blankedIds } : {}),
            ...(sheetsRef.current.length ? { sheets: sheetsRef.current.map((s) => ({ name: s.catalog.name, tab: s.catalog.tab, rows: s.catalog.rows, fields: s.catalog.fields.map(({ name, type }) => ({ name, type })), withheld: s.catalog.withheld })) } : {}),
          }),
          signal: controller.signal,
        });
        if (res.status === 429) {
          // 054: the organisation's monthly limit is a different message from "busy".
          // 067a: the person's own limit says how long to wait.
          const j = (await res.json().catch(() => null)) as { error?: string; retryAfterMinutes?: number } | null;
          if (j?.error === 'copilot_user_limit') {
            setRetryAfterMinutes(typeof j.retryAfterMinutes === 'number' ? j.retryAfterMinutes : null);
            setFailed('user_limit');
            return;
          }
          setFailed(j?.error === 'copilot_limit' ? 'limit' : 'busy');
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const r = (await res.json()) as CopilotReply;
        setMessages((m) => [...m, { role: 'assistant', content: r.reply, links: r.links, isDraft: r.isDraft, tools: r.tools.map((t) => t.name), proposals: r.proposals, analysis: r.analysis, sort: r.sort }]);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setFailed('unavailable');
      } finally {
        if (inflight.current === controller) setPending(false);
      }
    },
    [eventId, page]
  );

  const send = useCallback(
    async (text: string, attachments?: Attachment[], sheets?: AnalysisSheet[], blankedIds?: number) => {
      const files = attachments?.length ? attachments : undefined;
      // A question with only attachments still needs words for the model.
      const content = text.trim() || (files ? 'I’ve attached a file. What did you receive?' : '');
      if (!content || pending) return;
      // A later sheet with the same name replaces the earlier one (only 3 are kept).
      for (const sh of sheets ?? []) sheetsRef.current = [...sheetsRef.current.filter((x) => x.catalog.name.toLowerCase() !== sh.catalog.name.toLowerCase()), sh].slice(-3);
      const next = [...messages, { role: 'user' as const, content, ...(files ? { attachments: files } : {}), ...(blankedIds ? { blankedIds } : {}) }];
      setMessages(next);
      await ask(next);
    },
    [messages, pending, ask]
  );

  const retry = useCallback(async () => {
    if (messages.length && messages[messages.length - 1].role === 'user') await ask(messages);
  }, [messages, ask]);

  const clear = useCallback(() => {
    inflight.current?.abort();
    setMessages([]);
    sheetsRef.current = [];
    clearHandOffs();
    setSortDone(new Set());
    setProposalStatus({});
    setFailed(false);
    setRetryAfterMinutes(null);
    setPending(false);
  }, []);

  const [composed, setComposed] = useState<{ text: string; at: number } | null>(null);
  const compose = useCallback((text: string) => {
    setComposed({ text, at: Date.now() });
    setOpen(true);
  }, []);

  const analysisSheets = useCallback(() => sheetsRef.current, []);
  const value = useMemo(
    () => ({ enabled, open, setOpen, messages, pending, failed, retryAfterMinutes, send, retry, clear, page, compose, composed, analysisSheets, sortDone, proposalStatus, reportProposal }),
    [enabled, open, messages, pending, failed, retryAfterMinutes, send, retry, clear, page, compose, composed, analysisSheets, sortDone, proposalStatus, reportProposal]
  );
  return <CopilotCtx.Provider value={value}>{children}</CopilotCtx.Provider>;
}
