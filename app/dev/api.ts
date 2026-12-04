import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { createLocalChatMessagesStore, readStoredTurns } from '../src/chat/messages';
import { CHAT_TURNS_SEED } from '../src/mock/chatTurns';
import { CONTEXT_SEED } from '../src/mock/context';
import { createLocalContextStore } from '../src/context/stores';
import type { ContextChange, ContextProposal } from '../src/context/types';
import { RULE_RUNS, RULE_TEMPLATES, RULES_SEED, mockRunOutcome } from '../src/mock/rules';
import { WORKSPACE_SEED } from '../src/mock/workspace';
import { createLocalRulesStore } from '../src/rules/stores';
import { projectEntries, ruleEntries, sessionEntries, turnsText } from '../src/search/entries';
import { search } from '../src/search/match';
import { isRemoteKind, type RemoteSearchHit } from '../src/search/remote';
import type { KeyValueStorage } from '../src/storage';
import { createLocalWorkspaceStore } from '../src/workspace/stores';
import type { WorkspaceChange } from '../src/workspace/types';

/*
 * A stand-in backend for trying the app's HTTP stores end to end: the
 * projects section's endpoints and the search (README, "Backend"), answered by the same
 * local stores the app uses on its own, kept in a JSON file (and a folder of
 * context files) under app/.dev-data/, which git ignores. Start the app with
 * `npm run dev:api` (or build with `--mode api` and preview): .env.api
 * points the stores here.
 *
 * Dev only: it isn't part of the build, has no sign-in, and is not the
 * backend. The real one follows docs/03-data-contract.md once projects and
 * chats are in it.
 */

const DATA = join(process.cwd(), '.dev-data');
const FILES = join(DATA, 'files');

/** The local stores' storage, as one JSON file. */
function fileStorage(path: string): KeyValueStorage {
  let all: Record<string, string> = {};
  try {
    all = JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>;
  } catch {
    // Nothing kept yet.
  }
  return {
    getItem: (key) => all[key] ?? null,
    setItem: (key, value) => {
      all[key] = value;
      mkdirSync(DATA, { recursive: true });
      writeFileSync(path, JSON.stringify(all));
    },
  };
}

const body = (req: IncomingMessage): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => parts.push(c));
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
const json = async (req: IncomingMessage): Promise<unknown> => {
  const raw = (await body(req)).toString('utf8');
  return raw ? JSON.parse(raw) : null;
};
const send = (res: ServerResponse, status: number, value?: unknown) => {
  res.statusCode = status;
  if (value === undefined) return res.end();
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(value));
};
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** A file's name on disk: the item id, made safe. */
const fileOf = (id: string) => join(FILES, id.replace(/[^\w-]/g, '_'));

