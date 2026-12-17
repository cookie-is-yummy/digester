import type { ImportJob, ImportStage, ImportStageStatus, ImportsSnapshot } from './types';

/* Imports as the backend sends them, checked: what can't be read is left out. */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

const STAGE_STATUSES: readonly ImportStageStatus[] = ['pending', 'running', 'done', 'failed', 'skipped', 'interrupted'];

function toStage(v: unknown): ImportStage | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const status = STAGE_STATUSES.includes(v.status as ImportStageStatus) ? (v.status as ImportStageStatus) : null;
  if (!id || !status) return null;
  const out: ImportStage = { id, label: str(v.label) ?? id, status };
  for (const key of ['done', 'total', 'estimateUsd', 'costUsd', 'seconds'] as const) {
    const n = num(v[key]);
    if (n !== undefined) out[key] = n;
  }
  const note = str(v.note);
  if (note) out.note = note;
  return out;
}

export function toImportJob(v: unknown): ImportJob | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const status = str(v.status);
  if (!id || !status) return null;
  const at = str(v.at);
  const cost = num(v.costUsd);
  const items = num(v.newItems);
  return {
    id,
    ...(at && !Number.isNaN(Date.parse(at)) ? { at } : {}),
    status,
    working: v.working === true,
    sources: Array.isArray(v.sources) ? v.sources.map(str).filter((s): s is string => s !== null) : [],
    stages: Array.isArray(v.stages) ? v.stages.map(toStage).filter((s): s is ImportStage => s !== null) : [],
    ...(cost !== undefined ? { costUsd: cost } : {}),
    ...(items !== undefined ? { newItems: items } : {}),
  };
}

export function toImportsSnapshot(v: unknown): ImportsSnapshot {
  if (!isObj(v) || !Array.isArray(v.imports)) throw new Error('The server’s answer couldn’t be read.');
  return {
    imports: v.imports.map(toImportJob).filter((j): j is ImportJob => j !== null),
    waiting: num(v.waiting) ?? 0,
  };
}
