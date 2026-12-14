/**
 * ============================================================================
 * SIAP TVRI Sumsel — Arsip Pengajuan Produksi ke Google Drive (T12)
 * ============================================================================
 * Skrip ini menerima PDF arsip dari SIAP lalu menyimpannya ke Google Drive
 * pemilik skrip, dengan susunan folder:
 *
 *   Arsip Produksi SIAP / 2026 / 12 - Desember / PRD-202612-0001_Nama_Acara.pdf
 *
 * Keamanan: sebelum menyimpan, skrip menanyakan ke Supabase (memakai token
 * login pengirim) apakah pengajuan itu benar ada, sudah SELESAI, dan boleh
 * dilihat oleh pengirim. Orang luar tanpa login SIAP tidak bisa mengirim file.
 *
 * CARA PASANG: lihat PANDUAN_PRODUKSI_TAHAP_C.md (Langkah 3).
 * ============================================================================
 */

// ---- ISI 2 BARIS INI (sama dengan isi file .env proyek SIAP) ---------------
var SUPABASE_URL = 'https://xxxxxxxx.supabase.co';        // VITE_SUPABASE_URL
var SUPABASE_ANON_KEY = 'eyJhbGciOi...';                   // VITE_SUPABASE_ANON_KEY (kunci publik)

// ---- Boleh diubah ----------------------------------------------------------
var NAMA_FOLDER_UTAMA = 'Arsip Produksi SIAP';
// true  = siapa pun yang punya link bisa membuka PDF (praktis untuk uji coba)
// false = hanya orang yang diberi akses ke folder (disarankan saat rilis)
var BAGIKAN_DENGAN_LINK = false;

var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function jawab(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function folderUtama() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('FOLDER_UTAMA_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* folder terhapus -> buat lagi */ }
  }
  var it = DriveApp.getFoldersByName(NAMA_FOLDER_UTAMA);
  var f = it.hasNext() ? it.next() : DriveApp.createFolder(NAMA_FOLDER_UTAMA);
  props.setProperty('FOLDER_UTAMA_ID', f.getId());
  return f;
}

function subFolder(induk, nama) {
  var it = induk.getFoldersByName(nama);
  return it.hasNext() ? it.next() : induk.createFolder(nama);
}

/** Tes koneksi dari menu Kelola Produksi -> Arsip Drive */
function doGet(e) {
  try {
    var f = folderUtama();
    return jawab({ ok: true, folder: f.getName(), pemilik: Session.getEffectiveUser().getEmail() });
  } catch (err) {
    return jawab({ ok: false, pesan: String(err) });
  }
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    if (d.aksi !== 'arsip') return jawab({ ok: false, pesan: 'Aksi tidak dikenal.' });
    if (!d.token || !d.id || !d.pdf) return jawab({ ok: false, pesan: 'Data tidak lengkap.' });

    // 1) Cek ke Supabase dengan token login pengirim
    var res = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/produksi_pengajuan?select=id,nomor,acara,status,tanggal_produksi&id=eq.' + encodeURIComponent(d.id), {
      method: 'get', muteHttpExceptions: true,
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + d.token }
    });
    if (res.getResponseCode() !== 200) return jawab({ ok: false, pesan: 'Login SIAP tidak sah atau sudah habis. Silakan login ulang.' });
    var rows = JSON.parse(res.getContentText());
    if (!rows.length) return jawab({ ok: false, pesan: 'Pengajuan tidak ditemukan atau Anda tidak berhak.' });
    var p = rows[0];
    if (p.status !== 'SELESAI') return jawab({ ok: false, pesan: 'Hanya pengajuan berstatus Selesai yang bisa diarsipkan.' });

    // 2) Tentukan folder tahun / bulan dari tanggal produksi pertama
    var tgl = (p.tanggal_produksi || []).slice().sort()[0] || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
    var th = tgl.substring(0, 4), bl = Number(tgl.substring(5, 7));
    var folder = subFolder(subFolder(folderUtama(), th), (bl < 10 ? '0' : '') + bl + ' - ' + BULAN[bl - 1]);

    // 3) Simpan PDF (file lama dengan nama sama dipindah ke tempat sampah)
    var nama = String(d.namaFile || (p.nomor + '.pdf')).replace(/[\\/:*?"<>|]/g, '_');
    var lama = folder.getFilesByName(nama);
    while (lama.hasNext()) lama.next().setTrashed(true);
    var blob = Utilities.newBlob(Utilities.base64Decode(d.pdf), 'application/pdf', nama);
    var file = folder.createFile(blob);
    file.setDescription('SIAP TVRI Sumsel · ' + p.nomor + ' · ' + p.acara);
    if (BAGIKAN_DENGAN_LINK) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return jawab({ ok: true, url: file.getUrl(), id: file.getId() });
  } catch (err) {
    return jawab({ ok: false, pesan: 'Apps Script error: ' + String(err) });
  }
}

/** Jalankan sekali dari editor (tombol Run) untuk memberi izin Drive & membuat folder. */
function izinkanSekali() {
  var f = folderUtama();
  Logger.log('Folder arsip: ' + f.getName() + ' — ' + f.getUrl());
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
}
