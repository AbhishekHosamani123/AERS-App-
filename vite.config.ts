import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative base so the built app works from android_asset (file://) in the APK.
  // Vercel builds need an absolute base, otherwise opening or refreshing a nested
  // route (/journey/level/1) looks for the JS/CSS under /journey/level/assets/.
  base: process.env.VERCEL ? '/' : './',
  server: {
    watch: {
      ignored: [
        '**/.edge_cdp_profile/**',
        '**/*.png',
        '**/*.jpg',
        '**/*.tmp',
        '**/mso*',
        '**/~*',
        '**/*.mp4',
        '**/Video/**',
        '**/*.docx',
        '**/*.xlsx',
        '**/*.pdf',
      ],
    },
  },
})