function handler(): Connect.NextHandleFunction {
  const storage = fileStorage(join(DATA, 'store.json'));
  const workspace = createLocalWorkspaceStore({ key: 'workspace', seed: WORKSPACE_SEED, storage });
  const messages = createLocalChatMessagesStore({ key: 'messages', seed: CHAT_TURNS_SEED, storage });
  const rules = createLocalRulesStore({ key: 'rules', seed: RULES_SEED, runs: RULE_RUNS, templates: RULE_TEMPLATES, outcome: mockRunOutcome, storage });
  const context = createLocalContextStore({ key: 'context', seed: CONTEXT_SEED, storage });
  /** Changes already made, so one sent again isn't made twice. */
  const made = new Set<string>();

  type Route = [method: string, pattern: RegExp, run: (m: string[], req: IncomingMessage, res: ServerResponse, query: URLSearchParams) => Promise<unknown>];
  const routes: Route[] = [
    // Projects and chats.
    ['GET', /^\/workspace$/, () => workspace.load()],
    [
      'POST',
      /^\/workspace\/changes$/,
      async (_, req) => {
        const change = (await json(req)) as WorkspaceChange;
        if (made.has(change.changeId)) return workspace.load();
        const after = await workspace.apply(change);
        made.add(change.changeId);
        return after;
      },
    ],
    // Context files, kept whole.
    [
      'PUT',
      /^\/workspace\/context\/([^/]+)\/file$/,
      async ([id], req) => {
        mkdirSync(FILES, { recursive: true });
        writeFileSync(fileOf(id), await body(req));
        writeFileSync(`${fileOf(id)}.type`, req.headers['content-type'] ?? 'application/octet-stream');
        return null;
      },
    ],
    [
      'GET',
      /^\/workspace\/context\/([^/]+)\/file$/,
      async ([id], _, res) => {
        if (!existsSync(fileOf(id))) return send(res, 404, { error: 'No such file.' });
        res.setHeader('Content-Type', readFileSync(`${fileOf(id)}.type`, 'utf8'));
        res.end(readFileSync(fileOf(id)));
      },
    ],
    [
      'DELETE',
      /^\/workspace\/context\/([^/]+)\/file$/,
      async ([id]) => {
        rmSync(fileOf(id), { force: true });
        rmSync(`${fileOf(id)}.type`, { force: true });
        return null;
      },
    ],
    // A chat's turns.
    ['GET', /^\/workspace\/chats\/([^/]+)\/turns$/, async ([id]) => ({ turns: await messages.load(id) })],
    [
      'PUT',
      /^\/workspace\/chats\/([^/]+)\/turns\/([^/]+)$/,
      async ([chatId, turnId], req, res) => {
        const [turn] = readStoredTurns([await json(req)]);
        if (!turn || turn.id !== turnId) return send(res, 400, { error: 'That isn’t a finished turn.' });
        await messages.save(chatId, turn);
        return null;
      },
    ],
    ['DELETE', /^\/workspace\/chats\/([^/]+)\/turns$/, async ([id]) => messages.remove([id]).then(() => null)],
    // Rules and scheduled tasks (rules/stores.ts, createHttpRulesStore).
    ['GET', /^\/rules$/, async () => ({ rules: await rules.listRules() })],
    ['GET', /^\/rule-templates$/, async () => ({ templates: await rules.listTemplates() })],
    ['POST', /^\/rules$/, async (_, req) => ({ rule: await rules.createRule((await json(req)) as Parameters<typeof rules.createRule>[0]) })],
    ['PATCH', /^\/rules\/([^/]+)$/, async ([id], req) => ({ rule: await rules.updateRule(id, (await json(req)) as Parameters<typeof rules.updateRule>[1]) })],
    ['POST', /^\/rules\/([^/]+)\/seen$/, async ([id]) => rules.markSeen(id).then(() => null)],
    ['POST', /^\/rules\/([^/]+)\/run$/, async ([id]) => ({ run: await rules.runNow(id) })],
    [
      'GET',
      /^\/rules\/([^/]+)\/runs$/,
      async ([id], _, __, q) => rules.listRuns(id, { cursor: q.get('cursor') ?? undefined, limit: Number(q.get('limit') ?? 20) }),
    ],
    ['POST', /^\/rules\/([^/]+)\/runs\/([^/]+)\/seen$/, async ([ruleId, runId]) => rules.markRunSeen(ruleId, runId).then(() => null)],
    [
      'POST',
      /^\/rules\/([^/]+)\/runs\/([^/]+)\/answer$/,
      async ([ruleId, runId], req) => {
        const { requestId, answer } = (await json(req)) as { requestId: string; answer: Parameters<typeof rules.answerRequest>[3] };
        return { run: await rules.answerRequest(ruleId, runId, requestId, answer) };
      },
    ],
    ['DELETE', /^\/rules\/([^/]+)\/allowed\/([^/]+)$/, async ([ruleId, allowedId]) => ({ rule: await rules.removeAllowed(ruleId, allowedId) })],
    // The personal context (context/stores.ts, createHttpContextStore).
    ['GET', /^\/context$/, () => context.load()],
    ['POST', /^\/context\/changes$/, async (_, req) => context.apply((await json(req)) as ContextChange)],
    ['GET', /^\/context\/history$/, async (_, __, ___, q) => context.history({ limit: Number(q.get('limit') ?? 50), before: q.get('before') ?? undefined })],
    ['GET', /^\/context\/backups$/, async () => ({ backups: await context.backups() })],
    ['POST', /^\/context\/backups\/([^/]+)\/restore$/, async ([id]) => context.restore(id)],
    // Not the app's: what a chat or task would send, to try the AI's side (propose.ts). Body: { by, proposals: [...] }.
    [
      'POST',
      /^\/context\/propose$/,
      async (_, req) => {
        const { by, proposals } = (await json(req)) as { by?: 'chat' | 'task' | 'mcp'; proposals: ContextProposal[] };
        return context.propose(proposals, by ?? 'chat');
      },
    ],
    // The search (search/remote.ts): the app's own matching, over every record and every chat's kept turns.
    [
      'GET',
      /^\/search$/,
      async (_, __, ___, q) => {
        const snapshot = await workspace.load();
        const texts = new Map<string, string>();
        for (const c of snapshot.chats) {
          const turns = await messages.load(c.id);
          if (turns.length) texts.set(c.id, turnsText(turns));
        }
        const names = new Map(snapshot.projects.map((p) => [p.id, p.name]));
        const entries = [...sessionEntries(snapshot, texts), ...projectEntries(snapshot), ...ruleEntries(await rules.listRules(), (id) => names.get(id))];
        const kind = q.get('kind') ?? '';
        const hits = search(entries, q.get('q') ?? '', isRemoteKind(kind) ? kind : 'all', Number(q.get('limit') ?? 60));
        return {
          hits: hits.map((h): RemoteSearchHit => ({ kind: h.entry.kind as RemoteSearchHit['kind'], id: h.entry.id, ...(h.snippet ? { snippet: h.snippet } : {}) })),
        };
      },
    ],
  ];

  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://dev');
    const route = routes.find(([method, pattern]) => method === req.method && pattern.test(url.pathname));
    if (!route) return next();
    const m = (route[1].exec(url.pathname) ?? []).slice(1).map(decodeURIComponent);
    route[2](m, req, res, url.searchParams).then(
      (value) => {
        if (res.writableEnded) return;
        if (value === null || value === undefined) send(res, 204);
        else send(res, 200, value);
      },
      (e: unknown) => send(res, 400, { error: reason(e) }),
    );
  };
}

/** Serves the stand-in backend under /api, in `vite` and `vite preview` (never in the build). */
export function devApi(): Plugin {
  return {
    name: 'sd-dev-api',
    configureServer(server) {
      server.middlewares.use('/api', handler());
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api', handler());
    },
  };
}
