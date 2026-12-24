/**
 * SIAP SIMULASI — salinan SIAP khusus paparan/demonstrasi (alamat .../SIAP-TVRISS/simulasi/).
 * Dibangun dengan `vite build --mode simulasi`. Di mode ini:
 *  - TIDAK tersambung ke Supabase sama sekali (alamat & kunci diganti nilai palsu saat build),
 *  - tidak ada login: pengunjung langsung memilih Simulasi Cuti / Simulasi Produksi,
 *  - semua data tiruan disimpan di browser pengunjung (IndexedDB) dan bisa di-reset,
 *  - nama orang diganti nama peran (Unit Manager, Verifikator, ...).
 */
export const SIMULASI = import.meta.env.VITE_SIMULASI === '1';
