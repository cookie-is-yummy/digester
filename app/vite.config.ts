import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
