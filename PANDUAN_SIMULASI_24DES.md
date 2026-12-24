# Panduan Update 24 Desember — SIAP Simulasi & Contoh Output

## Apa yang baru

1. **SIAP Simulasi**: alamat publik untuk paparan, tanpa login.
   `https://tvrissdashboard-lab.github.io/SIAP-TVRISS/simulasi/`
   - Isinya sama dengan Mode Demo: alur **cuti** dan **produksi**, dan pengunjung bisa berganti peran.
   - Nama orang diganti **nama peran**, misalnya "Pegawai PNS", "Ketua Tim Teknik", "Unit Manager" dan "PPK".
   - Semua data hanya tersimpan di browser pengunjung. **Simulasi tidak terhubung ke Supabase**, jadi tidak ada data yang masuk ke database atau storage asli.
   - Kata sandi TTE di simulasi: `demo123`.
   - Tombol **Reset** mengembalikan data contoh ke awal. Tombol **Pilih simulasi** membawa pengunjung kembali ke halaman awal.
   - Menu Dashboard TVRI, Agenda & Prestasi, dan Mode Demo disembunyikan di simulasi. Cek bentrok Bezetting juga dimatikan, karena fitur itu butuh data asli.

2. **Contoh output**:
   `https://tvrissdashboard-lab.github.io/SIAP-TVRISS/simulasi/contoh-output/`
   - Halaman ini berisi arsip produksi PDF, surat cuti PDF, rekap Excel, contoh panel keuangan, dan tangkapan layar.
   - Ada juga tombol unduh `.zip`.
   - Isinya berasal dari folder `contoh-output/` di proyek. Kalau ingin mengganti isinya, cukup ganti file di folder itu lalu deploy ulang.

## Cara deploy (sama seperti biasa)

```
npm run deploy
```

Perintah `npm run build` sekarang membangun **dua** aplikasi sekaligus:
- aplikasi utama di `/SIAP-TVRISS/`
- simulasi di `/SIAP-TVRISS/simulasi/`, lalu menyalin `contoh-output/` ke dalamnya

Karena itu waktu build sekitar 2× lebih lama. Itu normal.

Kalau hanya ingin membangun aplikasi utama saja: `npm run build:siap`.
Untuk mencoba simulasi di komputer sendiri: `npm run dev:simulasi`, lalu buka `http://localhost:3001/SIAP-TVRISS/simulasi/`.

## Cek setelah deploy

1. Buka alamat simulasi. Halaman awal harus langsung tampil **tanpa form login**.
2. Klik **Mulai simulasi** pada Pengajuan Cuti. Bilah bawah harus bertuliskan "SIMULASI".
3. Buka link **Lihat contoh output sistem**. Semua gambar harus tampil, dan file .zip bisa diunduh.
4. Buka aplikasi utama `/SIAP-TVRISS/`. Login harus tetap seperti biasa.

## File yang berubah

- Baru: `src/lib/simulasi.ts`, `src/components/SimulasiView.tsx`, `scripts/salin-contoh-output.mjs`, `contoh-output/` (isi contoh)
- Diubah: `src/lib/demo.ts`, `src/lib/supabase.ts`, `src/lib/session.ts`, `src/lib/bezetting.ts`, `src/App.tsx`, `src/components/Sidebar.tsx`, `src/components/DemoBar.tsx`, `src/components/DemoView.tsx`, `vite.config.ts`, `package.json`
- Tidak ada SQL baru.

## Pengingat

- Jangan ikut commit `.env` atau `.env.local`. Cek `git status` dulu sebelum `git add -A`.
- **Script satpam (Apps Script) belum dipasang.** Pasang sebelum data keuangan/PNBP/PU masuk dashboard atau sebelum TV lobi ditayangkan.
