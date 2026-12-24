import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// `vite build --mode simulasi` -> SIAP Simulasi di /SIAP-TVRISS/simulasi/ (tanpa Supabase, tanpa login)
export default defineConfig(({ mode }) => ({
  base: mode === 'simulasi' ? '/SIAP-TVRISS/simulasi/' : '/SIAP-TVRISS/',
  define: mode === 'simulasi'
    ? {
        'import.meta.env.VITE_SIMULASI': JSON.stringify('1'),
        // alamat & kunci palsu: versi simulasi tidak mungkin tersambung ke database asli
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://simulasi.invalid'),
        'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('simulasi'),
      }
    : { 'import.meta.env.VITE_SIMULASI': JSON.stringify('0') },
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
}));
