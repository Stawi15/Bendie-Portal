/**
 * Feature 036 — Copilot types and pure helpers shared by the server and the browser.
 * Nothing here talks to the provider or the database.
 */
import type { ProposalView } from './proposals';
import type { AnalysisPlan } from './analysis/plan';
import type { CheckedSort } from './sorter/check';
import type { DestinationKey } from './sorter/destinations';

export type CopilotRole = 'user' | 'assistant';
export type CopilotMessage = { role: CopilotRole; content: string };
/** A link the Copilot offers. Always built from tool results (an existing event page), never model text. */
export type CopilotLink = { label: string; href: string };
/** 059: `proposals` are changes waiting for the organiser's approval (shown as cards). */
/** 067b: `analysis` is a checked query plan for the browser to run (the reply is its intro). */
export type CopilotReply = {
  reply: string;
  links: CopilotLink[];
  tools: { name: string; ok: boolean }[];
  isDraft: boolean;
  proposals?: ProposalView[];
  analysis?: { plan: AnalysisPlan; intro: string };
  sort?: SortPayload;
};

/**
 * 067c: a checked "Where this goes" answer for the browser to build into the card. Column
 * placements carry names only; items are values found in the shared text; approval-card groups
 * point at the proposals in the same reply.
 */
export type SortPayload = Omit<CheckedSort, 'proposalItems'> & {
  proposalIds: Partial<Record<'event_details' | 'speakers' | 'faqs', string>>;
  /** Approval-card destinations found in the text that this organiser can't propose. */
  cannot: DestinationKey[];
  /** ID-like numbers hidden from this turn's text (from the attachments route, echoed by the browser). */
  blankedIds: number;
  /** Whether this organiser may change the event's Studio content (speakers and agenda imports). */
  studioCanEdit: boolean;
};

export const MAX_HISTORY = 12;
export const MAX_MESSAGE_CHARS = 2000;
/** The model starts a draft with this line, so the drawer can label it and offer Copy. */
export const DRAFT_MARKER = 'DRAFT:';

/** Keeps the most recent messages (ending with the user's) and cuts very long ones. */
export function trimHistory(messages: CopilotMessage[]): CopilotMessage[] {
  const clean = messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({
      role: m.role,
      content: m.content.length > MAX_MESSAGE_CHARS ? `${m.content.slice(0, MAX_MESSAGE_CHARS)} …(cut)` : m.content,
    }));
  const recent = clean.slice(-MAX_HISTORY);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  return recent;
}

/** Splits a reply into its draft part (after the marker) when the model drafted text. */
export function splitDraft(reply: string): { isDraft: boolean; text: string } {
  const i = reply.indexOf(DRAFT_MARKER);
  if (i === -1) return { isDraft: false, text: reply.trim() };
  return { isDraft: true, text: reply.slice(i + DRAFT_MARKER.length).trim() };
}

// ─── Request kinds (used by the orchestrator's grounding rules) ────────────

/** Greetings and thanks need no data. */
export const SMALL_TALK = /^\s*(hi|hello|hey|thanks|thank you|thx|ok|okay|great|cool|bye)[\s!.]*$/i;
/** Asking for a draft: the one kind of answer allowed without looking anything up. */
export const DRAFT_REQUEST = /\b(draft|write|compose|reword|rephrase)\b/i;

/**
 * A draft that refers to something in the event (a person's name, a session, the agenda…)
 * must be based on looked-up data, not invented (review 036 #4). Two capitalised words in
 * a row (a name), quotes, or an event noun count as a reference.
 */
export function draftNeedsData(text: string): boolean {
  return (
    /\b[A-Z][a-z'’-]+\s+[A-Z][a-z'’-]+/.test(text.replace(/^\s*\S+/, '')) ||
    /["“”']/.test(text) ||
    /\b(speaker|speakers|session|sessions|keynote|panel|agenda|programme|schedule|venue|event'?s? (name|date|dates|location))\b/i.test(text)
  );
}

export const CHANGE_REQUEST = /\b(add|create|delete|remove|change|edit|update|rename|send|publish|cancel|move|upload|import|invite)\b/i;
