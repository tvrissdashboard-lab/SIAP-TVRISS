import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { PengajuanCuti } from '../types';
import { JENIS_CUTI, formatTanggalCuti, formatTanggalPanjang } from './cutiRules';
import { unduhBerkas } from './storage';

export interface PejabatPdf { nama: string; nip: string; plh?: boolean }

export interface InputPdfCuti {
  p: PengajuanCuti;
  ttdPegawai?: string | null;   // data URL PNG
  ttdKatim?: string | null;
  kasubag?: PejabatPdf | null;
  kepsta?: PejabatPdf | null;
  sisaPerTahun: { tahun: number; sisa: number }[]; // sisa saldo sebelum cuti ini
  logoBytes?: Uint8Array | null;
  lampiran?: { bytes: Uint8Array; tipe: string } | null;
  fonts?: FontSurat | null;
}

export interface FontSurat { regular: Uint8Array; bold?: Uint8Array; nama: string; asli: boolean }

const W = 595.28, H = 841.89;
const X0 = 40, X1 = 555, BW = X1 - X0;
const HITAM = rgb(0, 0, 0);
const LINE = 0.6;

/** Helvetica hanya mendukung WinAnsi; karakter di luar itu diganti agar tidak error. */
const aman = (t: string) => (t || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E -ÿ]/g, '?');

