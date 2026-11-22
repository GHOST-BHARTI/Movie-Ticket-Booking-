import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api and the Socket.io connection are forwarded to the Express server,
// so the browser talks to one origin and no CORS setup is needed in dev.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
