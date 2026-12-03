import { serverReason } from '../http';
import type { PluginsStore } from '../plugins/types';
import { toImportsSnapshot } from './records';
import type { ImportConsent, ImportJob, ImportStage, ImportsSnapshot, ImportsStore, UploadOptions } from './types';

/**
 * Imports on the backend (search-loop A-038):
 *
 * - `GET {url}/imports` answers with `{ "imports": [...], "waiting": n }`, newest first.
 * - `POST {url}/imports?name=<file name>` takes the file itself as the body
 *   and answers 202 with `{ "name": "…", "imports": [...] }`; 413 for a file
 *   over the server's limit.
 * - `POST {url}/imports/resume` answers 202 with `{ "imports": [...] }`, or
 *   409 when there's nothing to pick up.
 * - With `consent` (`VITE_IMPORTS_CONSENT=1`, not on the backend yet: P-B8),
 *   `POST {url}/imports/consent {"google": true}` answers 202 with
 *   `{ "imports": [...] }` and runs the stages that were skipped for want of it.
 * - A job as it moves comes as `{ "type": "import", "import": {...} }` on the
 *   plugins' events (`events`: the plugins store's `subscribe`, with
 *   `VITE_PLUGINS_LIVE=1`).
 *
 * The upload goes by XMLHttpRequest, the one way a browser says how much of
 * a request body has been sent: a Takeout can be gigabytes.
 */
export function createHttpImportsStore({
  url,
  headers,
  events,
  consent = false,
}: {
  url: string;
  headers?: Record<string, string>;
  events?: PluginsStore['subscribe'];
  /** The backend can be asked to allow what skipped stages need (P-B8). */
  consent?: boolean;
}): ImportsStore {
  const base = url.replace(/\/+$/, '');
  const send = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${base}${path}`, { ...init, headers: { Accept: 'application/json', ...headers } });
    if (!res.ok) throw new Error(await serverReason(res));
    return toImportsSnapshot(await res.json());
  };
  return {
    list: () => send('/imports'),
    resume: () => send('/imports/resume', { method: 'POST' }),
    ...(consent
      ? {
          consent: (what: ImportConsent) =>
            send('/imports/consent', {
              method: 'POST',
              body: JSON.stringify({ [what]: true }),
              headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
            }),
        }
      : {}),
    upload: (file, { onProgress, signal }: UploadOptions = {}) =>
      new Promise<ImportsSnapshot>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${base}/imports?name=${encodeURIComponent(file.name)}`);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.setRequestHeader('Accept', 'application/json');
        for (const [k, v] of Object.entries(headers ?? {})) xhr.setRequestHeader(k, v);
        xhr.upload.onprogress = (e) => onProgress?.(e.loaded, e.lengthComputable ? e.total : file.size);
        xhr.onload = () => {
          let body: unknown = null;
          try {
            body = JSON.parse(xhr.responseText);
          } catch {
            // Not JSON: the status says it.
          }
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(toImportsSnapshot(body));
            } catch (e) {
              reject(e instanceof Error ? e : new Error('The server’s answer couldn’t be read.'));
            }
            return;
          }
          const words = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : '';
          reject(new Error(words || `The server answered ${xhr.status}.`));
        };
        xhr.onerror = () => reject(new Error('The file couldn’t be sent. Check your connection and try again.'));
        xhr.onabort = () => reject(new DOMException('Stopped', 'AbortError'));
        signal?.addEventListener('abort', () => xhr.abort(), { once: true });
        xhr.send(file);
      }),
    subscribe: events
      ? (onImport, onResync) =>
          events((e) => {
            if (e.type === 'import') onImport(e.import);
            else if (e.type === 'resync') onResync?.();
          })
      : undefined,
  };
}

/* ---------- On this device ---------- */

/** The backend's stages, in order, with its labels (search-loop `importjob.py`). */
const STAGES: readonly [string, string][] = [
  ['upload', 'Receiving your file'],
  ['read', 'Reading the export'],
  ['vectors', 'Building the search'],
  ['switch', 'Switching to the new library'],
  ['video_info', 'Getting video details'],
  ['video_text', 'Reading what each video is about'],
  ['privacy', 'Checking for private topics'],
  ['themes', 'Finding your themes'],
  ['sessions', 'Estimating your sessions'],
];

/** What a stand-in stage does: steps of progress, or a skip with its fixed words. */
type Play = { steps?: number; skip?: string; costUsd?: number; fail?: string };

/** The backend's fixed words for a stage that may not send video ids to Google (search-loop `importjob.py`). */
const NO_GOOGLE = 'no consent to Google';

const plays = (source: string, google: boolean): Record<string, Play> => ({
  upload: {},
  read: { steps: 4 },
  vectors: { steps: 3, costUsd: 0.012 },
  switch: {},
  video_info: source !== 'youtube' ? { skip: 'no YouTube videos in this library' } : google ? { steps: 6 } : { skip: NO_GOOGLE },
  video_text: source !== 'youtube' ? { skip: 'no YouTube videos in this library' } : google ? { steps: 5, costUsd: 0.031 } : { skip: NO_GOOGLE },
  privacy: { steps: 3, costUsd: 0.004 },
  themes: { steps: 3, costUsd: 0.002 },
  sessions: { steps: 2 },
});

