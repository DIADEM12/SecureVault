import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173, // Ensure this matches your localhost URL
    open: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5000', // Match your backend port
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/api/, '/api/users'), // Rewrite /api/login to /api/users/login
      },
    },
  },
});