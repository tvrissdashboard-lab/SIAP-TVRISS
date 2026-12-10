import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/SIAP-TVRISS/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    // Satu-satunya potongan besar adalah pembuat PDF surat cuti (pdf-lib + fontkit),
    // yang hanya diunduh saat Admin membuat PDF — bukan saat aplikasi dibuka.
    chunkSizeWarningLimit: 1400,
    // Pustaka besar dipisah ke berkas tersendiri supaya bisa disimpan (cache)
    // browser dan tidak ikut diunduh ulang setiap kali aplikasi diperbarui.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
          ikon: ['lucide-react'],
          animasi: ['motion'],
        },
      },
    },
  },
});
