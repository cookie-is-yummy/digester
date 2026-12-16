import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './dev/api';
import type { Plugin as PostcssPlugin } from 'postcss'; // Vite's own PostCSS

/**
 * Design px to rem, so the whole interface scales with the root font size
 * (`--sd-ui-scale` in tokens.css). CSS is written in the design's px; this
 * rewrites every length over 1px in a declaration as rem (16px = 1rem).
 * Hairlines, 1px borders, media queries and lengths written `Px` stay as they
 * are. A file that holds the comment `sd-scale: --some-var` is also
 * multiplied by that variable, so a part of the interface can be sized on its
 * own (the prompt box and top bar use `--sd-chrome-scale`).
 */
function pxToRem(): PostcssPlugin {
  const PX = /(?<![\w.])(-?)(\d*\.?\d+)px\b/g;
  return {
    postcssPlugin: 'sd-px-to-rem',
    Once(root) {
      let factor: string | null = null;
      root.walkComments((comment) => {
        const m = /^sd-scale:\s*(--[\w-]+)$/.exec(comment.text.trim());
        if (m) factor = m[1];
      });
      root.walkDecls((decl) => {
        if (!decl.value.includes('px') || decl.value.includes('url(')) return;
        decl.value = decl.value.replace(PX, (match, sign: string, n: string) => {
          const px = parseFloat(n);
          if (px <= 1) return match;
          const length = `${sign}${+(px / 16).toFixed(5)}rem`;
          return factor ? `calc(${length} * var(${factor}))` : length;
        });
      });
    },
  };
}

const page = (name: string) => new URL(`./${name}.html`, import.meta.url).pathname;

export default defineConfig(({ mode }) => ({
  // devApi: a stand-in backend under /api, for `npm run dev:api` (dev/api.ts).
  plugins: [react(), devApi()],
  css: { postcss: { plugins: [pxToRem()] } },
  // Relative asset paths so the built playground works from any folder.
  base: './',
  build: {
    // The desktop build (search-loop A-063): the app only, in its own folder, for a shell to load.
    outDir: mode === 'desktop' ? 'dist-desktop' : 'dist',
    rollupOptions: {
      // Preview pages: the home screen, the chat components, the self-feed components, the session history components.
      input: (mode === 'desktop' ? { main: page('index') } : { main: page('index'), chat: page('chat'), selffeed: page('selffeed'), history: page('history') }) as Record<string, string>,
    },
  },
}));
