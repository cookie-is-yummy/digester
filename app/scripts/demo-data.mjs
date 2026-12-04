#!/usr/bin/env node
/*
 * The demo accounts (src/demo/accounts/) for the real backend.
 *
 *   npm run demo:export [-- <out>]                 (default ../data/demo, gitignored)
 *     For each demo, in <out>/<handle>/:
 *       instagram-export.zip     its Instagram items as an account-data download in JSON
 *       youtube-takeout.zip      its YouTube items as a Takeout
 *       waiting-for-importers.json   the rest (Vimeo, TikTok, X, Twitch, articles, …): no importer yet
 *       app.json                 what the app keeps for it (projects, chats and turns, boards, context, rules, …)
 *     and <out>/people.json, the lines to add to the backend's people.json.
 *
 *   npm run demo:seed -- <demo id> [<backend> [<origin>]]
 *     Sends that demo's two exports to a running backend as an import (its own importer builds the library),
 *     then its records through the app's routes, as the app writes them. The backend must be serving the
 *     demo's handle (scripts/dev.sh <handle>). Defaults: http://127.0.0.1:8765, origin http://localhost:5173.
 *
 * The accounts are TypeScript: they're bundled with esbuild (Vite's own) into a temporary file first.
 */
import { build } from 'esbuild';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ACCOUNTS = join(APP, 'src/demo/accounts');

async function load() {
  const files = readdirSync(ACCOUNTS).filter((f) => f.endsWith('.ts'));
  const entry = [
    `export * from './src/demo/backendData';`,
    ...files.map((f, i) => `import * as a${i} from './src/demo/accounts/${f.replace(/\.ts$/, '')}';`),
    `export const modules = [${files.map((_, i) => `a${i}`).join(', ')}];`,
  ].join('\n');
  const dir = join(APP, 'node_modules/.cache/demo-data');
  mkdirSync(dir, { recursive: true });
  const outfile = join(dir, `bundle-${process.pid}.mjs`);
  await build({
    stdin: { contents: entry, resolveDir: APP, loader: 'ts', sourcefile: 'demo-entry.ts' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile,
    loader: { '.svg': 'dataurl', '.png': 'dataurl', '.css': 'empty' },
    define: { 'import.meta.env': '{}' },
    logLevel: 'error',
  });
  try {
    const mod = await import(pathToFileURL(outfile).href);
    const accounts = mod.modules.flatMap((m) => Object.values(m)).filter((v) => v && typeof v === 'object' && 'build' in v && 'id' in v && 'label' in v);
    return { lib: mod, accounts };
  } finally {
    rmSync(outfile, { force: true });
  }
}

function exportsOf(lib, data, now) {
  const out = [];
  const ig = lib.instagramExport(data, now);
  if (ig) out.push({ name: 'instagram-export.zip', bytes: lib.zip(ig) });
  const yt = lib.youtubeTakeout(data, now);
  if (yt) out.push({ name: 'youtube-takeout.zip', bytes: lib.zip(yt) });
  return out;
}

const [cmd, ...args] = process.argv.slice(2);
const { lib, accounts } = await load();

if (cmd === 'export') {
  const out = resolve(args[0] ?? join(APP, '../data/demo'));
  const people = {};
  for (const account of accounts) {
    const now = Date.now();
    const data = account.build();
    const dir = join(out, data.handle);
    mkdirSync(dir, { recursive: true });
    const files = exportsOf(lib, data, now);
    for (const f of files) writeFileSync(join(dir, f.name), f.bytes);
    const waiting = lib.waitingForImporters(data, now);
    writeFileSync(join(dir, 'waiting-for-importers.json'), JSON.stringify(waiting, null, 2));
    writeFileSync(join(dir, 'app.json'), JSON.stringify({ id: data.id, label: data.label, made: new Date(now).toISOString(), ...lib.appRecords(data) }, null, 2));
    people[data.handle] = { name: data.label, timezone: data.timezone };
    const counts = { ig: 0, yt: 0 };
    for (const i of data.library) {
      const p = lib.platformOf(i.url);
      if (p === 'instagram') counts.ig++;
      if (p === 'youtube') counts.yt++;
    }
    console.log(
      `${data.id} → ${dir}\n  ${data.library.length} items: ${counts.ig} Instagram, ${counts.yt} YouTube, ${waiting.length} waiting for importers\n` +
        `  ${data.workspace.projects.length} projects, ${data.workspace.chats.length} chats, ${Object.values(data.messages).flat().length} turns, ` +
        `${data.boards.length} boards, ${data.context.lines.length} context lines, ${data.rules.seed.length} rules`,
    );
  }
  writeFileSync(join(out, 'people.json'), JSON.stringify(people, null, 2));
  console.log(`\nAdd ${join(out, 'people.json')}'s lines to the backend's people.json; the import sets each one's library.`);
} else if (cmd === 'seed') {
  const [id, base = 'http://127.0.0.1:8765', origin = 'http://localhost:5173'] = args;
  const account = accounts.find((a) => a.id === id);
  if (!account) {
    console.error(`usage: npm run demo:seed -- <${accounts.map((a) => a.id).join('|')}> [backend] [origin]`);
    process.exit(2);
  }
  const now = Date.now();
  const data = account.build();
  console.log(`Seeding ${data.label} (handle ${data.handle}) into ${base}`);
  const status = await fetch(`${base.replace(/\/+$/, '')}/app/status`, { headers: { Origin: origin } }).catch(() => null);
  if (!status?.ok) {
    console.error(`No backend answers at ${base}/app/status. Start it as this demo first: scripts/dev.sh ${data.handle}`);
    process.exit(1);
  }
  const { ok, failed } = await lib.seedBackend(data, { base, origin, exports: exportsOf(lib, data, now) });
  console.log(`\n${ok} done, ${failed} refused.`);
  process.exit(failed ? 1 : 0);
} else {
  console.error('usage: node scripts/demo-data.mjs export [out] | seed <demo id> [backend] [origin]');
  process.exit(2);
}
