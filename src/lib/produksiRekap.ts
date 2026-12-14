/**
 * Rekap bulanan Pengajuan Produksi ke Excel (.xlsx).
 * Bulan dihitung dari tanggal produksi pertama tiap pengajuan.
 */
import { PengajuanProduksi, PengisiAcara, DataProduksi, LABEL_STATUS, tanggalAwal, hitungPph, diterima, siaranOtomatis, totalRealisasi } from './produksi';

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const labelBulan = (ym: string) => { const [y, m] = ym.split('-'); return `${NAMA_BULAN[Number(m) - 1]} ${y}`; };

export async function unduhRekapBulanan(ym: string, semua: PengajuanProduksi[], sertakanBatal = false): Promise<{ ok: boolean; pesan: string }> {
  const daftar = semua
    .filter(p => (tanggalAwal(p) || '').startsWith(ym) && (sertakanBatal || p.status !== 'DIBATALKAN'))
    .sort((a, b) => (tanggalAwal(a) || '').localeCompare(tanggalAwal(b) || '') || a.nomor.localeCompare(b.nomor));
  if (!daftar.length) return { ok: false, pesan: `Tidak ada pengajuan dengan tanggal produksi di ${labelBulan(ym)}.` };
  const pengisi = await DataProduksi.pengisiBanyak(daftar.map(p => p.id));
  const per = new Map<string, PengisiAcara[]>();
  for (const g of pengisi) per.set(g.pengajuanId, [...(per.get(g.pengajuanId) || []), g]);

  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIAP TVRI Sumsel';
  const judulCls = { bold: true, size: 13 };
  const kepala = (ws: import('exceljs').Worksheet, baris: number) => {
    ws.getRow(baris).eachCell(c => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
      c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });
    ws.getRow(baris).height = 30;
  };
  const garis = (ws: import('exceljs').Worksheet, dari: number) => {
    for (let r = dari; r <= ws.rowCount; r++) ws.getRow(r).eachCell(c => {
      c.border = { top: { style: 'thin', color: { argb: 'FFCBD5E1' } }, bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } }, left: { style: 'thin', color: { argb: 'FFCBD5E1' } }, right: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
      c.alignment = { vertical: 'top', wrapText: true, ...(c.alignment || {}) };
    });
  };
  const rp = '#,##0';

  // ---- Lembar 1: Rekap per pengajuan
  const ws = wb.addWorksheet('Rekap', { views: [{ state: 'frozen', ySplit: 4 }] });
  ws.columns = [
    { key: 'no', width: 5 }, { key: 'nomor', width: 18 }, { key: 'acara', width: 32 }, { key: 'jenis', width: 10 }, { key: 'tgl', width: 22 }, { key: 'siaran', width: 24 },
    { key: 'lokasi', width: 20 }, { key: 'produser', width: 22 }, { key: 'um', width: 22 }, { key: 'mak', width: 26 },
    { key: 'jml', width: 9 }, { key: 'honor', width: 14 }, { key: 'pph', width: 12 }, { key: 'terima', width: 14 },
    { key: 'real', width: 15 }, { key: 'sakti', width: 20 }, { key: 'bku', width: 16 }, { key: 'status', width: 22 }, { key: 'selesai', width: 14 }, { key: 'pajak', width: 18 }, { key: 'arsip', width: 18 }
  ];
  ws.getCell('A1').value = `REKAP PENGAJUAN PRODUKSI — ${labelBulan(ym).toUpperCase()}`; ws.getCell('A1').font = judulCls;
  ws.getCell('A2').value = `TVRI Stasiun Sumatera Selatan · dibuat ${new Date().toLocaleString('id-ID')}`; ws.getCell('A2').font = { italic: true, color: { argb: 'FF64748B' } };
  ws.getRow(4).values = ['No', 'Nomor', 'Mata Acara', 'Jenis', 'Tanggal Produksi', 'Tanggal Siaran', 'Lokasi', 'Produser', 'Unit Manager', 'Kode MAK', 'Jml Pengisi', 'Total Honor', 'Total PPh', 'Total Diterima', 'Total Realisasi', 'Nomor SPBy', 'Nomor BKU', 'Status', 'Tgl Selesai', 'Pajak', 'Arsip Drive'];
  kepala(ws, 4);
  let tH = 0, tP = 0, tD = 0;
  daftar.forEach((p, i) => {
    const g = per.get(p.id) || [];
    const h = g.reduce((s, x) => s + (x.honor || 0), 0), ph = g.reduce((s, x) => s + hitungPph(x.honor, x.pphPersen), 0), d = g.reduce((s, x) => s + diterima(x), 0);
    tH += h; tP += ph; tD += d;
    const r = ws.addRow({
      no: i + 1, nomor: p.nomor, acara: p.acara, jenis: p.jenisProduksi === 'LIVE' ? 'Live' : 'Rekaman', tgl: (p.tanggalProduksi || []).join(', '), siaran: siaranOtomatis(p), lokasi: p.lokasi || '',
      produser: p.produserNama || '', um: p.umNama || '', mak: p.kodeMak || '', jml: g.length, honor: h, pph: ph, terima: d,
      real: totalRealisasi(p), sakti: p.saktiNomor || '', bku: p.bkuNomor || '', status: LABEL_STATUS[p.status] || p.status,
      pajak: p.berkasPajak.length ? (p.pajakSelesaiAt ? 'Sudah diproses' : 'Menunggu') : '-',
      selesai: p.selesaiAt ? new Date(p.selesaiAt).toLocaleDateString('id-ID') : '', arsip: p.arsipUrl ? { text: 'Buka arsip', hyperlink: p.arsipUrl } : ''
    });
    ['honor', 'pph', 'terima', 'real'].forEach(k => { r.getCell(k).numFmt = rp; });
    if (p.arsipUrl) r.getCell('arsip').font = { color: { argb: 'FF1D4ED8' }, underline: true };
  });
  const tot = ws.addRow({ acara: 'JUMLAH', honor: tH, pph: tP, terima: tD });
  tot.font = { bold: true }; ['honor', 'pph', 'terima'].forEach(k => { tot.getCell(k).numFmt = rp; });
  garis(ws, 5);

  // ---- Lembar 2: Rincian pengisi
  const w2 = wb.addWorksheet('Rincian Pengisi', { views: [{ state: 'frozen', ySplit: 1 }] });
  w2.columns = [
    { header: 'Nomor', key: 'nomor', width: 18 }, { header: 'Mata Acara', key: 'acara', width: 30 }, { header: 'Tanggal', key: 'tgl', width: 12 },
    { header: 'Nama', key: 'nama', width: 26 }, { header: 'Peran', key: 'peran', width: 18 }, { header: 'NIK', key: 'nik', width: 19 },
    { header: 'NPWP', key: 'npwp', width: 20 }, { header: 'Bank', key: 'bank', width: 10 }, { header: 'No. Rekening', key: 'rek', width: 18 },
    { header: 'Honor', key: 'honor', width: 13 }, { header: 'PPh %', key: 'pphp', width: 7 }, { header: 'PPh', key: 'pph', width: 11 }, { header: 'Diterima', key: 'terima', width: 13 }
  ];
  kepala(w2, 1);
  for (const p of daftar) for (const g of per.get(p.id) || []) {
    const r = w2.addRow({ nomor: p.nomor, acara: p.acara, tgl: tanggalAwal(p) || '', nama: g.nama, peran: g.peran, nik: g.nik || '', npwp: g.npwp || '',
      bank: g.bank || '', rek: g.noRek || '', honor: g.honor || 0, pphp: g.pphPersen || 0, pph: hitungPph(g.honor, g.pphPersen), terima: diterima(g) });
    ['honor', 'pph', 'terima'].forEach(k => { r.getCell(k).numFmt = rp; });
    r.getCell('nik').numFmt = '@'; r.getCell('rek').numFmt = '@';
  }
  garis(w2, 2);

  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = `Rekap_Produksi_${ym}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { ok: true, pesan: `${daftar.length} pengajuan direkap.` };
}
