import type { ImportCardData, ImportStageData } from '../components/plugins/types';
import type { Sending } from './useImports';
import type { ImportJob, ImportStage } from './types';

/** Why an import wasn't brought in, by its status (search-loop `refresh.py` IJ_WHY, which the stages' notes also use). */
const WHY: Record<string, string> = {
  refused: 'the file was not an export this can read',
  same: 'this export was already brought in',
  too_many: 'too many imports today',
  too_costly: 'it was over the cost cap for one import',
  over_budget: 'the budget had no room for it',
  failed: 'it didn’t finish',
  interrupted: 'the server stopped while it ran; it starts again by itself',
  deleted: 'you asked for your data to be deleted',
};

const sentence = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}${/[.!?]$/.test(s) ? '' : '.'}`;

/** "<1 s", "12 s", "3 min 5 s". */
export function duration(seconds: number): string {
  if (seconds < 1) return '<1 s';
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return s ? `${m} min ${s} s` : `${m} min`;
}

/** "$0.031", "$1.20". */
export const usd = (n: number) => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;

/** The stage's cost, once it has one, else what it's expected to cost: shown only with costs on (A-013 F19). */
function stageCost(s: ImportStage): string | undefined {
  if (s.costUsd !== undefined && s.costUsd > 0) return usd(s.costUsd);
  if (s.estimateUsd !== undefined && s.estimateUsd > 0 && (s.status === 'pending' || s.status === 'running')) return `est. ${usd(s.estimateUsd)}`;
  return undefined;
}

/** The backend's fixed words for stages that may not send video ids to Google (search-loop `importjob.py`). */
const NO_GOOGLE = 'no consent to Google';

export type ImportCardOptions = {
  /** Each stage's cost (or estimate) and the job's in all: for watching what an import costs. */
  costs?: boolean;
  /** Stages skipped for want of Google's OK can be allowed from the card (the store can ask: P-B8). */
  canAllow?: boolean;
};

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function stageData(s: ImportStage, costs: boolean): ImportStageData {
  const counted = s.total !== undefined && s.total > 0;
  const meta =
    s.status === 'running'
      ? counted
        ? `${(s.done ?? 0).toLocaleString('en-US')} of ${s.total!.toLocaleString('en-US')}`
        : s.seconds !== undefined
          ? duration(s.seconds)
          : undefined
      : s.status === 'done'
        ? s.seconds !== undefined
          ? duration(s.seconds)
          : undefined
        : s.status === 'skipped'
          ? `Skipped${s.note ? `: ${s.note}` : ''}`
          : s.status === 'failed'
            ? `Stopped${s.note ? `: ${s.note}` : ''}`
            : s.status === 'interrupted'
              ? `Cut off${s.note ? `: ${s.note}` : ''}`
              : undefined;
  const cost = costs ? stageCost(s) : undefined;
  const shown = [meta, cost].filter(Boolean).join(' · ');
  return {
    id: s.id,
    label: s.label,
    status: s.status,
    ...(shown ? { meta: shown } : {}),
    ...(s.status === 'running' && counted ? { progress: Math.min(1, (s.done ?? 0) / s.total!) } : {}),
  };
}

/**
 * The card for an import on a plugin's page: the file being sent (with how
 * much has gone), or the job and its stages: under way, in, stopped before
 * the end ("Pick up"), or not brought in ("Send it again").
 */
export function toImportCard(job: ImportJob | undefined, sending: Sending | undefined, { costs = false, canAllow = false }: ImportCardOptions = {}): ImportCardData | null {
  if (sending && !sending.error) {
    const pct = sending.total ? Math.round((sending.loaded / sending.total) * 100) : 0;
    const many = sending.files > 1;
    return {
      status: 'working',
      title: pct >= 100 ? (many ? 'Your files are sent' : 'Your file is sent') : many ? `Sending ${sending.file} of ${sending.files} files` : 'Sending your file',
      text: pct >= 100 ? `${many ? `${sending.files} parts` : sending.name}. It starts in a moment.` : `${sending.name} · ${pct}%`,
      progress: sending.total ? sending.loaded / sending.total : 0,
      stages: [],
    };
  }
  if (sending?.error) {
    return { status: 'warning', title: 'The file wasn’t sent', text: sentence(sending.error), action: 'send', stages: [] };
  }
  if (!job) return null;
  const stages = job.stages.map((s) => stageData(s, costs));
  const spent = costs && job.costUsd !== undefined ? ` ${usd(job.costUsd)} in all.` : '';
  // Stages that wait on the person's OK to send video ids to Google, once the job has stopped moving.
  const ask =
    canAllow && !job.working && job.status === 'done' && job.stages.some((s) => s.status === 'skipped' && s.note === NO_GOOGLE)
      ? {
          text: 'Titles, lengths and what each video is about come from YouTube itself, which needs your OK to send it the ids of the videos you watched. Nothing else is sent.',
          label: 'Allow and run them',
        }
      : undefined;
  const cut = job.stages.some((s) => s.status === 'interrupted');
  const later = job.stages.filter((s) => s.status === 'skipped' || s.status === 'failed');
  if (job.status === 'running') {
    const now = job.stages.find((s) => s.status === 'running');
    return { status: 'working', title: 'Bringing in your export', text: now ? `${now.label}…` : 'It has started.', stages };
  }
  if (job.status === 'done' && cut && !job.working) {
    return {
      status: 'warning',
      title: 'Stopped before the end',
      text: 'What came in is searchable. The server stopped before the last steps: pick them up to finish.',
      action: 'resume',
      stages,
    };
  }
  if (job.status === 'done') {
    const items = job.newItems !== undefined ? `${job.newItems.toLocaleString('en-US')} new item${job.newItems === 1 ? '' : 's'}` : 'It’s in';
    if (job.working) {
      const now = job.stages.find((s) => s.status === 'running' || s.status === 'pending');
      return { status: 'working', title: 'Your export is in', text: `${items}, searchable now. ${now ? `Still: ${now.label.toLowerCase()}.` : ''}`.trim(), stages };
    }
    return {
      status: 'done',
      title: job.at ? `Brought in on ${day(job.at)}` : 'Brought in',
      text: `${items}.${later.length ? ` ${later.length === 1 ? 'One step' : `${later.length} steps`} didn’t run.` : ''}${spent}`,
      stages,
      folded: true,
      ...(ask ? { ask } : {}),
    };
  }
  const failed = job.stages.find((s) => s.status === 'failed' && s.note);
  return {
    status: 'warning',
    title: 'This export wasn’t brought in',
    text: sentence(failed?.note ?? WHY[job.status] ?? WHY.failed),
    action: 'send',
    // The stages up to where it stopped: the ones it never reached only repeat the reason.
    stages: stages.filter((s) => s.status !== 'skipped'),
    folded: true,
  };
}

/**
 * Every import of a plugin's files as its cards, newest first: the file being sent (or why it wasn't), then each job.
 * Only the newest can be picked up or asked to run what waited (the server does both on its last import); a job
 * still moving can be read again at once (`refreshable`).
 */
export function toImportCards(jobs: ImportJob[], sending: Sending | undefined, options: ImportCardOptions = {}): ImportCardData[] {
  const cards: ImportCardData[] = [];
  const sent = sending ? toImportCard(undefined, sending, options) : null;
  if (sent) cards.push({ ...sent, id: 'sending' });
  jobs.forEach((job, i) => {
    const card = toImportCard(job, undefined, options);
    if (!card) return;
    const newest = i === 0 && !sent;
    const { ask, action, ...rest } = card;
    cards.push({
      ...rest,
      id: job.id,
      ...(newest && ask ? { ask } : {}),
      ...(action === 'send' || newest ? (action ? { action } : {}) : {}),
      ...(job.status === 'running' || job.working ? { refreshable: true } : {}),
    });
  });
  return cards;
}
