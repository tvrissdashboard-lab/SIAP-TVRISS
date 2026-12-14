/**
 * PDF Pengajuan Produksi (T4): dokumen 3a–3e dibuat dari data, lalu digabung dengan
 * berkas unggahan menjadi SATU PDF untuk diunggah ke SIMKEU.
 * Teks surat mengikuti contoh dokumen yang biasa dipakai TVRI Sumsel.
 */
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { FontSurat } from './cutiPdf';
import {
  PengajuanProduksi, PengisiAcara, Persetujuan, PeranTtd, Berkas, DataProduksi,
  rupiahSurat, hitungPph, diterima, terbilang, tglPanjang, daftarTanggal, tanggalAkhir, totalRealisasi,
  BarisRab, KelompokRab, KELOMPOK_RAB, jumlahBaris, totalRab, siaranOtomatis, barisRealisasi, templateRab
} from './produksi';

const W = 595.28, H = 841.89;
const X0 = 62, X1 = W - 56;
const HITAM = rgb(0, 0, 0);
const ABU = rgb(0.45, 0.45, 0.45);
const aman = (t: string) => (t || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E -ÿ]/g, '?');

const tipeDariPath = (p: string) => /\.pdf$/i.test(p) ? 'application/pdf' : /\.png$/i.test(p) ? 'image/png' : 'image/jpeg';

