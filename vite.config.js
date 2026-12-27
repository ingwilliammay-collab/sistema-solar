import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Use relative asset paths so the build works when hosted from a subfolder
  // (e.g. GitHub Pages) or opened from a static file server.
  base: './',
})
