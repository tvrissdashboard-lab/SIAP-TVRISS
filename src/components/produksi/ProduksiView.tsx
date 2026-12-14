import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clapperboard, Plus, Search, RefreshCw, ChevronRight, FileSpreadsheet } from 'lucide-react';
import { Pegawai, KatimAccessRecord } from '../../types';
import {
  DataProduksi, PengajuanProduksi, AksesProduksi, RingkasProduksi, LABEL_STATUS, WARNA_STATUS, StatusProduksi,
  daftarTanggal, URUTAN_TTD
, namaBergelar, templateRab } from '../../lib/produksi';
import { ProduksiDetail } from './ProduksiDetail';

type OnShow = (d: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
type Tab = 'perlu' | 'periksa' | 'saya' | 'semua';

export const ProduksiView: React.FC<{
  currentPegawai: Pegawai | null;
  namaPengguna: string;
  ringkas: RingkasProduksi | null;
  pegawaiList: Pegawai[];
  katimRecords: KatimAccessRecord[];
  onShowSuccess: OnShow;
  onRingkasBerubah: () => void;
  /** dipakai di halaman Kelola Produksi: langsung tampilkan semua */
  modeSemua?: boolean;
}> = ({ currentPegawai, namaPengguna, ringkas, pegawaiList, katimRecords, onShowSuccess, onRingkasBerubah, modeSemua }) => {
  const [daftar, setDaftar] = useState<PengajuanProduksi[]>([]);
  const [akses, setAkses] = useState<AksesProduksi[]>([]);
  const [dibuka, setDibuka] = useState<PengajuanProduksi | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState<StatusProduksi | ''>('');
  const [galat, setGalat] = useState<string | null>(null);
  const [sudahSetuju, setSudahSetuju] = useState<Set<string>>(new Set());

  const saya = currentPegawai?.id || null;
  const isUM = !!ringkas?.peran?.includes('UM');
  const admin = !!ringkas?.admin;
  const lihatSemua = !!ringkas?.lihatSemua;
  const punya = (r: string) => !!ringkas?.peran?.includes(r as never);
  const pemeriksa = ['VERIFIKATOR', 'BENDAHARA', 'OPERATOR_SAKTI', 'PPK', 'OPERATOR_PAJAK'].some(punya);
  const tungguPeriksaSaya = (p: PengajuanProduksi) =>
    (p.status === 'VERIFIKASI' && punya('VERIFIKATOR')) || (['CEK_BENDAHARA', 'PEMBAYARAN'].includes(p.status) && punya('BENDAHARA'))
    || (p.status === 'INPUT_SAKTI' && punya('OPERATOR_SAKTI')) || (p.status === 'CEK_PPK' && punya('PPK'))
    || (p.status === 'SELESAI' && !p.pajakSelesaiAt && p.berkasPajak.length > 0 && punya('OPERATOR_PAJAK'));
  const bolehRekap = !!ringkas?.admin || !!ringkas?.lihatSemua || isUM;
  const [bulanRekap, setBulanRekap] = useState(() => new Date().toISOString().slice(0, 7));
  const [rekapSibuk, setRekapSibuk] = useState(false);
  const [rekapPesan, setRekapPesan] = useState<string | null>(null);
  const unduhRekap = async () => {
    setRekapSibuk(true); setRekapPesan(null);
    try {
      const { unduhRekapBulanan } = await import('../../lib/produksiRekap');
      const h = await unduhRekapBulanan(bulanRekap, daftar);
      setRekapPesan(h.pesan);
    } catch (e) { setRekapPesan('Gagal membuat Excel: ' + (e as Error).message); }
    setRekapSibuk(false);
  };
  const [tab, setTab] = useState<Tab>(modeSemua ? 'semua' : (ringkas?.perluPeriksa ? 'periksa' : ringkas?.perluSetuju ? 'perlu' : isUM ? 'saya' : 'semua'));

  const muat = useCallback(async () => {
    setMemuat(true);
    const [d, a] = await Promise.all([DataProduksi.daftar(), DataProduksi.akses()]);
    const s = await DataProduksi.persetujuanUntuk(d.filter(p => p.status === 'DOKUMEN').map(p => p.id));
    setSudahSetuju(new Set(s.map(x => `${x.pengajuanId}|${x.peran}`)));
    setDaftar(d); setAkses(a); setMemuat(false);
  }, []);
  useEffect(() => { muat(); }, [muat]);

  const sayaPejabatBelumSetuju = (p: PengajuanProduksi) => {
    if (p.status !== 'DOKUMEN' || !saya) return false;
    const peranKu: [string | null | undefined, string][] = [[p.produserId, 'PRODUSER'], [p.katimId, 'KATIM'], [p.umId, 'UM'], [p.ppkId, 'PPK'], [p.bendaharaId, 'BENDAHARA']];
    return peranKu.some(([id, r]) => id === saya && !sudahSetuju.has(`${p.id}|${r}`));
  };

  const tampil = useMemo(() => {
    const k = cari.trim().toLowerCase();
    return daftar.filter(p => {
      if (tab === 'saya' && p.umId !== saya) return false;
      if (tab === 'perlu' && !sayaPejabatBelumSetuju(p)) return false;
      if (tab === 'periksa' && !tungguPeriksaSaya(p)) return false;
      if (status && p.status !== status) return false;
      if (k && !`${p.nomor} ${p.acara} ${p.nodinNomor || ''} ${p.umNama || ''} ${p.produserNama || ''} ${p.kodePembeda || ''}`.toLowerCase().includes(k)) return false;
      return true;
    });
  }, [daftar, tab, cari, status, saya, sudahSetuju]); // eslint-disable-line react-hooks/exhaustive-deps

  const buatBaru = async () => {
    if (!currentPegawai) return;
    setGalat(null);
    let ppkProgramId: string | null = null;
    try { ppkProgramId = localStorage.getItem('siap_ppk_program'); } catch { /* abaikan */ }
    const ppkPeran = akses.find(a => a.peran === 'PPK' && a.status === 'AKTIF');
    const idPpk = (ppkProgramId && pegawaiList.some(x => x.id === ppkProgramId)) ? ppkProgramId : ppkPeran?.employeeId;
    const ppkRec = idPpk ? { employeeId: idPpk, employeeNama: ppkPeran?.employeeId === idPpk ? ppkPeran.employeeNama : (katimRecords.find(k => k.employeeId === idPpk)?.employeeNama || ''), employeeNip: '' } : undefined;
    const bd = akses.find(a => a.peran === 'BENDAHARA' && a.status === 'AKTIF');
    const pg = (id?: string) => pegawaiList.find(x => x.id === id);
    const nm = (id?: string) => { const g = pg(id); return g ? namaBergelar(g.nama, g.gelarDepan, g.gelarBelakang) : ''; };
    const h = await DataProduksi.buat({
      umId: currentPegawai.id, umNama: namaBergelar(currentPegawai.nama, currentPegawai.gelarDepan, currentPegawai.gelarBelakang), umNip: currentPegawai.nip,
      acara: '', jumlahPaket: 1, tanggalProduksi: [], lokasiJenis: 'STUDIO', lokasi: 'Studio TVRI Sumsel',
      tanggalSurat: new Date().toISOString().slice(0, 10), jenisProduksi: 'REKAMAN', tanggalSiaran: [], rab: templateRab(),
      ppkId: ppkRec?.employeeId || null, ppkNama: nm(ppkRec?.employeeId) || ppkRec?.employeeNama || null, ppkNip: pg(ppkRec?.employeeId)?.nip || ppkRec?.employeeNip || null, ppkJabatan: 'PPK-Program',
      bendaharaId: bd?.employeeId || null, bendaharaNama: nm(bd?.employeeId) || bd?.employeeNama || null, bendaharaNip: pg(bd?.employeeId)?.nip || bd?.employeeNip || null
    });
    if (!h.success || !h.data) { setGalat(h.message); return; }
    await DataProduksi.catat(h.data.id, 'DIBUAT', currentPegawai.nama, 'UM', `Nomor ${h.data.nomor}`);
    setDibuka(h.data); muat(); onRingkasBerubah();
  };

  const tabs: { k: Tab; label: string; tampil: boolean; jumlah?: number }[] = [
    { k: 'periksa', label: 'Perlu tindakan saya', tampil: !modeSemua && pemeriksa, jumlah: ringkas?.perluPeriksa || 0 },
    { k: 'perlu', label: 'Perlu persetujuan saya', tampil: !modeSemua, jumlah: ringkas?.perluSetuju || 0 },
    { k: 'saya', label: 'Pengajuan saya (UM)', tampil: !modeSemua && isUM },
    { k: 'semua', label: lihatSemua ? 'Semua pengajuan' : 'Yang bisa saya lihat', tampil: true }
  ];
  // Bila peran berubah (mis. ganti persona demo) dan tab aktif tidak lagi tersedia, pindah ke tab yang ada
  const kunciTab = tabs.filter(t => t.tampil).map(t => t.k).join(',');
  useEffect(() => {
    const ada = tabs.filter(t => t.tampil);
    if (!ada.some(t => t.k === tab)) setTab((ringkas?.perluPeriksa && ada.some(t => t.k === 'periksa') ? 'periksa' : ringkas?.perluSetuju && ada.some(t => t.k === 'perlu') ? 'perlu' : ada[0].k));
  }, [kunciTab]); // eslint-disable-line react-hooks/exhaustive-deps

  if (dibuka) {
    return <ProduksiDetail awal={dibuka} currentPegawai={currentPegawai} namaPengguna={namaPengguna} adminProduksi={admin}
      pegawaiList={pegawaiList} katimRecords={katimRecords} akses={akses} peranProduksi={ringkas?.peran || []}
      onKembali={() => { setDibuka(null); muat(); onRingkasBerubah(); }} onBerubah={onRingkasBerubah} onShowSuccess={onShowSuccess} />;
  }



  return (
    <div className="space-y-5 animate-fade-in">
      {!modeSemua && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><Clapperboard className="w-5 h-5 text-blue-800" />Pengajuan Produksi</h2>
            <p className="text-xs text-slate-500">1 acara = 1 pengajuan. Dari perencanaan (T1) sampai pembayaran & arsip Google Drive (T12).</p>
          </div>
          {isUM && <button onClick={buatBaru} className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-950 bg-amber-400 hover:bg-amber-300 rounded-xl px-4 py-2.5 shadow cursor-pointer"><Plus className="w-4 h-4" />Pengajuan baru</button>}
        </div>
      )}
      {galat && <div className="text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3">{galat}</div>}
      {bolehRekap && (
        <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs">
          <FileSpreadsheet className="w-4 h-4 text-emerald-700" /><b className="text-slate-800">Rekap bulanan Excel</b>
          <input type="month" value={bulanRekap} onChange={(e) => setBulanRekap(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1 text-xs" />
          <button onClick={unduhRekap} disabled={rekapSibuk || !bulanRekap} className="inline-flex items-center gap-1.5 font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg px-3 py-1.5 cursor-pointer disabled:opacity-40">{rekapSibuk ? 'Menyusun…' : 'Unduh Excel'}</button>
          <span className="text-slate-500">{rekapPesan || 'Berdasarkan tanggal produksi; pengajuan dibatalkan tidak ikut.'}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-slate-100">
          {tabs.filter(t => t.tampil).map(t => (
            <button key={t.k} onClick={() => setTab(t.k)} className={`text-xs font-bold rounded-lg px-3 py-1.5 cursor-pointer ${tab === t.k ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {t.label}{t.jumlah ? <span className="ml-1.5 bg-amber-400 text-blue-950 rounded-full px-1.5">{t.jumlah}</span> : null}
            </button>
          ))}
          <div className="flex-1" />
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusProduksi | '')} className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5">
            <option value="">Semua status</option>
            {(Object.keys(LABEL_STATUS) as StatusProduksi[]).map(s => <option key={s} value={s}>{LABEL_STATUS[s]}</option>)}
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari acara, nomor, Nodin…" className="text-xs bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-2 py-1.5 w-52" />
          </div>
          <button onClick={muat} className="p-1.5 text-slate-500 hover:text-blue-900 cursor-pointer" title="Muat ulang"><RefreshCw className={`w-4 h-4 ${memuat ? 'animate-spin' : ''}`} /></button>
        </div>
        {memuat ? <div className="p-8 text-center text-xs text-slate-400">Memuat…</div> : tampil.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">{tab === 'perlu' ? 'Tidak ada yang menunggu persetujuan Anda.' : tab === 'periksa' ? 'Tidak ada pengajuan yang menunggu tindakan Anda.' : 'Belum ada pengajuan.'}</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {tampil.map(p => (
              <li key={p.id}>
                <button onClick={() => setDibuka(p)} className="w-full text-left px-4 py-3 hover:bg-blue-50/40 flex items-center gap-3 cursor-pointer">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 truncate">{p.acara || '(belum diisi)'}</span>
                      <span className={`text-[10px] font-bold border rounded-full px-2 py-0.5 ${WARNA_STATUS[p.status]}`}>{LABEL_STATUS[p.status]}</span>
                      {p.status === 'SELESAI' && p.berkasPajak.length > 0 && <span className={`text-[10px] font-bold border rounded-full px-2 py-0.5 ${p.pajakSelesaiAt ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-violet-50 text-violet-800 border-violet-300'}`}>{p.pajakSelesaiAt ? 'Pajak diproses' : 'Menunggu Operator Pajak'}</span>}
                      {tungguPeriksaSaya(p) && <span className="text-[10px] font-bold bg-violet-600 text-white rounded-full px-2 py-0.5">Perlu tindakan Anda</span>}
                      {sayaPejabatBelumSetuju(p) && <span className="text-[10px] font-bold bg-amber-400 text-blue-950 rounded-full px-2 py-0.5">Perlu tindakan Anda</span>}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      <span className="font-mono">{p.nomor}</span> · {daftarTanggal(p.tanggalProduksi)} · UM {p.umNama || '-'} · Produser {p.produserNama || '-'}{p.nodinNomor ? ` · Nodin ${p.nodinNomor}` : ''}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!modeSemua && <p className="text-[11px] text-slate-400">Alur lengkap T1–T12 sudah tersedia. {URUTAN_TTD.length} pejabat menyetujui di setiap produksi.</p>}
    </div>
  );
};
