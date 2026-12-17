// What the app's CSS actually uses, for the design system page (Settings › Developer › Design system).
// Reads every .css file under src/ and writes src/designSystem/inventory.json: each font size, weight, family and
// text colour with the rules that set it, the button and dropdown classes and where they are used, and any
// --sd- token that is read but never defined.
//   npm run design:audit           write the inventory
//   npm run design:audit -- --check  fail if it is out of date, or if a token is read but never defined
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');
const OUT = join(SRC, 'designSystem', 'inventory.json');

const walk = (dir, ext) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path, ext) : ext.some((e) => name.endsWith(e)) ? [path] : [];
  });

const allCss = walk(SRC, ['.css']).sort();
// The design system's own pieces and its page are the proposal, not what the app uses now: they are left out of
// the counts, but their tokens are still checked.
const SYSTEM = ['styles/system.css', 'components/designSystem/'];
const cssFiles = allCss.filter((f) => !SYSTEM.some((s) => f.includes(s)));
const codeFiles = walk(SRC, ['.tsx', '.ts'])
  .filter((f) => !f.includes('/designSystem/'))
  .sort();
const rel = (f) => relative(ROOT, f);

/** Each rule's selector and declarations, nested @media and @supports included (their own selector is skipped). */
function rules(css) {
  const out = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const stack = [];
  let buf = '';
  for (const ch of text) {
    if (ch === '{') {
      stack.push({ selector: buf.trim(), decls: [] });
      buf = '';
    } else if (ch === '}') {
      const top = stack.pop();
      if (top && buf.trim()) top.decls.push(buf.trim());
      if (top && !top.selector.startsWith('@')) out.push(top);
      buf = '';
    } else if (ch === ';') {
      if (stack.length) stack[stack.length - 1].decls.push(buf.trim());
      buf = '';
    } else buf += ch;
  }
  return out.map((r) => ({
    selector: r.selector.replace(/\s+/g, ' '),
    decls: r.decls.map((d) => {
      const i = d.indexOf(':');
      return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
    }),
  }));
}

// Tokens: what :root defines (light), so a size or colour given as a token can be read as a value.
const tokensCss = readFileSync(join(SRC, 'styles', 'tokens.css'), 'utf8');
const rootTokens = new Map();
for (const r of rules(tokensCss)) if (r.selector === ':root') for (const [k, v] of r.decls) if (k.startsWith('--')) rootTokens.set(k, v);

const defined = new Set();
const read = new Map(); // token -> files
const fontSizes = new Map();
const weights = new Map();
const families = new Map();
const colours = new Map();
const add = (map, key, use) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(use);
};

/** A size in the design's px, if it can be read: 12.2px, 13Px, or a token that is one. */
function px(value) {
  const tok = value.match(/^var\((--sd-[a-z0-9-]+)\)$/);
  if (tok && rootTokens.has(tok[1])) return px(rootTokens.get(tok[1]));
  const m = value.match(/^(\d+(?:\.\d+)?)px$/i);
  return m ? Number(m[1]) : null;
}

