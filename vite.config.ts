import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative base so the built app works from android_asset (file://) in the APK
  base: './',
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

