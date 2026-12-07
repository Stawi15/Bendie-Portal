'use client';

import type { ProposalView } from '@/lib/ai/proposals';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { CopilotLink, CopilotMessage, CopilotReply } from '@/lib/ai/shared';

/*
 * Feature 036 — Copilot state for one event (Studio 2.0 layout). Lives in the event
 * workspace, so the conversation survives moving between the event's pages; it is
 * cleared on reload. Asks the server whether the Copilot is on for this event.
 */

export type ShownMessage = CopilotMessage & { links?: CopilotLink[]; isDraft?: boolean; tools?: string[]; proposals?: ProposalView[] };

type Ctx = {
  enabled: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  messages: ShownMessage[];
  pending: boolean;
  failed: false | 'busy' | 'limit' | 'unavailable';
  send: (text: string) => Promise<void>;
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
  const [failed, setFailed] = useState<false | 'busy' | 'limit' | 'unavailable'>(false);
  const inflight = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMessages([]);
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
      try {
        const res = await fetch(`/api/events/${eventId}/copilot`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })), page }),
          signal: controller.signal,
        });
        if (res.status === 429) {
          // 054: the organisation's monthly limit is a different message from "busy".
          const j = (await res.json().catch(() => null)) as { error?: string } | null;
          setFailed(j?.error === 'copilot_limit' ? 'limit' : 'busy');
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const r = (await res.json()) as CopilotReply;
        setMessages((m) => [...m, { role: 'assistant', content: r.reply, links: r.links, isDraft: r.isDraft, tools: r.tools.map((t) => t.name), proposals: r.proposals }]);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setFailed('unavailable');
      } finally {
        if (inflight.current === controller) setPending(false);
      }
    },
    [eventId, page]
  );

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || pending) return;
      const next = [...messages, { role: 'user' as const, content }];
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
    setFailed(false);
    setPending(false);
  }, []);

  const [composed, setComposed] = useState<{ text: string; at: number } | null>(null);
  const compose = useCallback((text: string) => {
    setComposed({ text, at: Date.now() });
    setOpen(true);
  }, []);

  const value = useMemo(
    () => ({ enabled, open, setOpen, messages, pending, failed, send, retry, clear, page, compose, composed }),
    [enabled, open, messages, pending, failed, send, retry, clear, page, compose, composed]
  );
  return <CopilotCtx.Provider value={value}>{children}</CopilotCtx.Provider>;
}