// A file marked `/* sd-scale: --sd-chrome-scale */` is drawn at that scale (vite.config.ts): its sizes are
// read here as they show, so sizes from every file can be compared.
const chromeScale = Number(rootTokens.get('--sd-chrome-scale') ?? 1);
const scaleOf = (css) => (/\/\*\s*sd-scale:\s*--sd-chrome-scale\s*\*\//.test(css) ? chromeScale : 1);
const round = (n) => Math.round(n * 100) / 100;

for (const file of allCss) {
  const css = readFileSync(file, 'utf8');
  for (const m of css.matchAll(/(--sd-[a-z0-9-]+)\s*:/g)) defined.add(m[1]);
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/var\((--sd-[a-z0-9-]+)/g)) add(read, m[1], rel(file));
}
for (const file of cssFiles) {
  const css = readFileSync(file, 'utf8');
  const scale = scaleOf(css);
  for (const { selector, decls } of rules(css)) {
    const use = scale === 1 ? { file: rel(file), selector } : { file: rel(file), selector, scaled: scale };
    for (const [prop, value] of decls) {
      if (prop === 'font-size') {
        // A token's value is not scaled by the file that reads it; a length written `Px` is never scaled.
        const size = px(value);
        const fixed = /^var\(/.test(value) || /Px$/.test(value);
        add(fontSizes, size === null ? value : String(round(fixed ? size : size * scale)), fixed ? { file: rel(file), selector } : use);
      } else if (prop === 'font-weight') add(weights, value, use);
      else if (prop === 'font-family') add(families, value, use);
      else if (prop === 'color') add(colours, value, use);
    }
  }
}
// Tokens set or read from code (style={{ '--sd-…': … }}, getPropertyValue)
const code = codeFiles.map((f) => [f, readFileSync(f, 'utf8')]);
for (const [, text] of code) for (const m of text.matchAll(/['"](--sd-[a-z0-9-]+)['"]\s*[:\],)]/g)) defined.add(m[1]);
for (const [f, text] of code) for (const m of text.matchAll(/var\((--sd-[a-z0-9-]+)/g)) add(read, m[1], rel(f));

const unknownTokens = [...read.keys()]
  .filter((t) => !defined.has(t))
  .sort()
  .map((token) => ({ token, files: [...new Set(read.get(token))].sort() }));

/** The class names a rule's selector starts with: `.sd-rule-btn--strong:hover` -> sd-rule-btn--strong. */
const baseClass = (selector) => selector.match(/^\.([a-zA-Z0-9_-]+)/)?.[1] ?? null;
const usedIn = (cls) => code.filter(([, text]) => text.includes(cls)).map(([f]) => rel(f));

function classes(test) {
  const found = new Map();
  for (const file of cssFiles)
    for (const { selector } of rules(readFileSync(file, 'utf8')))
      for (const part of selector.split(',')) {
        const cls = baseClass(part.trim());
        if (cls && test(cls) && !found.has(cls)) found.set(cls, rel(file));
      }
  return [...found]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([className, file]) => ({ className, file, usedIn: usedIn(className) }))
    .filter((c) => c.usedIn.length);
}

const list = (map, sortKey) =>
  [...map].map(([value, uses]) => ({ value, count: uses.length, uses })).sort(sortKey ?? ((a, b) => b.count - a.count || String(a.value).localeCompare(String(b.value))));

const inventory = {
  about:
    'Written by scripts/design-audit.mjs from src/**/*.css. Sizes are design px as they show: a file drawn at --sd-chrome-scale counts at that scale (`scaled` on its uses). The app shows every size x --sd-ui-scale.',
  chromeScale,
  cssFiles: cssFiles.length,
  fontSizes: list(fontSizes, (a, b) => (Number(a.value) || 999) - (Number(b.value) || 999)),
  weights: list(weights),
  families: list(families),
  textColours: list(colours),
  unknownTokens,
  buttons: classes((c) => /(^|[-_])(btn|button)([-_]|$)/.test(c) && !/__(dot|shortcut|label|icon)$/.test(c)),
  dropdowns: classes((c) => /(select|trigger|picker|dropdown)(--[a-z]+)?$/.test(c)),
};

const json = JSON.stringify(inventory, null, 1) + '\n';
if (process.argv.includes('--check')) {
  let fail = false;
  let current = '';
  try {
    current = readFileSync(OUT, 'utf8');
  } catch {}
  if (current !== json) {
    console.error('src/designSystem/inventory.json is out of date: run npm run design:audit');
    fail = true;
  }
  for (const { token, files } of unknownTokens) {
    console.error(`${token} is read but never defined (${files.join(', ')})`);
    fail = true;
  }
  process.exit(fail ? 1 : 0);
}
writeFileSync(OUT, json);
console.log(
  `${cssFiles.length} CSS files: ${inventory.fontSizes.length} font sizes, ${inventory.weights.length} weights, ${inventory.textColours.length} text colours, ` +
    `${inventory.buttons.length} button classes, ${inventory.dropdowns.length} dropdown classes, ${unknownTokens.length} unknown tokens`,
);
