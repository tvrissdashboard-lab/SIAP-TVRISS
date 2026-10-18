// ============================================================================
// LOGBOOK HARIAN — Aturan tanggal & batas waktu (cutoff jam 01:00 dini hari)
// ============================================================================
// Aturan:
//   - Pegawai hanya boleh isi/edit logbook untuk tanggal D selama:
//         now < (tanggal D + 1 hari) jam 01:00
//   - Efeknya otomatis:
//       * Sepanjang hari D (00:00 D -- 23:59 D): tanggal D bisa diisi/diedit.
//       * Jam 00:00--00:59 di tanggal D+1: tanggal D MASIH bisa diisi/diedit
//         (skenario pegawai shift 16:00--00:00), sekaligus tanggal D+1 (hari
//         ini secara kalender) sudah mulai bisa diisi juga -> makanya di jam
//         ini pegawai punya 2 pilihan tanggal.
//       * Jam 01:00 D+1 dan seterusnya: tanggal D terkunci, cuma tanggal D+1
//         yang tersisa sebagai pilihan.
// ============================================================================

/** Format Date -> "YYYY-MM-DD" mengikuti waktu lokal browser (bukan UTC). */
export function formatDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Tanggal D+1 jam 01:00:00 lokal, sebagai batas waktu (cutoff) tanggal D. */
function getCutoffForDate(tanggal: string): Date {
  const [y, m, d] = tanggal.split('-').map(Number);
  const cutoff = new Date(y, m - 1, d + 1, 1, 0, 0, 0);
  return cutoff;
}

/** Apakah tanggal D masih boleh diisi/diedit pada waktu `now`? */
export function isLogbookDateEditable(tanggal: string, now: Date = new Date()): boolean {
  return now < getCutoffForDate(tanggal);
}

/**
 * Daftar tanggal yang boleh dipilih pegawai untuk mengisi logbook saat ini,
 * urut dari yang terbaru. Normalnya cuma [hari ini]. Antara jam 00:00-00:59
 * bisa jadi [hari ini, kemarin] karena kemarin belum lewat cutoff jam 01:00.
 */
export function getSelectableLogbookDates(now: Date = new Date()): string[] {
  const today = formatDateLocal(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(now.getDate() - 1);
  const yesterday = formatDateLocal(yesterdayDate);

  const candidates = [today, yesterday];
  return candidates.filter(tgl => isLogbookDateEditable(tgl, now));
}

/** Total durasi (menit) dari sekumpulan kegiatan, untuk indikator "sudah berapa jam". */
export function totalDurationMinutes(items: { jamMulai: string; jamSelesai: string }[]): number {
  return items.reduce((sum, item) => {
    const [h1, m1] = item.jamMulai.split(':').map(Number);
    const [h2, m2] = item.jamSelesai.split(':').map(Number);
    let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (diff < 0) diff += 24 * 60; // jaga-jaga kalau lewat tengah malam
    return sum + diff;
  }, 0);
}

export function formatDurationLabel(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} menit`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} menit`;
}
