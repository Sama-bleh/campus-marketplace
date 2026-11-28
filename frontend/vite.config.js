import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  // './' = load JS/CSS relative to index.html, so the site works inside the
  // S3 bucket folder: http://localhost:4566/campus-marketplace-web/index.html
  base: './',
  server: { port: 5173 }, // npm run dev stays on http://localhost:5173
})