function dataUrlKeBytes(d: string): Uint8Array {
  const b64 = d.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export interface InputPdfProduksi {
  p: PengajuanProduksi;
  pengisi: PengisiAcara[];
  persetujuan: Persetujuan[];
  fonts?: FontSurat | null;
  logoBytes?: Uint8Array | null;
  /** true = sertakan berkas unggahan (Nodin, KAK, dst) */
  denganLampiran?: boolean;
  /** tandai "DRAF" bila tanda tangan belum lengkap */
  draf?: boolean;
}

export async function buatPdfProduksi(input: InputPdfProduksi): Promise<{ bytes: Uint8Array; peringatan: string[] }> {
  const { p, pengisi, persetujuan } = input;
  const peringatan: string[] = [];
  const doc = await PDFDocument.create();
  doc.setTitle(`Produksi ${p.nomor} - ${p.acara}`);

  // ---------------------------------------------------------------- font
  let f: PDFFont, fb: PDFFont, fauxBold = false, skala = 1;
  if (input.fonts) {
    try {
      doc.registerFontkit(fontkit);
      f = await doc.embedFont(input.fonts.regular, { subset: true });
      if (input.fonts.bold) fb = await doc.embedFont(input.fonts.bold, { subset: true }); else { fb = f; fauxBold = true; }
      skala = 0.92;
    } catch {
      f = await doc.embedFont(StandardFonts.Helvetica); fb = await doc.embedFont(StandardFonts.HelveticaBold);
      peringatan.push('Font khusus gagal dimuat, PDF memakai Helvetica.');
    }
  } else {
    f = await doc.embedFont(StandardFonts.Helvetica); fb = await doc.embedFont(StandardFonts.HelveticaBold);
  }

  const ttdPejabat = (peran: PeranTtd) => persetujuan.find(x => x.peran === peran)?.ttd || null;
  const Y = (top: number) => H - top;
  const lebar = (t: string, size: number, font: PDFFont = f) => font.widthOfTextAtSize(aman(t), size * skala) + (fauxBold && font === fb ? 0.3 : 0);
  const teks = (pg: PDFPage, t: string, x: number, top: number, size = 10, font: PDFFont = f, color = HITAM) => {
    pg.drawText(aman(t), { x, y: Y(top), size: size * skala, font, color });
    if (fauxBold && font === fb) pg.drawText(aman(t), { x: x + 0.3, y: Y(top), size: size * skala, font, color });
  };
  const tengah = (pg: PDFPage, t: string, cx: number, top: number, size = 10, font: PDFFont = f) => teks(pg, t, cx - lebar(t, size, font) / 2, top, size, font);
  const kanan = (pg: PDFPage, t: string, xr: number, top: number, size = 10, font: PDFFont = f) => teks(pg, t, xr - lebar(t, size, font), top, size, font);
  const garis = (pg: PDFPage, x1: number, t1: number, x2: number, t2: number, tebal = 0.6) =>
    pg.drawLine({ start: { x: x1, y: Y(t1) }, end: { x: x2, y: Y(t2) }, thickness: tebal, color: HITAM });
  const bungkus = (t: string, maxW: number, size: number, font: PDFFont = f): string[] => {
    const hasil: string[] = [];
    for (const par of aman(t).split('\n')) {
      let cur = '';
      for (const k of par.split(/\s+/).filter(Boolean)) {
        const coba = cur ? `${cur} ${k}` : k;
        if (lebar(coba, size, font) <= maxW) cur = coba; else { if (cur) hasil.push(cur); cur = k; }
      }
      hasil.push(cur);
    }
    return hasil;
  };
  const paragraf = (pg: PDFPage, t: string, x: number, top: number, maxW: number, size = 10, jarak = 14, font: PDFFont = f) => {
    const b = bungkus(t, maxW, size, font);
    b.forEach((ln, i) => teks(pg, ln, x, top + i * jarak, size, font));
    return top + b.length * jarak;
  };
  const gambar = async (pg: PDFPage, dataUrl: string | null | undefined, cx: number, top: number, w: number, h: number) => {
    if (!dataUrl) return;
    try {
      const img = dataUrl.startsWith('data:image/jp') ? await doc.embedJpg(dataUrlKeBytes(dataUrl)) : await doc.embedPng(dataUrlKeBytes(dataUrl));
      const sk = Math.min(w / img.width, h / img.height);
      pg.drawImage(img, { x: cx - (img.width * sk) / 2, y: Y(top + h) + (h - img.height * sk) / 2, width: img.width * sk, height: img.height * sk });
    } catch { peringatan.push('Satu tanda tangan tidak dapat dimuat ke PDF.'); }
  };
  /** Blok tanda tangan: judul (1–2 baris), ruang TTD, nama bergaris bawah, NIP */
  const blokTtd = async (pg: PDFPage, cx: number, top: number, judul: string[], nama: string, nip: string | null | undefined, ttd: string | null | undefined) => {
    judul.forEach((j, i) => tengah(pg, j, cx, top + i * 13, 10));
    const tTtd = top + judul.length * 13 - 4;
    await gambar(pg, ttd, cx, tTtd, 120, 46);
    const tNama = tTtd + 58;
    const n = aman(nama || '........................................');
    tengah(pg, n, cx, tNama, 10, fb);
    const w = lebar(n, 10, fb); garis(pg, cx - w / 2, tNama + 2, cx + w / 2, tNama + 2, 0.5);
    if (nip) tengah(pg, `NIP. ${nip}`, cx, tNama + 13, 9.5);
    return tNama + 18;
  };
  let logo: Awaited<ReturnType<typeof doc.embedJpg>> | null = null;
  if (input.logoBytes) { try { logo = await doc.embedJpg(input.logoBytes); } catch { logo = null; } }
  const halaman = () => {
    const pg = doc.addPage([W, H]);
    if (logo) { const lh = 46, lw = logo.width * (lh / logo.height); pg.drawImage(logo, { x: X0, y: Y(30 + lh), width: lw, height: lh }); }
    if (input.draf) teks(pg, 'DRAF - tanda tangan belum lengkap', X1 - lebar('DRAF - tanda tangan belum lengkap', 8), 22, 8, f, ABU);
    return pg;
  };
  const baris = (pg: PDFPage, no: string, label: string, isi: string, top: number, xLabel = X0 + 18, xTitik = X0 + 150, size = 10) => {
    if (no) teks(pg, no, X0, top, size);
    teks(pg, label, xLabel, top, size); teks(pg, ':', xTitik, top, size);
    return paragraf(pg, isi || '-', xTitik + 10, top, X1 - xTitik - 10, size, 14);
  };
  const lokasiTeks = p.lokasi || (p.lokasiJenis === 'STUDIO' ? 'Studio TVRI Sumsel' : '-');
  const siaranTeks = siaranOtomatis(p) || p.siaran || '-';
  const tglProd = daftarTanggal(p.tanggalProduksi);
  const katimJudul = p.katimJabatan || 'Ketua Tim';
  const pejabatKatim = () => ({ nama: p.katimNama || '', nip: p.katimNip, ttd: ttdPejabat('KATIM') });

  // ================================================================ RAB / REALISASI (format A–D, sesuai contoh TVRI Sumsel)
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const bulanProduksi = (() => {
    const set = [...new Set((p.tanggalProduksi || []).map(t => t.slice(0, 7)))].sort();
    return set.map(ym => `${BULAN[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`).join(', ') || '-';
  })();
  const halamanRab = async (judul: string, rows: BarisRab[], tanggal: string) => {
    const pg = doc.addPage([W, H]);
    if (input.draf) teks(pg, 'DRAF - tanda tangan belum lengkap', X1 - lebar('DRAF - tanda tangan belum lengkap', 8), 22, 8, f, ABU);
    tengah(pg, judul, W / 2, 70, 12);
    let t = 104;
    const xi = X0 + 40;
    const info = (l: string, v: string, xL: number, xV: number) => { teks(pg, l, xL, t, 10); teks(pg, ': ' + v, xV, t, 10); };
    info('Mata Acara', p.acara || '-', xi, xi + 200); t += 15;
    info('Tanggal', `${bulanProduksi} ${p.jenisProduksi === 'LIVE' ? 'Live' : 'Rekaman'}`, xi, xi + 200); t += 22;
    info('Lokasi', (p.lokasi || '-'), xi, xi + 200); t += 8;
    // kolom tabel
    const cKd = X0 - 18, cL = X0 + 26, cNo = cL, cKeg = cL + 22, cBiaya = cL + 262, cJml = cL + 372, cR = X1;
    const tinggi = 14;
    const garisBaris = (top: number) => garis(pg, cL, top, cR, top, 0.6);
    const vertikal = (t1: number, t2: number) => [cL, cKeg, cBiaya, cJml, cR].forEach(x => garis(pg, x, t1, x, t2, 0.6));
    const rp = (x: number, xr: number, top: number, n: number, bold = false) => {
      teks(pg, 'Rp', x + 4, top, 9.5, bold ? fb : f);
      kanan(pg, n ? Math.round(n).toLocaleString('id-ID') : '-', xr - 8, top, 9.5, bold ? fb : f);
    };
    const mulaiTabel = t;
    garisBaris(t);
    teks(pg, 'NO', cNo + 3, t + 10, 9.5); tengah(pg, 'KEGIATAN', (cKeg + cBiaya) / 2, t + 10, 9.5);
    tengah(pg, 'BIAYA', (cBiaya + cJml) / 2, t + 10, 9.5); teks(pg, 'JUMLAH', cJml + 4, t + 10, 9.5);
    t += tinggi; garisBaris(t);
    for (const kel of Object.keys(KELOMPOK_RAB) as KelompokRab[]) {
      const meta = KELOMPOK_RAB[kel];
      const isi = rows.filter(r => r.kelompok === kel);
      // baris judul kelompok
      const kodeSama = isi.length > 0 && isi.every(r => (r.kode || meta.kode) === (isi[0].kode || meta.kode)) ? (isi[0]?.kode || meta.kode) : meta.kode;
      if (kodeSama && kel !== 'C') teks(pg, kodeSama, cKd, t + 10, 9);
      tengah(pg, kel, cNo + 11, t + 10, 9.5); teks(pg, meta.judul, cKeg + 4, t + 10, 9.5);
      t += tinggi; garisBaris(t);
      isi.forEach((r, i) => {
        if (r.kode && (kel === 'C' || r.kode !== kodeSama)) teks(pg, r.kode, cKd, t + 10, 9);
        kanan(pg, String(i + 1), cNo + 18, t + 10, 9.5);
        const rinci = r.volume > 0 && r.harga > 0 ? ` ${r.volume} x @${Math.round(r.harga).toLocaleString('id-ID')}` : '';
        const ur = bungkus((r.uraian || '') + rinci, cBiaya - cKeg - 8, 9.5)[0] || '';
        teks(pg, ur, cKeg + 4, t + 10, 9.5);
        rp(cBiaya, cJml, t + 10, jumlahBaris(r));
        teks(pg, '-', cJml + 30, t + 10, 9.5);
        t += tinggi;
      });
      garisBaris(t);
      tengah(pg, 'JUMLAH', (cBiaya + cJml) / 2, t + 10, 9.5); rp(cJml, cR, t + 10, totalRab(rows, kel));
      t += tinggi; garisBaris(t);
    }
    teks(pg, 'JUMLAH SELURUH', cKeg + 4, t + 10, 9.5, fb); rp(cJml, cR, t + 10, totalRab(rows), true);
    t += tinggi; garisBaris(t);
    vertikal(mulaiTabel, t);
    // tanda tangan
    t += 6;
    teks(pg, 'Mengetahui', X0 + 10, t + 4, 10);
    teks(pg, `Palembang, ${tanggal}`, X0 + 300, t + 4, 10);
    const k = pejabatKatim();
    await blokTtd(pg, X0 + 90, t + 18, [katimJudul], k.nama, k.nip, k.ttd);
    const tAkhir = await blokTtd(pg, X0 + 360, t + 18, ['Produser'], p.produserNama || '', p.produserNip, ttdPejabat('PRODUSER'));
    await blokTtd(pg, W / 2, tAkhir + 22, [p.ppkJabatan || 'PPK-Program'], p.ppkNama || '', p.ppkNip, ttdPejabat('PPK'));
  };
  const rowsRab = p.rab.length ? p.rab : templateRab();
  await halamanRab('Rencana Anggaran Biaya', rowsRab, tglPanjang(p.nodinTanggal || p.tanggalSurat || p.createdAt?.slice(0, 10)));

  // ================================================================ 3a SURAT PENUNJUKAN (per pengisi)
  for (const g of pengisi) {
    const pg = halaman();
    tengah(pg, 'SURAT PENUNJUKAN PENGISI ACARA', W / 2, 108, 12, fb);
    let t = 140;
    teks(pg, 'Kepada YTH.,', X0, t); t += 15;
    teks(pg, g.nama, X0, t, 10, fb); t += 15;
    teks(pg, 'Di', X0, t); t += 15;
    teks(pg, g.alamat || 'Palembang', X0, t); t += 26;
    t = paragraf(pg, 'Dengan ini menunjuk Saudara/Saudari untuk mengisi acara siaran TVRI Sumatera Selatan yang pelaksanaan produksi akan dilakukan pada :', X0, t, X1 - X0) + 6;
    t = baris(pg, '1.', 'Mata Acara', p.acara, t);
    t = baris(pg, '2.', 'Durasi', p.durasi || '-', t);
    t = baris(pg, '3.', 'Lokasi', lokasiTeks, t);
    t = baris(pg, '4.', 'Tanggal Produksi', tglProd, t);
    t = baris(pg, '5.', 'Siaran', siaranTeks, t);
    t = baris(pg, '6.', 'Jumlah Honorarium', rupiahSurat(g.honor), t);
    t = baris(pg, '7.', 'Terbilang', terbilang(g.honor) + '.', t) + 10;
    teks(pg, 'Ketentuan:', X0, t, 10, fb); t += 15;
    const akhir = tglPanjang(tanggalAkhir(p));
    teks(pg, '1.', X0, t); t = paragraf(pg, `Surat penunjukan Pengisi Acara (${g.peran}) berlaku sejak tanggal dikeluarkan sampai dengan tanggal ${akhir}`, X0 + 18, t, X1 - X0 - 18);
    teks(pg, '2.', X0, t); t = paragraf(pg, `Apabila Pengisi Acara (${g.peran}) tidak dapat memenuhi atau menunda jadwal pelaksanaan produksi sebagaimana ditetapkan diatas dikenakan denda 0,5 % per hari atau maksimum 5 % dari jumlah honor`, X0 + 18, t, X1 - X0 - 18) + 16;
    kanan(pg, `Palembang, ${tglPanjang(p.tanggalSurat) || tglPanjang(new Date().toISOString())}`, X1, t); t += 20;
    const kiri = X0 + 95, kanX = X1 - 95;
    await blokTtd(pg, kiri, t, [g.peran], g.nama, null, g.ttd1);
    t = await blokTtd(pg, kanX, t, ['Produser'], p.produserNama || '', p.produserNip, ttdPejabat('PRODUSER')) + 14;
    tengah(pg, 'Menyetujui,', W / 2, t); t += 13;
    const k = pejabatKatim();
    await blokTtd(pg, W / 2, t, [katimJudul], k.nama, k.nip, k.ttd);
  }

  // ================================================================ 3b BERITA ACARA (per pengisi)
  for (const g of pengisi) {
    const pg = halaman();
    tengah(pg, 'BERITA ACARA PENYELESAIAN PRODUKSI ACARA', W / 2, 108, 12, fb);
    let t = 140;
    teks(pg, 'Yang bertanda tangan dibawah ini :', X0, t); t += 20;
    t = baris(pg, '1.', 'Nama', p.produserNama || '-', t, X0 + 18, X0 + 90);
    t = baris(pg, '', 'Jabatan', 'Produser', t, X0 + 18, X0 + 90);
    t = baris(pg, '', 'Alamat', 'Palembang', t, X0 + 18, X0 + 90) + 6;
    t = baris(pg, '2.', 'Nama', g.nama, t, X0 + 18, X0 + 90);
    t = baris(pg, '', 'Jabatan', g.peran, t, X0 + 18, X0 + 90);
    t = baris(pg, '', 'Alamat', g.alamat || 'Palembang', t, X0 + 18, X0 + 90) + 10;
    t = paragraf(pg, `Berdasarkan Surat Penunjukan sebagai Pengisi Acara Tanggal ${tglPanjang(p.tanggalSurat) || tglPanjang(p.tanggalProduksi[0])}, dengan ini menyatakan bahwa pelaksanaan produksi :`, X0, t, X1 - X0) + 6;
    t = baris(pg, '1.', 'Mata Acara', p.acara, t);
    t = baris(pg, '', 'Durasi', p.durasi || '-', t);
    t = baris(pg, '2.', 'Lokasi', lokasiTeks, t);
    t = baris(pg, '3.', 'Tanggal Produksi', tglProd, t);
    t = baris(pg, '4.', 'Siaran', siaranTeks, t) + 8;
    teks(pg, 'Telah selesai dilaksanakan dengan hasil yang baik dan dapat disiarkan.', X0, t); t += 26;
    kanan(pg, `Palembang, ${tglPanjang(tanggalAkhir(p))}`, X1, t); t += 20;
    await blokTtd(pg, X0 + 95, t, [g.peran], g.nama, null, g.ttd1);
    t = await blokTtd(pg, X1 - 95, t, ['Produser'], p.produserNama || '', p.produserNip, ttdPejabat('PRODUSER')) + 14;
    tengah(pg, 'Menyetujui,', W / 2, t); t += 13;
    const k = pejabatKatim();
    await blokTtd(pg, W / 2, t, [katimJudul], k.nama, k.nip, k.ttd);
  }

  // ================================================================ 3c KUITANSI (per pengisi)
  for (const g of pengisi) {
    const pg = halaman();
    tengah(pg, 'K U I T A N S I', W / 2, 108, 13, fb);
    let t = 142;
    const xT = X0 + 140;
    const isian = (label: string, isi: string, tebal = false) => {
      teks(pg, label, X0, t); teks(pg, ':', xT, t);
      t = paragraf(pg, isi, xT + 10, t, X1 - xT - 10, 10, 14, tebal ? fb : f) + 2;
    };
    isian('SUDAH TERIMA DARI', 'TVRI SUMATERA SELATAN');
    isian('UANG SEBESAR', terbilang(g.honor) + '.-', true);
    isian('UNTUK', `Honorarium : ${g.peran}`);
    t += 4;
    const xL = X0 + 18, xTt = X0 + 120;
    const sub = (label: string, isi: string) => { teks(pg, label, xL, t); teks(pg, ':', xTt, t); t = paragraf(pg, isi, xTt + 10, t, X1 - xTt - 10) + 1; };
    teks(pg, '1.', X0, t); sub('Acara', p.acara);
    sub('Tgl Produksi', tglProd);
    sub('Lokasi', lokasiTeks);
    sub('Produser', p.produserNama || '-');
    sub('Unit Manager', p.umNama || '-');
    t += 8;
    const pph = hitungPph(g.honor, g.pphPersen);
    const pphTeks = g.pphPersen ? `${String(g.pphPersen).replace('.', ',')}%` : '0%';
    teks(pg, 'Jumlah', X0, t); teks(pg, ':', xT, t);
    t = paragraf(pg, `${rupiahSurat(g.honor)},-  (PPh ${pphTeks}) = ${rupiahSurat(pph)},-  = ${rupiahSurat(diterima(g))},-`, xT + 10, t, X1 - xT - 10, 10, 14, fb) + 18;
    const kanX = X1 - 95, kiriX = X0 + 95;
    // tanggal di kolom kanan, tepat di atas "Penerima Uang,"
    await blokTtd(pg, kanX, t, [`Palembang, ${tglPanjang(tanggalAkhir(p))}`, 'Penerima Uang,'], g.nama, null, g.ttd2);
    t += 111;
    tengah(pg, 'Mengetahui,', W / 2, t); t += 15;
    const k = pejabatKatim();
    await blokTtd(pg, kiriX, t, [katimJudul], k.nama, k.nip, k.ttd);
    t = await blokTtd(pg, kanX, t, ['Unit Manager,'], p.umNama || '', p.umNip, ttdPejabat('UM')) + 22;
    await blokTtd(pg, kiriX, t, [p.ppkJabatan || 'Pejabat Pembuat Komitmen'], p.ppkNama || '', p.ppkNip, ttdPejabat('PPK'));
    await blokTtd(pg, kanX, t, ['Bendahara Pengeluaran,'], p.bendaharaNama || '', p.bendaharaNip, ttdPejabat('BENDAHARA'));
  }

  // ================================================================ 3d LAPORAN HASIL PRODUKSI (1 per produksi)
  {
    const pg = halaman();
    tengah(pg, 'LAPORAN HASIL SELESAI PRODUKSI', W / 2, 108, 12, fb);
    let t = 140;
    if (p.nodinNomor) { t = paragraf(pg, `Berdasarkan Nota Dinas Nomor ${p.nodinNomor}${p.nodinTanggal ? ' tanggal ' + tglPanjang(p.nodinTanggal) : ''}.`, X0, t, X1 - X0) + 4; }
    teks(pg, 'Bersama ini kami laporkan bahwa pelaksanaan produksi :', X0, t); t += 20;
    t = baris(pg, '', 'Nama Acara', p.acara, t, X0 + 18, X0 + 170);
    teks(pg, '1.', X0, t); teks(pg, 'N a m a', X0 + 18, t); teks(pg, 'Alamat :', X0 + 300, t); t += 15;
    pengisi.forEach((g, i) => {
      const h = String.fromCharCode(97 + (i % 26));
      teks(pg, `${h})  ${g.nama} (${g.peran})`, X0 + 30, t);
      teks(pg, `${h})  ${(g.alamat || 'Palembang').toUpperCase()}`, X0 + 300, t);
      t += 14;
    });
    t += 6;
    t = baris(pg, '', 'Hari / Tanggal Produksi', daftarTanggal(p.tanggalProduksi, true), t, X0 + 18, X0 + 170);
    t = baris(pg, '', 'Hari / Tanggal Siaran', siaranTeks, t, X0 + 18, X0 + 170);
    t = baris(pg, '', 'Lokasi', lokasiTeks.toUpperCase(), t, X0 + 18, X0 + 170);
    t = baris(pg, '', 'Durasi', p.durasi || '-', t, X0 + 18, X0 + 170) + 10;
    teks(pg, 'Telah dilaksanakan dengan hasil:', X0, t); t += 18;
    const hasil = (label: string, baik: boolean, a: string, b: string) => {
      teks(pg, label, X0 + 18, t, 10, fb); teks(pg, ':', X0 + 90, t);
      const xa = X0 + 100; teks(pg, a, xa, t, 10, baik ? fb : f); const wa = lebar(a, 10, baik ? fb : f);
      teks(pg, '/', xa + wa + 8, t); const xb = xa + wa + 20; teks(pg, b, xb, t, 10, baik ? f : fb);
      const wb = lebar(b, 10);
      if (baik) garis(pg, xb, t - 3.5, xb + wb, t - 3.5, 0.8); else garis(pg, xa, t - 3.5, xa + wa, t - 3.5, 0.8);
      t += 16;
    };
    hasil('AUDIO', p.hasilAudio !== 'TIDAK', 'B A I K', 'T I D A K  B A I K');
    hasil('VIDEO', p.hasilVideo !== 'TIDAK', 'B A I K', 'T I D A K  B A I K');
    hasil('SIARAN', p.hasilSiaran !== 'TIDAK', 'L A Y A K', 'T I D A K  L A Y A K');
    t += 8;
    t = paragraf(pg, 'Demikianlah Laporan ini dibuat sebagai bentuk pertanggung jawaban operasional.', X0, t, X1 - X0) + 16;
    kanan(pg, `Palembang, ${tglPanjang(tanggalAkhir(p))}`, X1, t); t += 16;
    teks(pg, 'Mengetahui,', X0 + 60, t); t += 14;
    const k = pejabatKatim();
    await blokTtd(pg, X0 + 95, t, [katimJudul], k.nama, k.nip, k.ttd);
    await blokTtd(pg, X1 - 95, t, ['Produser,'], p.produserNama || '', p.produserNip, ttdPejabat('PRODUSER'));
  }

  // ================================================================ DOKUMENTASI KEGIATAN (foto geotag, lembar sendiri)
  if (p.berkasGeotag.length) {
    const foto: { img: Awaited<ReturnType<typeof doc.embedJpg>>; nama: string }[] = [];
    for (const b of p.berkasGeotag) {
      const bytes = await DataProduksi.ambilBerkas(b.path);
      if (!bytes) { peringatan.push(`Foto ${b.nama} tidak dapat diunduh.`); continue; }
      try {
        if (bytes[0] === 0x25 && bytes[1] === 0x50) { // PDF: tempel apa adanya
          const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
          (await doc.copyPages(src, src.getPageIndices())).forEach(pp => doc.addPage(pp));
          continue;
        }
        foto.push({ img: bytes[0] === 0x89 && bytes[1] === 0x50 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes), nama: b.nama });
      } catch { peringatan.push(`Foto ${b.nama} tidak bisa dimuat (format tidak didukung).`); }
    }
    const PER = 4; // 2 x 2 per lembar
    for (let i = 0; i < foto.length; i += PER) {
      const pg = halaman();
      tengah(pg, 'DOKUMENTASI KEGIATAN', W / 2, 100, 12, fb);
      tengah(pg, `${p.acara} - ${daftarTanggal(p.tanggalProduksi)}`, W / 2, 116, 9.5);
      const cw = (X1 - X0 - 14) / 2, ch = (H - 170 - 60) / 2;
      foto.slice(i, i + PER).forEach((x, k) => {
        const cx = X0 + (k % 2) * (cw + 14), top = 135 + Math.floor(k / 2) * (ch + 14);
        const sk = Math.min(cw / x.img.width, (ch - 14) / x.img.height);
        const w = x.img.width * sk, h = x.img.height * sk;
        pg.drawImage(x.img, { x: cx + (cw - w) / 2, y: Y(top + (ch - 14 - h) / 2 + h), width: w, height: h });
        tengah(pg, x.nama.slice(0, 60), cx + cw / 2, top + ch - 2, 7.5);
      });
    }
  }

  // ================================================================ 3e REALISASI ANGGARAN BIAYA (format RAB)
  await halamanRab('Realisasi Anggaran Biaya', barisRealisasi({ ...p, rab: rowsRab }), tglPanjang(tanggalAkhir(p)));

  // ================================================================ LAMPIRAN (berkas unggahan)
  if (input.denganLampiran) {
    const daftar: { judul: string; b: Berkas }[] = [
      ...p.berkasT1.map(b => ({ judul: 'Berkas T1', b })),
      ...p.berkasKak.map(b => ({ judul: 'KAK', b })),
      ...p.berkasTreatment.map(b => ({ judul: 'Treatment', b })),
      ...p.berkasSpkp.map(b => ({ judul: 'SPKP', b })),
      ...pengisi.filter(g => g.ktpPath).map(g => ({ judul: `KTP ${g.nama}`, b: { path: g.ktpPath!, nama: `KTP ${g.nama}`, ukuran: 0, tipe: tipeDariPath(g.ktpPath!) } }))
    ];
    for (const { judul, b } of daftar) {
      const bytes = await DataProduksi.ambilBerkas(b.path);
      if (!bytes) { peringatan.push(`${judul} (${b.nama}) tidak dapat diunduh.`); continue; }
      try {
        if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) { // %PDF
          const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const pages = await doc.copyPages(src, src.getPageIndices());
          pages.forEach(pp => doc.addPage(pp));
        } else {
          const img = bytes[0] === 0x89 && bytes[1] === 0x50 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const pg = doc.addPage([W, H]);
          teks(pg, judul, X0, 40, 10, fb);
          const sk = Math.min((W - 2 * X0) / img.width, (H - 120) / img.height);
          pg.drawImage(img, { x: (W - img.width * sk) / 2, y: H - 60 - img.height * sk, width: img.width * sk, height: img.height * sk });
        }
      } catch { peringatan.push(`${judul} (${b.nama}) tidak bisa digabung (format tidak didukung atau PDF terkunci).`); }
    }
  }

  return { bytes: await doc.save(), peringatan };
}


