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

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function stageData(s: ImportStage): ImportStageData {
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
  return {
    id: s.id,
    label: s.label,
    status: s.status,
    ...(meta ? { meta } : {}),
    ...(s.status === 'running' && counted ? { progress: Math.min(1, (s.done ?? 0) / s.total!) } : {}),
  };
}

/**
 * The card for an import on a plugin's page: the file being sent (with how
 * much has gone), or the job and its stages: under way, in, stopped before
 * the end ("Pick up"), or not brought in ("Send it again").
 */
export function toImportCard(job: ImportJob | undefined, sending: Sending | undefined): ImportCardData | null {
  if (sending && !sending.error) {
    const pct = sending.total ? Math.round((sending.loaded / sending.total) * 100) : 0;
    return {
      status: 'working',
      title: pct >= 100 ? 'Your file is sent' : 'Sending your file',
      text: pct >= 100 ? `${sending.name}. It starts in a moment.` : `${sending.name} · ${pct}%`,
      progress: sending.total ? sending.loaded / sending.total : 0,
      stages: [],
    };
  }
  if (sending?.error) {
    return { status: 'warning', title: 'The file wasn’t sent', text: sentence(sending.error), action: 'send', stages: [] };
  }
  if (!job) return null;
  const stages = job.stages.map(stageData);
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
      text: `${items}.${later.length ? ` ${later.length === 1 ? 'One step' : `${later.length} steps`} didn’t run.` : ''}`,
      stages,
      folded: true,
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
