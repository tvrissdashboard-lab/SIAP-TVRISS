/******************************************************************************
 * SATPAM DASHBOARD SIAP — penjaga data Apps Script (Des 2026)
 * ---------------------------------------------------------------------------
 * Tujuan: data dashboard (SDM, KMB, BMN, Keuangan, Transmisi, Bezetting) hanya
 * keluar untuk yang BERHAK:
 *   • pegawai yang sedang login di SIAP   (parameter siap_token), atau
 *   • layar TV yang memakai Kode Layar sah (parameter layar).
 * Sah/tidaknya ditanyakan ke Supabase (fungsi siap_dashboard_izin, SQL 025).
 * Data tetap di spreadsheet seperti biasa — Supabase hanya dipakai untuk cek izin.
 *
 * CARA PASANG (lakukan di KEDUA project Apps Script: Dashboard & Bezetting)
 *   1. Buka project Apps Script → file Code.gs.
 *   2. Cari  function doGet(e)  lalu GANTI NAMANYA menjadi  function doGetAsli(e)
 *      (isi fungsinya jangan diubah).
 *   3. Buat file baru (ikon + → Script) bernama  Satpam , tempel SELURUH isi file ini.
 *   4. Isi SUPABASE_URL dan ANON_KEY di bawah (sama dengan isi .env SIAP:
 *      VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY). ANON_KEY memang kunci publik.
 *   5. Biarkan MODE = 'UJI' → Deploy → Manage deployments → ✏️ Edit → Version: New → Deploy.
 *      (Pakai "Edit" pada deployment yang sudah ada supaya URL /exec TIDAK berubah.)
 *   6. Pakai dashboard seperti biasa 1–2 hari. Buka menu Executions di Apps Script:
 *      kalau tidak ada log "[SATPAM] AKAN DITOLAK" dari pemakaian normal, lanjut langkah 7.
 *   7. Ubah MODE = 'AKTIF' → Deploy lagi (Edit → New version). Selesai.
 *
 * MODE
 *   'MATI'  : satpam tidak bekerja (seperti sebelumnya).
 *   'UJI'   : semua permintaan tetap dilayani, tapi yang tidak berhak DICATAT di log.
 *   'AKTIF' : yang tidak berhak DITOLAK ({"ok":false,"error":"UNAUTHORIZED"}).
 ******************************************************************************/

const SIAP_SATPAM = {
  MODE: 'UJI',
  SUPABASE_URL: 'https://ISI-PROJECT-ANDA.supabase.co',
  ANON_KEY: 'ISI_ANON_KEY_SUPABASE',
  CACHE_DETIK: 600,          // hasil cek izin disimpan 10 menit supaya dashboard tetap cepat
};

function doGet(e) {
  const izin = siapCekIzin_(e);
  if (!izin.ok) {
    if (SIAP_SATPAM.MODE === 'AKTIF') {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'UNAUTHORIZED' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (SIAP_SATPAM.MODE === 'UJI') {
      const p = (e && e.parameter) || {};
      console.warn('[SATPAM] AKAN DITOLAK (mode UJI): ' + izin.alasan + ' | action=' + (p.action || p.sheet || '-'));
    }
  }
  return doGetAsli(e);
}

function siapCekIzin_(e) {
  if (SIAP_SATPAM.MODE === 'MATI') return { ok: true };
  const p = (e && e.parameter) || {};
  const token = String(p.siap_token || '');
  const layar = String(p.layar || '');
  if (!token && !layar) return { ok: false, alasan: 'tanpa bukti izin (dibuka di luar SIAP)' };

  const cache = CacheService.getScriptCache();
  const kunci = 'izin_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token + '|' + layar));
  const tersimpan = cache.get(kunci);
  if (tersimpan !== null) return { ok: tersimpan === '1', alasan: 'ditolak (cache)' };

  let ok = false;
  try {
    const res = UrlFetchApp.fetch(SIAP_SATPAM.SUPABASE_URL + '/rest/v1/rpc/siap_dashboard_izin', {
      method: 'post',
      contentType: 'application/json',
      headers: { apikey: SIAP_SATPAM.ANON_KEY, Authorization: 'Bearer ' + (token || SIAP_SATPAM.ANON_KEY) },
      payload: JSON.stringify({ p_layar: layar || null }),
      muteHttpExceptions: true,
    });
    ok = res.getResponseCode() === 200 && res.getContentText().trim() === 'true';
  } catch (err) {
    // Supabase tidak bisa dihubungi: jangan simpan ke cache, coba lagi di permintaan berikutnya
    return { ok: false, alasan: 'gagal menghubungi Supabase: ' + err };
  }
  cache.put(kunci, ok ? '1' : '0', ok ? SIAP_SATPAM.CACHE_DETIK : 60);
  return { ok: ok, alasan: ok ? '' : 'sesi/kode layar tidak sah atau sudah habis' };
}

/** Jalankan manual dari editor (pilih fungsi ini → Run) untuk memastikan alamat & kunci Supabase benar. */
function siapUjiSatpam() {
  const tanpa = siapCekIzin_({ parameter: {} });
  const ngawur = siapCekIzin_({ parameter: { layar: 'kode-ngawur-kode-ngawur-123' } });
  Logger.log('Tanpa bukti izin  -> ' + JSON.stringify(tanpa) + '  (harus ok:false)');
  Logger.log('Kode layar ngawur -> ' + JSON.stringify(ngawur) + '  (harus ok:false, alasan BUKAN "gagal menghubungi")');
}