/**
 * T6 — Berkas gabungan untuk diperiksa Verifikator & Bendahara (lalu diarsipkan).
 * Urutan: file hasil SIMKEU · screenshot SIMKEU · dokumen 3a–3e · Berkas T1 / KAK / SPKP · data dukung.
 * Foto otomatis dijadikan halaman PDF.
 */
export async function buatBerkasGabungan(input: Omit<InputPdfProduksi, 'denganLampiran' | 'draf'>): Promise<{ bytes: Uint8Array; peringatan: string[] }> {
  const { p, pengisi } = input;
  const peringatan: string[] = [];
  const doc = await PDFDocument.create();
  doc.setTitle(`Berkas ${p.nomor} - ${p.acara}`);
  const tempel = (judul: string, b: Berkas) => tempelBerkas(doc, judul, b, peringatan);
  for (const b of p.berkasSimkeu) await tempel('File hasil SIMKEU', b);
  for (const b of p.berkasScreenshot) await tempel('Screenshot SIMKEU', b);
  const dok = await buatPdfProduksi({ ...input, denganLampiran: false, draf: false });
  peringatan.push(...dok.peringatan);
  const src = await PDFDocument.load(dok.bytes);
  (await doc.copyPages(src, src.getPageIndices())).forEach(pp => doc.addPage(pp));
  for (const b of p.berkasT1) await tempel('Berkas T1', b);
  for (const b of p.berkasKak) await tempel('KAK', b);
  for (const b of p.berkasTreatment) await tempel('Treatment', b);
  for (const b of p.berkasSpkp) await tempel('SPKP', b);
  for (const b of p.berkasPajak) await tempel('Bukti potong pajak', b);
  for (const b of p.berkasDukung) await tempel('Data dukung', b);
  for (const g of pengisi.filter(x => x.ktpPath)) await tempel(`KTP ${g.nama}`, { path: g.ktpPath!, nama: `KTP ${g.nama}`, ukuran: 0, tipe: tipeDariPath(g.ktpPath!) });
  return { bytes: await doc.save(), peringatan };
}