function dataUrlKeBytes(d: string): Uint8Array {
  const b64 = d.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function buatPdfCuti(input: InputPdfCuti): Promise<{ bytes: Uint8Array; peringatan: string[] }> {
  const { p } = input;
  const peringatan: string[] = [];
  const doc = await PDFDocument.create();
  doc.setTitle(`Cuti ${p.nama}`);
  let f: PDFFont, fb: PDFFont; let fauxBold = false; let skala = 1;
  if (input.fonts) {
    try {
      doc.registerFontkit(fontkit);
      f = await doc.embedFont(input.fonts.regular, { subset: true });
      if (input.fonts.bold) fb = await doc.embedFont(input.fonts.bold, { subset: true }); else { fb = f; fauxBold = true; }
      skala = 0.9; // font geometris lebih lebar dari Helvetica
      if (!input.fonts.asli) peringatan.push('Font Gotham Light belum dipasang, PDF memakai Montserrat Light (font pengganti yang mirip).');
    } catch {
      f = await doc.embedFont(StandardFonts.Helvetica); fb = await doc.embedFont(StandardFonts.HelveticaBold); fauxBold = false; skala = 1;
      peringatan.push('Font khusus gagal dimuat, PDF memakai Helvetica.');
    }
  } else {
    f = await doc.embedFont(StandardFonts.Helvetica); fb = await doc.embedFont(StandardFonts.HelveticaBold);
    peringatan.push('Font khusus tidak ditemukan, PDF memakai Helvetica.');
  }
  const cfg = JENIS_CUTI[p.jenis];

  const pageA = doc.addPage([W, H]);
  const Y = (top: number) => H - top; // koordinat dari atas halaman

  // ---------- util gambar teks
  const teks = (pg: PDFPage, t: string, x: number, top: number, size = 9, font: PDFFont = f) => {
    const ukuran = size * skala;
    pg.drawText(aman(t), { x, y: Y(top), size: ukuran, font, color: HITAM });
    if (fauxBold && font === fb) pg.drawText(aman(t), { x: x + 0.3, y: Y(top), size: ukuran, font, color: HITAM }); // tebalkan Light
  };
  const lebarTeks = (t: string, size: number, font: PDFFont = f) => font.widthOfTextAtSize(aman(t), size * skala) + (fauxBold && font === fb ? 0.3 : 0);
  const teksTengah = (pg: PDFPage, t: string, cx: number, top: number, size = 9, font: PDFFont = f) => {
    teks(pg, t, cx - lebarTeks(t, size, font) / 2, top, size, font);
  };
  const garis = (pg: PDFPage, x1: number, t1: number, x2: number, t2: number) =>
    pg.drawLine({ start: { x: x1, y: Y(t1) }, end: { x: x2, y: Y(t2) }, thickness: LINE, color: HITAM });
  const kotak = (pg: PDFPage, x: number, top: number, w: number, h: number) =>
    pg.drawRectangle({ x, y: Y(top + h), width: w, height: h, borderWidth: LINE, borderColor: HITAM });
  const bungkus = (t: string, maxW: number, size: number, font: PDFFont = f): string[] => {
    const kata = aman(t).split(/\s+/).filter(Boolean);
    const baris: string[] = []; let cur = '';
    for (const k of kata) {
      const coba = cur ? `${cur} ${k}` : k;
      if (lebarTeks(coba, size, font) <= maxW) cur = coba; else { if (cur) baris.push(cur); cur = k; }
    }
    if (cur) baris.push(cur);
    return baris.length ? baris : [''];
  };
  const centang = (pg: PDFPage, cx: number, cy: number, s = 5) => {
    pg.drawLine({ start: { x: cx - s, y: Y(cy) + 0.3 * s }, end: { x: cx - s * 0.35, y: Y(cy) - 0.8 * s }, thickness: 1.3, color: HITAM });
    pg.drawLine({ start: { x: cx - s * 0.35, y: Y(cy) - 0.8 * s }, end: { x: cx + s, y: Y(cy) + 1.1 * s }, thickness: 1.3, color: HITAM });
  };
  const gambarDalamKotak = async (pg: PDFPage, dataUrl: string | null | undefined, x: number, top: number, w: number, h: number) => {
    if (!dataUrl) return;
    try {
      const img = await doc.embedPng(dataUrlKeBytes(dataUrl));
      const sk = Math.min(w / img.width, h / img.height);
      const iw = img.width * sk, ih = img.height * sk;
      pg.drawImage(img, { x: x + (w - iw) / 2, y: Y(top + h) + (h - ih) / 2, width: iw, height: ih });
    } catch { peringatan.push('Satu tanda tangan tidak dapat dimuat ke PDF.'); }
  };
  const garisBawahNama = (pg: PDFPage, nama: string, cx: number, top: number, size = 9) => {
    const t = aman(nama); const w = lebarTeks(t, size);
    teks(pg, t, cx - w / 2, top, size);
    garis(pg, cx - w / 2, top + 1.5, cx + w / 2, top + 1.5);
  };

  // =================================================== HALAMAN 1: FORMULIR RESMI
  if (input.logoBytes) {
    try {
      const logo = await doc.embedJpg(input.logoBytes);
      const lh = 60, lw = logo.width * (lh / logo.height);
      pageA.drawImage(logo, { x: X0, y: Y(30 + lh), width: lw, height: lh });
    } catch { peringatan.push('Logo TVRI tidak dapat dimuat.'); }
  }
  const tglSurat = p.tanggalSurat ? formatTanggalPanjang(p.tanggalSurat) : '';
  teks(pageA, `Palembang, ${tglSurat}`, 355, 40, 9);
  teks(pageA, 'Kepada Yth.:', 355, 62, 9);
  teks(pageA, 'Kepala TVRI Stasiun Sumsel', 355, 73, 9);
  teks(pageA, 'Palembang', 355, 84, 9);
  teksTengah(pageA, 'FORMULIR PERMINTAAN DAN PEMBERIAN CUTI', W / 2, 112, 10.5, fb);
  teksTengah(pageA, `NO : ${p.nomorSurat || '-'}`, W / 2, 124, 9.5, fb);

  let top = 132;
  const RH = 15.5;
  const judul = (t: string) => { kotak(pageA, X0, top, BW, RH); teks(pageA, t, X0 + 6, top + 11, 8.5, fb); top += RH; };

  // I. DATA PEGAWAI
  judul('I.   DATA PEGAWAI');
  const cA = X0, cB = X0 + 55, cC = X0 + 270, cD = X0 + 325;
  const baris2 = (l1: string, v1: string, l2: string, v2: string) => {
    kotak(pageA, cA, top, cB - cA, RH); kotak(pageA, cB, top, cC - cB, RH); kotak(pageA, cC, top, cD - cC, RH); kotak(pageA, cD, top, X1 - cD, RH);
    teks(pageA, l1, cA + 4, top + 11, 8.5); teks(pageA, v1, cB + 4, top + 11, 8.5);
    teks(pageA, l2, cC + 4, top + 11, 8.5); teks(pageA, v2, cD + 4, top + 11, 8.5);
    top += RH;
  };
  baris2('Nama', p.nama, 'NIP', p.nip);
  baris2('Jabatan', p.jabatan, 'Masa Kerja', '');
  kotak(pageA, cA, top, cB - cA, RH); kotak(pageA, cB, top, X1 - cB, RH);
  teks(pageA, 'Unit Kerja', cA + 4, top + 11, 8.5); teks(pageA, 'TVRI Sumsel', cB + 4, top + 11, 8.5); top += RH + 5;

  // II. JENIS CUTI
  const tahunMulai = p.tanggalMulai.slice(0, 4);
  judul('II.   JENIS CUTI YANG DIAMBIL');
  const jenisII: Array<[string, string]> = [['1.   Cuti Tahunan', 'TAHUNAN'], ['2.   Cuti Sakit', 'SAKIT'], ['3.   Cuti Karena Alasan Penting', 'ALASAN_PENTING']];
  jenisII.forEach(([label, kode]) => {
    const pilih = p.jenis === kode;
    kotak(pageA, X0, top, 170, RH); kotak(pageA, X0 + 170, top, 50, RH); kotak(pageA, X0 + 220, top, BW - 220, RH);
    teks(pageA, label, X0 + 4, top + 11, 8.5);
    if (pilih) { centang(pageA, X0 + 195, top + 8, 4.5); teksTengah(pageA, tahunMulai, X0 + 220 + (BW - 220) / 2, top + 11, 8.5); }
    top += RH;
  });
  top += 5;

  // III. ALASAN
  judul('III.   ALASAN CUTI');
  const alasanTeks = p.jenis === 'SAKIT' ? 'SAKIT' : (p.alasan || cfg.alasanOtomatis || '-');
  const alasanBaris = bungkus(alasanTeks, BW - 12, 8.5);
  const hAlasan = Math.max(RH, alasanBaris.length * 10.5 + 5);
  kotak(pageA, X0, top, BW, hAlasan);
  alasanBaris.forEach((b, i) => teks(pageA, b, X0 + 6, top + 11 + i * 10.5, 8.5));
  top += hAlasan + 5;

  // IV. LAMANYA CUTI
  judul('IV.   LAMANYA CUTI');
  const tglTeks = formatTanggalCuti(p.tanggalPotong.length ? p.tanggalPotong : [p.tanggalMulai]);
  const tglBaris = bungkus(tglTeks, X1 - (X0 + 245) - 10, 8.5);
  const hLama = Math.max(RH, tglBaris.length * 10.5 + 5);
  kotak(pageA, X0, top, 55, hLama); kotak(pageA, X0 + 55, top, 100, hLama); kotak(pageA, X0 + 155, top, 90, hLama); kotak(pageA, X0 + 245, top, BW - 245, hLama);
  teks(pageA, 'Selama', X0 + 4, top + 11, 8.5); teks(pageA, `${p.jumlahHari} Hari`, X0 + 59, top + 11, 8.5);
  teks(pageA, 'Mulai Tanggal', X0 + 159, top + 11, 8.5);
  tglBaris.forEach((b, i) => teks(pageA, b, X0 + 250, top + 11 + i * 10.5, 8.5));
  top += hLama + 5;

  // V. CATATAN CUTI
  judul('V.   CATATAN CUTI');
  const baseV = top; const rowV = 14.5; const nV = 6;
  kotak(pageA, X0, baseV, 260, rowV * nV); kotak(pageA, X0 + 260, baseV, BW - 260, rowV * nV);
  // kiri: cuti tahunan
  teks(pageA, '1.   CUTI TAHUNAN', X0 + 4, baseV + 10.5, 8, fb);
  const kx = [X0, X0 + 55, X0 + 100, X0 + 260];
  const subY = baseV + rowV;
  garis(pageA, X0, subY, X0 + 260, subY);
  ['TAHUN', 'SISA', 'KETERANGAN'].forEach((t, i) => teksTengah(pageA, t, (kx[i] + kx[i + 1]) / 2, subY + 10.5, 7.5));
  garis(pageA, X0, subY + rowV, X0 + 260, subY + rowV);
  const barisTahun = p.jenis === 'TAHUNAN' ? input.sisaPerTahun : [];
  for (let i = 0; i < 3; i++) {
    const yy = subY + rowV + i * rowV;
    if (i > 0) garis(pageA, X0, yy, X0 + 260, yy);
    const b = barisTahun[i];
    if (b) { teksTengah(pageA, String(b.tahun), (kx[0] + kx[1]) / 2, yy + 10.5, 8.5); teksTengah(pageA, String(b.sisa), (kx[1] + kx[2]) / 2, yy + 10.5, 8.5); }
    if (i === 0) { teks(pageA, 'Cuti sebelumnya :', kx[2] + 6, yy + 10.5, 7.5); }
    if (i === 1) { teks(pageA, p.jenis === 'TAHUNAN' ? (p.cutiSebelumnya || '-') : '-', kx[2] + 6, yy + 10.5, 7.5); }
  }
  [kx[1], kx[2]].forEach(x => pageA.drawLine({ start: { x, y: Y(subY) }, end: { x, y: Y(baseV + rowV * nV) }, thickness: LINE, color: HITAM }));
  // kanan: jenis lain
  const kanan: Array<[string, string]> = [['2.   CUTI BESAR', 'BESAR'], ['3.   CUTI SAKIT', 'SAKIT'], ['4.   CUTI MELAHIRKAN', 'MELAHIRKAN'], ['5.   Cuti Karena Alasan Penting', 'ALASAN_PENTING'], ['6.   Cuti di Luar Tanggungan Negara', 'CLTN']];
  kanan.forEach(([label, kode], i) => {
    const yy = baseV + i * rowV;
    if (i > 0) garis(pageA, X0 + 260, yy, X1, yy);
    teks(pageA, label, X0 + 264, yy + 10.5, 8, kode === 'BESAR' || kode === 'SAKIT' || kode === 'MELAHIRKAN' ? fb : f);
    if (p.jenis === kode) centang(pageA, X1 - 14, yy + 7, 4.5); else teksTengah(pageA, '-', X1 - 14, yy + 10.5, 8.5);
  });
  pageA.drawLine({ start: { x: X1 - 28, y: Y(baseV) }, end: { x: X1 - 28, y: Y(baseV + rowV * 5) }, thickness: LINE, color: HITAM });
  top = baseV + rowV * nV + 5;

  // VI. ALAMAT SELAMA CUTI
  judul('VI.   ALAMAT SELAMA CUTI');
  const hVI = 74;
  kotak(pageA, X0, top, 210, hVI); kotak(pageA, X0 + 210, top, BW - 210, hVI);
  const alamat = p.tujuan || 'Palembang';
  const alamatBaris = bungkus(alamat, 196, 8.5);
  alamatBaris.forEach((b, i) => teksTengah(pageA, b, X0 + 105, top + hVI / 2 - (alamatBaris.length - 1) * 5 + i * 10.5 + 3, 8.5));
  kotak(pageA, X0 + 210, top, 110, 15); kotak(pageA, X0 + 320, top, X1 - X0 - 320, 15);
  teks(pageA, 'TELEPON', X0 + 214, top + 10.5, 8); teks(pageA, p.noHp || '-', X0 + 324, top + 10.5, 8.5);
  const cxTtd = X0 + 210 + (BW - 210) / 2;
  teksTengah(pageA, 'Hormat saya,', cxTtd, top + 25, 8.5);
  await gambarDalamKotak(pageA, input.ttdPegawai, cxTtd - 55, top + 27, 110, 28);
  teksTengah(pageA, p.nama, cxTtd, top + 61, 8.5);
  teksTengah(pageA, `Nip. ${p.nip}`, cxTtd, top + 71, 8.5);
  top += hVI + 5;

  // VII & VIII
  const keputusanKolom = (head: string, jabatan: string, pej: PejabatPdf | null | undefined, penuh: boolean) => {
    judul(head);
    const w4 = BW / 4;
    ['DISETUJUI', 'PERUBAHAN', 'DITANGGUHKAN', 'TIDAK DISETUJUI'].forEach((t, i) => {
      kotak(pageA, X0 + i * w4, top, w4, 14); teksTengah(pageA, t, X0 + i * w4 + w4 / 2, top + 10, 8);
      kotak(pageA, X0 + i * w4, top + 14, w4, 11);
    });
    top += 25;
    const hb = 66;
    const lebar = penuh ? BW : BW / 2;
    kotak(pageA, X0, top, BW, hb);
    if (!penuh) pageA.drawLine({ start: { x: X0 + lebar, y: Y(top) }, end: { x: X0 + lebar, y: Y(top + hb) }, thickness: LINE, color: HITAM });
    const cx = X0 + lebar / 2;
    teksTengah(pageA, jabatan, cx, top + 11, 8.5);
    garisBawahNama(pageA, pej?.nama || '', cx, top + hb - 13, 8.5);
    teksTengah(pageA, `NIP. ${pej?.nip || ''}`, cx, top + hb - 3, 8.5);
    top += hb + 5;
  };
  keputusanKolom('VII.   PERTIMBANGAN ATASAN LANGSUNG', input.kasubag?.plh ? 'Plh. Kepala Sub Bag Tata Usaha' : 'Kepala Sub Bag Tata Usaha', input.kasubag, false);
  keputusanKolom('VIII.   KEPUTUSAN PEJABAT YANG BERWENANG MEMBERIKAN CUTI', input.kepsta?.plh ? 'Plh. Kepala TVRI Stasiun Sumsel' : 'Kepala TVRI Stasiun Sumsel', input.kepsta, true);
  if (top > 800) peringatan.push('Isi formulir sangat panjang sehingga mepet ke bagian bawah halaman.');

  // footer
  const fy = 808;
  teks(pageA, 'LEMBAGA PENYIARAN PUBLIK', X0, fy, 6.5, fb); teks(pageA, 'TELEVISI REPUBLIK INDONESIA', X0, fy + 8, 6.5, fb); teks(pageA, 'STASIUN SUMATERA SELATAN', X0, fy + 16, 6.5, fb);
  teks(pageA, 'Jln. Balap Sepeda Kampus', 215, fy, 6.5); teks(pageA, 'POM IX, Palembang', 215, fy + 8, 6.5); teks(pageA, 'Indonesia', 215, fy + 16, 6.5);
  teks(pageA, 'P  (0711) 354 766, 354 530', 385, fy, 6.5); teks(pageA, 'F  (0711) 313 382', 385, fy + 8, 6.5); teks(pageA, 'www.tvri.go.id', 385, fy + 16, 6.5, fb);

  // =================================================== HALAMAN 2: FORM PENGAJUAN
  if (cfg.perluFormPengajuan) {
    const pg = doc.addPage([W, H]);
    const mx = 70;
    teksTengah(pg, 'FORMULIR PENGAJUAN CUTI PEGAWAI', W / 2, 115, 11, f);
    teksTengah(pg, 'TVRI STASIUN SUMATERA SELATAN', W / 2, 135, 11, f);
    const ketua = `Ketua Tim ${p.tim || p.unitKerja}`;
    teks(pg, 'Kepada Yth. :', mx, 185, 10); teks(pg, ketua, mx, 202, 10); teks(pg, 'di-', mx, 219, 10); teks(pg, 'Tempat', mx + 15, 236, 10);
    teks(pg, 'Dengan ini saya :', mx, 270, 10);
    const rows: Array<[string, string]> = [
      ['1. Nama', p.nama], ['2. Jabatan', p.jabatan], ['3. NIP', p.nip], ['4. Alasan cuti', p.alasan || '-'],
      ['5. Tujuan/lokasi cuti', p.tujuan || '-'],
      ['6. Tgl rencana cuti', formatTanggalCuti(p.tanggalPotong.length ? p.tanggalPotong : [p.tanggalMulai])],
      ['7. Tgl. Cuti sebelumnya', p.cutiSebelumnya || '-'], ['8. No. Hp', p.noHp || '-']
    ];
    let ry = 290;
    rows.forEach(([l, v]) => {
      teks(pg, l, mx, ry, 10); teks(pg, ':', mx + 120, ry, 10);
      const bs = bungkus(v, W - mx - (mx + 130) , 10);
      bs.forEach((b, i) => teks(pg, b, mx + 130, ry + i * 12, 10));
      ry += 20 + (bs.length - 1) * 12;
    });
    ry += 4;
    const pen = bungkus(`Demikian pengajuan cuti saya, atas kebijakan dan persetujuan Bapak/Ibu ${ketua} saya ucapkan terimakasih.`, W - 2 * mx, 10);
    pen.forEach((b, i) => teks(pg, b, mx, ry + i * 13, 10));
    ry += pen.length * 13 + 22;

    const kiriX = mx, kananX = 340;
    const tglAju = formatTanggalPanjang((p.createdAt || '').slice(0, 10));
    teks(pg, `Palembang, ${tglAju}`, kananX, ry, 10);
    teks(pg, 'Pegawai yang mengajukan,', kananX, ry + 14, 10);
    await gambarDalamKotak(pg, input.ttdPegawai, kananX - 5, ry + 18, 150, 50);
    teks(pg, p.nama, kananX, ry + 82, 10); teks(pg, `Nip. ${p.nip}`, kananX, ry + 95, 10);
    if (p.katimNama) {
      teks(pg, 'Persetujuan/ijin dari', kiriX, ry + 14, 10); teks(pg, ketua, kiriX, ry + 26, 10);
      await gambarDalamKotak(pg, input.ttdKatim, kiriX - 5, ry + 30, 150, 50);
      teks(pg, p.katimNama, kiriX, ry + 94, 10); teks(pg, `Nip. ${p.katimNip || ''}`, kiriX, ry + 107, 10);
    }
  }

  // =================================================== LAMPIRAN (surat dokter dll)
  if (input.lampiran) {
    const { bytes, tipe } = input.lampiran;
    try {
      if (tipe === 'application/pdf') {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const hal = await doc.copyPages(src, src.getPageIndices());
        hal.forEach(h => doc.addPage(h));
      } else {
        const img = tipe === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        const pg = doc.addPage([W, H]);
        const m = 36; const sk = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
        const iw = img.width * sk, ih = img.height * sk;
        pg.drawImage(img, { x: (W - iw) / 2, y: (H - ih) / 2, width: iw, height: ih });
      }
    } catch {
      peringatan.push('Lampiran tidak dapat digabung ke PDF (format tidak didukung). Unduh dan gabungkan secara manual.');
    }
  }

  return { bytes: await doc.save(), peringatan };
}

/** Ambil lampiran dari URL penyimpanan. Gagal = null (PDF tetap dibuat tanpa lampiran, dengan peringatan). */
export async function ambilBerkas(url?: string): Promise<{ bytes: Uint8Array; tipe: string } | null> {
  if (!url) return null;
  try {
    // Berkas ada di bucket privat: diunduh lewat Supabase dengan sesi login (bukan fetch publik)
    const blob = await unduhBerkas(url);
    if (!blob) return null;
    const buf = new Uint8Array(await blob.arrayBuffer());
    let tipe = (blob.type || '').split(';')[0].trim().toLowerCase();
    if (!tipe || tipe === 'application/octet-stream') {
      if (buf[0] === 0x25 && buf[1] === 0x50) tipe = 'application/pdf';
      else if (buf[0] === 0x89 && buf[1] === 0x50) tipe = 'image/png';
      else tipe = 'image/jpeg';
    }
    return { bytes: buf, tipe };
  } catch { return null; }
}

export async function ambilLogoKop(): Promise<Uint8Array | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}kop-logo.jpg`);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch { return null; }
}

const MAGIC_FONT = (b: Uint8Array) => {
  const h = String.fromCharCode(...b.slice(0, 4));
  return h === 'OTTO' || h === 'true' || h === 'wOFF' || h === 'wOF2' || (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0);
};
async function cobaFont(nama: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}fonts/${nama}`);
    if (!res.ok) return null;
    const b = new Uint8Array(await res.arrayBuffer());
    return MAGIC_FONT(b) ? b : null; // server dev mengembalikan index.html untuk berkas yang tidak ada
  } catch { return null; }
}
async function pertama(daftar: string[]): Promise<Uint8Array | null> {
  for (const n of daftar) { const b = await cobaFont(n); if (b) return b; }
  return null;
}
/** Gotham Light bila dipasang di public/fonts, jika tidak Montserrat Light (pengganti bebas lisensi). */
export async function ambilFontSurat(): Promise<FontSurat | null> {
  const gl = await pertama(['Gotham-Light.otf', 'Gotham-Light.ttf']);
  if (gl) {
    const gb = await pertama(['Gotham-Medium.otf', 'Gotham-Medium.ttf', 'Gotham-Bold.otf', 'Gotham-Bold.ttf']);
    return { regular: gl, bold: gb || undefined, nama: 'Gotham Light', asli: true };
  }
  const ml = await cobaFont('Montserrat-Light.woff');
  if (!ml) return null;
  const mb = await cobaFont('Montserrat-SemiBold.woff');
  return { regular: ml, bold: mb || undefined, nama: 'Montserrat Light', asli: false };
}

export function unduhPdf(bytes: Uint8Array, namaBerkas: string) {
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = namaBerkas; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