/**
 * Imports played through on this device, as the backend runs them: a file
 * sent from a plugin's page becomes a job whose stages move over about ten
 * seconds. A file that isn't a .zip or .json isn't an export: it's refused
 * at "Reading the export", as the backend would refuse it. YouTube's video
 * stages are skipped until Google is allowed (`consent`), as the backend's
 * are; allowing it runs them on the last import.
 */
export function createLocalImportsStore({ stepMs = 380, delayMs = 200 }: { stepMs?: number; delayMs?: number } = {}): ImportsStore {
  let jobs: ImportJob[] = [];
  let next = 1;
  let google = false;
  const listeners = new Set<(job: ImportJob) => void>();
  const snapshot = (): ImportsSnapshot => ({ imports: structuredClone(jobs.slice(0, 5)), waiting: 0 });
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const put = (job: ImportJob) => {
    jobs = [job, ...jobs.filter((j) => j.id !== job.id)];
    listeners.forEach((l) => l(structuredClone(job)));
  };

  const play = async (id: string, source: string, refused: boolean, again?: ImportJob) => {
    const script = plays(source, google);
    // Once more, on a job that's in: only the stages that were skipped for want of Google.
    const only = again ? new Set(again.stages.filter((s) => s.note === NO_GOOGLE).map((s) => s.id)) : null;
    let job: ImportJob = again
      ? { ...again, working: true, stages: again.stages.map((s) => (only!.has(s.id) ? { id: s.id, label: s.label, status: 'pending' } : s)) }
      : {
          id,
          at: new Date().toISOString(),
          status: 'running',
          working: true,
          sources: [source],
          stages: STAGES.map(([sid, label]) => ({
            id: sid,
            label,
            status: 'pending',
            // What it's expected to cost, until it has: a little over what it comes to.
            ...(script[sid].costUsd ? { estimateUsd: Math.round(script[sid].costUsd! * 1.3 * 1000) / 1000 } : {}),
          })),
        };
    const stage = (sid: string, change: Partial<ImportStage>) => {
      job = { ...job, stages: job.stages.map((s) => (s.id === sid ? { ...s, ...change } : s)) };
      put(job);
    };
    put(job);
    for (const [sid] of STAGES) {
      if (only && !only.has(sid)) continue;
      const p = script[sid];
      const t0 = Date.now();
      const secs = () => Math.round((Date.now() - t0) / 100) / 10;
      stage(sid, { status: 'running', ...(p.steps ? { done: 0, total: p.steps } : {}) });
      if (sid === 'read' && refused) {
        await wait(stepMs * 2);
        stage('read', { status: 'failed', note: 'the file was not an export this can read', seconds: secs() });
        job = {
          ...job,
          status: 'refused',
          working: false,
          stages: job.stages.map((s) => (s.status === 'pending' ? { ...s, status: 'skipped', note: 'the file was not an export this can read' } : s)),
        };
        put(job);
        return;
      }
      if (p.skip) {
        await wait(stepMs);
        stage(sid, { status: 'skipped', note: p.skip, seconds: secs() });
        continue;
      }
      for (let i = 1; i <= (p.steps ?? 1); i++) {
        await wait(stepMs);
        if (p.steps) stage(sid, { done: i, seconds: secs() });
      }
      stage(sid, { status: 'done', seconds: secs(), ...(p.costUsd ? { costUsd: p.costUsd } : {}) });
      if (sid === 'switch' && !again) {
        job = { ...job, status: 'done', newItems: 24 };
        put(job);
      }
    }
    const cost = job.stages.reduce((sum, s) => sum + (s.costUsd ?? 0), 0);
    job = { ...job, working: false, costUsd: Math.round(cost * 10_000) / 10_000 };
    put(job);
  };

  return {
    list: async () => {
      await wait(delayMs);
      return snapshot();
    },
    upload: async (file, { onProgress, signal, source = 'instagram', more = false }: UploadOptions = {}) => {
      // The file never leaves the device: its size is "sent" in a few steps.
      for (let i = 1; i <= 5; i++) {
        await wait(120);
        if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
        onProgress?.(Math.round((file.size * i) / 5), file.size);
      }
      const id = `i${next++}`;
      const refused = !/\.(zip|json)$/i.test(file.name);
      if (more) return snapshot();
      setTimeout(() => void play(id, /takeout|youtube/i.test(file.name) ? 'youtube' : source, refused), delayMs);
      return snapshot();
    },
    resume: async () => {
      await wait(delayMs);
      throw new Error('There is nothing to pick up: no finished import, or one is running.');
    },
    consent: async () => {
      await wait(delayMs);
      google = true;
      const last = jobs.find((j) => !j.working && j.stages.some((s) => s.note === NO_GOOGLE));
      if (last) setTimeout(() => void play(last.id, last.sources[0] ?? 'youtube', false, last), delayMs);
      return snapshot();
    },
    subscribe: (onImport) => {
      listeners.add(onImport);
      return () => listeners.delete(onImport);
    },
  };
}