/** Tempel berkas (PDF / gambar) ke dokumen; gambar lebar dijadikan halaman mendatar. */
async function tempelBerkas(doc: PDFDocument, judul: string, b: Berkas, peringatan: string[]) {
  const hv = await doc.embedFont(StandardFonts.HelveticaBold);
  const bytes = await DataProduksi.ambilBerkas(b.path);
  if (!bytes) { peringatan.push(`${judul} (${b.nama}) tidak dapat diunduh.`); return; }
  try {
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) { // %PDF
      const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
      (await doc.copyPages(src, src.getPageIndices())).forEach(pp => doc.addPage(pp));
    } else {
      const img = bytes[0] === 0x89 && bytes[1] === 0x50 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const lanskap = img.width > img.height;
      const [PW, PH] = lanskap ? [H, W] : [W, H];
      const pg = doc.addPage([PW, PH]);
      pg.drawText(aman(`${judul} - ${b.nama}`), { x: 36, y: PH - 30, size: 10, font: hv, color: HITAM });
      const sk = Math.min((PW - 72) / img.width, (PH - 80) / img.height);
      pg.drawImage(img, { x: (PW - img.width * sk) / 2, y: PH - 50 - img.height * sk, width: img.width * sk, height: img.height * sk });
    }
  } catch { peringatan.push(`${judul} (${b.nama}) tidak bisa digabung (format tidak didukung atau PDF terkunci).`); }
}

