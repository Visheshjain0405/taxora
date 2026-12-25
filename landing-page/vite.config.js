import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;

          // Keep the interactive WebGL stack in its own lazy-loadable cache group.
          // The scenes themselves are imported with React.lazy(), so this chunk is
          // not needed on devices that use the CSS fallback.
          if (
            id.includes('/three/') ||
            id.includes('/@react-three/fiber/') ||
            id.includes('/@react-three/drei/')
          ) {
            return 'three-renderer';
          }

          if (id.includes('/framer-motion/')) return 'motion-ui';
          if (id.includes('/gsap/') || id.includes('/lenis/')) return 'motion-scroll';
          if (id.includes('/lucide-react/')) return 'icons';
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router-dom/')) {
            return 'react-core';
          }

          return undefined;
        },
      },
    },
  },
});
