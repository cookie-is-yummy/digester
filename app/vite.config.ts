import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin as PostcssPlugin } from 'postcss'; // Vite's own PostCSS

/**
 * Design px to rem, so the whole interface scales with the root font size
 * (`--sd-ui-scale` in tokens.css). CSS is written in the design's px; this
 * rewrites every length of 1px or more in a declaration as rem (16px = 1rem).
 * Hairlines under 1px, 1px borders, media queries and lengths written `Px`
 * stay as they are.
 */
function pxToRem(): PostcssPlugin {
  const PX = /(?<![\w.])(\d*\.?\d+)px\b/g; // a leading minus stays in front
  return {
    postcssPlugin: 'sd-px-to-rem',
    Declaration(decl) {
      if (!decl.value.includes('px') || decl.value.includes('url(')) return;
      decl.value = decl.value.replace(PX, (match, n: string) => {
        const px = parseFloat(n);
        return px <= 1 ? match : `${+(px / 16).toFixed(5)}rem`;
      });
    },
  };
}

export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [pxToRem()] } },
  // Relative asset paths so the built playground works from any folder.
  base: './',
  build: {
    rollupOptions: {
      // Two preview pages: the home screen and the chat components.
      input: {
        main: new URL('./index.html', import.meta.url).pathname,
        chat: new URL('./chat.html', import.meta.url).pathname,
      },
    },
  },
});
