import { cleanLineText, ContextChangeError, newContextId } from './changes';
import { isLineSection } from './sections';
import { positionAfter } from './positions';
import type { AiLine, ContextHistoryEntry, ContextLine, ContextProposal, ContextSnapshot, ContextSuggestion, NeverMentionEntry } from './types';

/*
 * The AI's changes to the context (A-009 › How lines change): a chat, a
 * task or the person's own AI over MCP sends proposals; code checks each
 * before anything is kept. This is the reference the backend follows, and
 * what the stand-in backend (dev/api.ts) and the local store use.
 *
 * Here, the never-mention check is only its first step (flagged: code's
 * term matching). On the backend a small model makes the final call on
 * each flagged line, and embeddings flag more; with no model here, a
 * flagged line is held back, as it would be if the model couldn't answer.
 * The checks that need a model (one statement, no personality claims,
 * sensitive categories only when stated) are the backend's too.
 */

export type ProposalOutcome =
  | { proposal: ContextProposal; result: 'kept'; lineId: string }
  | { proposal: ContextProposal; result: 'suggested'; suggestionId: string }
  | { proposal: ContextProposal; result: 'dropped'; reason: string };

/** Words, folded: lower case, no punctuation, simple plurals made singular. */
function words(text: string): string[] {
  return text
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

/**
 * The never-mention check's first step: the entries a line might be covered
 * by. An entry flags a line when all its words appear in the line, in order
 * or not ("my ex" flags "Moved out after a breakup with my ex").
 */
export function flagNeverMention(text: string, entries: readonly NeverMentionEntry[]): NeverMentionEntry[] {
  const have = new Set(words(text));
  return entries.filter((e) => {
    const want = words(e.text);
    return want.length > 0 && want.every((w) => have.has(w));
  });
}

const same = (a: string, b: string) => words(a).join(' ') === words(b).join(' ');

/**
 * Proposals applied in order, as one actor: each kept, turned into a
 * suggestion (when it's aimed at one of the person's lines), or dropped
 * with the reason (which is logged, and never retried with other wording).
 */
export function applyProposals(
  snapshot: ContextSnapshot,
  proposals: readonly ContextProposal[],
  { by, at = new Date().toISOString(), promptVersion, aiRunId }: { by: AiLine['writtenBy']; at?: string; promptVersion?: string; aiRunId?: string },
): { snapshot: ContextSnapshot; outcomes: ProposalOutcome[]; history: Omit<ContextHistoryEntry, 'id'>[] } {
  let current = snapshot;
  const outcomes: ProposalOutcome[] = [];
  const history: Omit<ContextHistoryEntry, 'id'>[] = [];
  const drop = (proposal: ContextProposal, reason: string) => outcomes.push({ proposal, result: 'dropped', reason });

  for (const p of proposals) {
    try {
      if (p.op === 'add') {
        if (!isLineSection(p.section)) {
          drop(p, 'Not a section lines go in.');
          continue;
        }
        const text = cleanLineText(p.text);
        if (p.evidence.length === 0) {
          drop(p, 'No evidence.');
          continue;
        }
        if (flagNeverMention(text, current.neverMention).length) {
          drop(p, 'Covered by a never-mention entry.');
          continue;
        }
        const projectId = p.projectId ?? null;
        if (current.lines.some((l) => l.section === p.section && l.projectId === projectId && same(l.text, text))) {
          drop(p, 'Already there.');
          continue;
        }
        const inSection = current.lines.filter((l) => l.section === p.section).sort((a, b) => (a.position < b.position ? -1 : 1));
        const added: AiLine = {
          id: newContextId('ctx'),
          author: 'ai',
          provenance: p.provenance,
          ...(p.provenance === 'inferred' ? { confidence: Math.min(1, Math.max(0, p.confidence ?? 0.5)) } : {}),
          writtenBy: by,
          section: p.section,
          text,
          position: positionAfter(inSection.at(-1)?.position ?? null),
          projectId,
          goalId: p.goalId ?? null,
          themeId: p.themeId ?? null,
          expiresAt: p.expiresAt ?? null,
          evidence: p.evidence,
          version: 1,
          ...(promptVersion ? { promptVersion } : {}),
          ...(aiRunId ? { aiRunId } : {}),
          createdAt: at,
          updatedAt: at,
        };
        current = { ...current, lines: [...current.lines, added] };
        history.push({ op: 'add', lineId: added.id, section: added.section, after: text, by, at });
        outcomes.push({ proposal: p, result: 'kept', lineId: added.id });
        continue;
      }

      const target = current.lines.find((l) => l.id === p.lineId);
      if (!target) {
        drop(p, 'No such line.');
        continue;
      }
      if (target.version !== p.baseVersion) {
        drop(p, 'The line changed since it was read.');
        continue;
      }
      const text = p.op === 'update' ? cleanLineText(p.text) : undefined;
      if (text !== undefined && flagNeverMention(text, current.neverMention).length) {
        drop(p, 'Covered by a never-mention entry.');
        continue;
      }
      if (target.author === 'person') {
        // Never changed by the AI: the person sees it, and decides.
        const suggestion: ContextSuggestion = {
          id: newContextId('sug'),
          lineId: target.id,
          op: p.op,
          ...(text !== undefined ? { text } : {}),
          evidence: p.op === 'update' ? p.evidence : [],
          by,
          at,
        };
        current = { ...current, suggestions: [...current.suggestions.filter((s) => s.lineId !== target.id), suggestion] };
        outcomes.push({ proposal: p, result: 'suggested', suggestionId: suggestion.id });
        continue;
      }
      if (p.op === 'remove') {
        current = { ...current, lines: current.lines.filter((l) => l.id !== target.id) };
        history.push({ op: 'remove', lineId: target.id, section: target.section, before: target.text, by, at });
      } else {
        const next: ContextLine = { ...target, text: text ?? target.text, evidence: p.evidence.length ? p.evidence : target.evidence, version: target.version + 1, updatedAt: at, ...(promptVersion ? { promptVersion } : {}), ...(aiRunId ? { aiRunId } : {}) };
        current = { ...current, lines: current.lines.map((l) => (l.id === target.id ? next : l)) };
        history.push({ op: 'update', lineId: target.id, section: target.section, before: target.text, after: next.text, by, at });
      }
      outcomes.push({ proposal: p, result: 'kept', lineId: target.id });
    } catch (e) {
      drop(p, e instanceof ContextChangeError ? e.message : 'Not valid.');
    }
  }
  return { snapshot: current, outcomes, history };
}

/** Lines a new never-mention entry covers (run when one is added: they're removed, as the AI's changes, A-009). */
export function coveredLines(snapshot: ContextSnapshot, entry: NeverMentionEntry): ContextLine[] {
  return snapshot.lines.filter((l) => l.author === 'ai' && flagNeverMention(l.text, [entry]).length > 0);
}