/**
 * PDF arsip final (T12): lembar penyelesaian + berkas gabungan (T6) + bukti pembayaran.
 */
export async function buatPdfArsip(input: { p: PengajuanProduksi; pengisi: PengisiAcara[]; pemeriksaan: { tahap: string; keputusan: string; tujuan?: string | null; nama?: string | null; createdAt: string; catatan?: string | null }[]; logoBytes?: Uint8Array | null }): Promise<{ bytes: Uint8Array; peringatan: string[] }> {
  const { p, pengisi, pemeriksaan } = input;
  const peringatan: string[] = [];
  const doc = await PDFDocument.create();
  doc.setTitle(`Arsip ${p.nomor} - ${p.acara}`);
  const fn = await doc.embedFont(StandardFonts.Helvetica);
  const fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const pg = doc.addPage([W, H]);
  let y = H - 60;
  if (input.logoBytes) {
    try { const lg = input.logoBytes[0] === 0x89 ? await doc.embedPng(input.logoBytes) : await doc.embedJpg(input.logoBytes); const sk = 34 / lg.height; pg.drawImage(lg, { x: X0, y: y - 12, width: lg.width * sk, height: 34 }); } catch { /* tanpa logo */ }
  }
  const tulis = (t: string, x: number, yy: number, o: { b?: boolean; s?: number; c?: ReturnType<typeof rgb> } = {}) =>
    pg.drawText(aman(t), { x, y: yy, size: o.s || 10, font: o.b ? fb : fn, color: o.c || HITAM });
  tulis('LEMBAR PENYELESAIAN PRODUKSI', W / 2 - fb.widthOfTextAtSize('LEMBAR PENYELESAIAN PRODUKSI', 14) / 2, y, { b: true, s: 14 });
  y -= 16; tulis(p.nomor, W / 2 - fn.widthOfTextAtSize(p.nomor, 10) / 2, y, { c: ABU });
  y -= 30;
  const jam = (d?: string | null) => d ? new Date(d).toLocaleString('id-ID', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB' : '-';
  const baris: [string, string][] = [
    ['Mata acara', p.acara], ['Nota dinas', `${p.nodinNomor || '-'}${p.kodePembeda ? ' / ' + p.kodePembeda : ''}`],
    ['Tanggal produksi', daftarTanggal(p.tanggalProduksi)], ['Jenis / siaran', `${p.jenisProduksi === 'LIVE' ? 'Live' : 'Rekaman'} - ${siaranOtomatis(p) || '-'}`], ['Kode MAK', p.kodeMak || '-'],
    ['Unit Manager', p.umNama || '-'], ['Produser', p.produserNama || '-'],
    ['Dikirim ke Verifikator', jam(p.dikirimAt)],
    ['Nomor SPBy (SAKTI)', p.saktiNomor || '-'], ['Input SAKTI oleh', `${p.saktiOleh || '-'} (${jam(p.saktiAt)})`],
    ['Nomor BKU', p.bkuNomor || '-'], ['Bukti potong pajak', p.berkasPajak.length ? `${p.berkasPajak.length} berkas (dikirim ke Operator Pajak)` : 'tidak ada'],
    ['Dibayar oleh', `${p.bayarOleh || '-'} (${jam(p.selesaiAt)})`], ['Catatan pembayaran', p.bayarCatatan || '-'],
    ['Jumlah bukti bayar', `${p.berkasBayar.length} berkas`]
  ];
  for (const [k, v] of baris) { tulis(k, X0, y); tulis(':', X0 + 130, y); tulis(String(v).slice(0, 80), X0 + 140, y); y -= 16; }
  y -= 12; tulis('Pengisi acara', X0, y, { b: true, s: 11 }); y -= 16;
  tulis('Nama', X0, y, { b: true }); tulis('Peran', X0 + 170, y, { b: true }); tulis('Honor', X0 + 290, y, { b: true }); tulis('Diterima', X0 + 380, y, { b: true });
  y -= 4; pg.drawLine({ start: { x: X0, y }, end: { x: X1, y }, thickness: 0.6, color: HITAM }); y -= 13;
  let total = 0;
  for (const g of pengisi) {
    if (y < 200) break;
    const d = diterima(g); total += d;
    tulis(g.nama.slice(0, 32), X0, y); tulis(g.peran.slice(0, 22), X0 + 170, y); tulis(rupiahSurat(g.honor), X0 + 290, y); tulis(rupiahSurat(d), X0 + 380, y);
    y -= 14;
  }
  pg.drawLine({ start: { x: X0, y: y + 10 }, end: { x: X1, y: y + 10 }, thickness: 0.6, color: HITAM });
  tulis('Total diterima', X0 + 290, y - 4, { b: true }); tulis(rupiahSurat(total), X0 + 380, y - 4, { b: true }); y -= 30;
  tulis('Jejak pemeriksaan', X0, y, { b: true, s: 11 }); y -= 16;
  const nmTahap: Record<string, string> = { VERIFIKATOR: 'Verifikator', BENDAHARA: 'Bendahara', PPK: 'PPK' };
  for (const m of [...pemeriksaan].reverse()) {
    if (y < 70) break;
    tulis(`${jam(m.createdAt)}  ·  ${nmTahap[m.tahap] || m.tahap}  ·  ${m.nama || '-'}  ·  ${m.keputusan === 'ACC' ? 'ACC' : 'Dikembalikan ke ' + (m.tujuan || '')}`, X0, y, { s: 9 });
    y -= 13;
  }
  tulis(`Dibuat otomatis oleh SIAP TVRI Sumsel, ${jam(new Date().toISOString())}`, X0, 40, { s: 8, c: ABU });

  if (p.berkasGabungan) await tempelBerkas(doc, 'Berkas gabungan', p.berkasGabungan, peringatan);
  else peringatan.push('Berkas gabungan (T6) tidak ditemukan.');
  for (const b of p.berkasBayar) await tempelBerkas(doc, 'Bukti pembayaran', b, peringatan);
  return { bytes: await doc.save(), peringatan };
}
