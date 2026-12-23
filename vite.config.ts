import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        gallery: resolve(__dirname, 'gallery.html'),
        ephemeral: resolve(__dirname, 'ephemeral.html'),
        pink: resolve(__dirname, 'pink.html'),
        starlit: resolve(__dirname, 'starlit.html'),
      },
    },
  },
})
