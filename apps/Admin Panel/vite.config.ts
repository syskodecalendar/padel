import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Other workspaces use React 19. All admin dependencies must use the
  // admin's React 18 instance, including router, charts and translations.
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    host: true,
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
