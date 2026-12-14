import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldCheck, UserPlus, UserMinus, Settings2, Archive, PlugZap, CalendarCheck2 } from 'lucide-react';
import { BEZETTING_URL_BAWAAN, ambilHari } from '../../lib/bezetting';
import { supabase } from '../../lib/supabase';
import { Pegawai, KatimAccessRecord } from '../../types';
import { DataProduksi, AksesProduksi, PeranProduksi, LABEL_PERAN, RingkasProduksi } from '../../lib/produksi';
import { RilisFiturCard } from '../RilisFiturCard';
import { ProduksiView } from './ProduksiView';
import { DashboardProduksi } from './DashboardProduksi';

type OnShow = (d: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm';
const PERAN_BISA: PeranProduksi[] = ['UM', 'PRODUSER', 'PPK', 'BENDAHARA', 'VERIFIKATOR', 'OPERATOR_SAKTI', 'OPERATOR_PAJAK'];

/** Halaman Admin Produksi: hak peran, tanggal rilis, dan pemantauan semua pengajuan. */
export const KelolaProduksiView: React.FC<{
  currentPegawai: Pegawai | null;
  namaPengguna: string;
  ringkas: RingkasProduksi | null;
  pegawaiList: Pegawai[];
  katimRecords: KatimAccessRecord[];
  onShowSuccess: OnShow;
  onRingkasBerubah: () => void;
}> = (props) => {
  const { namaPengguna, pegawaiList, onShowSuccess } = props;
  const [tab, setTab] = useState<'dasbor' | 'peran' | 'pantau' | 'arsip' | 'rilis'>('dasbor');
  const [akses, setAkses] = useState<AksesProduksi[]>([]);
  const [peg, setPeg] = useState('');
  const [peran, setPeran] = useState<PeranProduksi>('UM');
  const [label, setLabel] = useState('');
  const [pesan, setPesan] = useState<string | null>(null);
  const aktif = useMemo(() => pegawaiList.filter(x => x.aktif !== false).sort((a, b) => a.nama.localeCompare(b.nama, 'id')), [pegawaiList]);

  const muat = useCallback(async () => setAkses(await DataProduksi.akses()), []);
  useEffect(() => { muat(); }, [muat]);

  const beri = async () => {
    const g = pegawaiList.find(x => x.id === peg);
    if (!g) { setPesan('Pilih pegawai.'); return; }
    const h = await DataProduksi.beriAkses({ employeeId: g.id, employeeNama: g.nama, employeeNip: g.nip, peran, jabatanLabel: null, grantedBy: namaPengguna }, namaPengguna);
    setPesan(h.success ? null : h.message);
    if (h.success) { setPeg(''); setLabel(''); muat(); props.onRingkasBerubah(); onShowSuccess({ title: 'Hak Diberikan', message: `${g.nama} sebagai ${LABEL_PERAN[peran]}.`, type: 'success', badge: 'PRODUKSI' }); }
  };
  const cabut = async (a: AksesProduksi) => {
    if (!window.confirm(`Cabut hak ${LABEL_PERAN[a.peran]} dari ${a.employeeNama}?`)) return;
    const h = await DataProduksi.cabutAkses(a.id, namaPengguna);
    if (!h.success) setPesan(h.message); else { muat(); props.onRingkasBerubah(); }
  };

  const aktifList = akses.filter(a => a.status === 'AKTIF');

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><Settings2 className="w-5 h-5 text-blue-800" />Kelola Produksi</h2>
        <p className="text-xs text-slate-500">Khusus Admin Produksi & Super Admin. Admin SDM tidak bisa melihat halaman ini.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {([['dasbor', 'Dashboard'], ['peran', 'Hak peran'], ['pantau', 'Pantau semua pengajuan'], ['arsip', 'Arsip & Bezetting'], ['rilis', 'Rilis fitur']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`text-xs font-bold rounded-lg px-3 py-1.5 cursor-pointer ${tab === k ? 'bg-blue-900 text-white' : 'text-slate-600 bg-white border border-slate-200 hover:bg-slate-50'}`}>{l}</button>
        ))}
      </div>

      {tab === 'peran' && (
        <div className="grid lg:grid-cols-5 gap-5">
          <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><UserPlus className="w-4 h-4 text-blue-800" />Beri hak peran</h3>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Pegawai</label>
              <select value={peg} onChange={(e) => setPeg(e.target.value)} className={inputCls}><option value="">— pilih —</option>{aktif.map(x => <option key={x.id} value={x.id}>{x.nama}</option>)}</select></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Peran</label>
              <select value={peran} onChange={(e) => setPeran(e.target.value as PeranProduksi)} className={inputCls}>{PERAN_BISA.map(r => <option key={r} value={r}>{LABEL_PERAN[r]}</option>)}</select></div>
            <p className="text-[11px] text-slate-500">UM dan Produser boleh beberapa orang. PPK, Bendahara, Verifikator, Operator SAKTI, dan Operator Pajak masing-masing 1 orang aktif.<br /><b>PPK di sini = Pejabat Pembuat Komitmen</b> (memeriksa di T10). Penanda tangan <i>PPK-Program</i> (RAB, Kuitansi, Realisasi) dipilih UM di form pengajuan — bisa pejabat PPK ini, Ketua Tim, atau pegawai lain.</p>
            {pesan && <p className="text-xs font-semibold text-rose-700">{pesan}</p>}
            <button onClick={beri} className="w-full text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2.5 cursor-pointer">Beri hak</button>
          </div>
          <div className="lg:col-span-3 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-blue-800" />Pemegang peran aktif</h3>
            {aktifList.length === 0 ? <p className="text-xs text-slate-400 italic">Belum ada.</p> : (
              <ul className="divide-y divide-slate-100">
                {aktifList.map(a => (
                  <li key={a.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0"><div className="text-sm font-bold text-slate-900 truncate">{a.employeeNama}</div>
                      <div className="text-[11px] text-slate-500">{LABEL_PERAN[a.peran]}{a.jabatanLabel ? ` · ${a.jabatanLabel}` : ''}</div></div>
                    <button onClick={() => cabut(a)} className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 border border-rose-200 rounded-lg px-2 py-1 cursor-pointer"><UserMinus className="w-3 h-3" />Cabut</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'dasbor' && <DashboardProduksi onBukaPantau={() => setTab('pantau')} />}
      {tab === 'pantau' && <ProduksiView {...props} modeSemua />}

      {tab === 'arsip' && <div className="space-y-4"><ArsipDriveCard namaPengguna={namaPengguna} onShowSuccess={onShowSuccess} /><BezettingCard namaPengguna={namaPengguna} onShowSuccess={onShowSuccess} /></div>}

      {tab === 'rilis' && (
        <RilisFiturCard kunci="PRODUKSI_RILIS" judul="Rilis Fitur Pengajuan Produksi" namaFitur="menu Pengajuan Produksi"
          pengguna="UM, pejabat, dan Kepala Stasiun" admin="Admin Produksi" adminName={namaPengguna} onShowSuccess={onShowSuccess} />
      )}
    </div>
  );
};

/** Setelan alamat Apps Script tempat arsip PDF dikirim (Google Drive). */
const ArsipDriveCard: React.FC<{ namaPengguna: string; onShowSuccess: OnShow }> = ({ namaPengguna, onShowSuccess }) => {
  const [url, setUrl] = useState('');
  const [awal, setAwal] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => { DataProduksi.urlArsip().then(u => { setUrl(u); setAwal(u); }); }, []);
  const sah = url.trim().startsWith('demo://') || /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url.trim());
  const uji = async () => { setSibuk(true); setPesan(null); const h = await DataProduksi.ujiArsip(url.trim()); setPesan({ ok: h.ok, t: h.pesan }); setSibuk(false); };
  const simpan = async () => {
    setSibuk(true); setPesan(null);
    const h = await DataProduksi.simpanUrlArsip(url, namaPengguna);
    setSibuk(false);
    if (!h.ok) { setPesan({ ok: false, t: h.pesan || 'Gagal.' }); return; }
    setAwal(url.trim());
    onShowSuccess({ title: 'Alamat Arsip Tersimpan', message: 'PDF produksi yang selesai akan dikirim ke Google Drive ini.', type: 'success', badge: 'ARSIP' });
  };
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 max-w-3xl">
      <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Archive className="w-4 h-4 text-blue-800" />Arsip Google Drive (T12)</h3>
      <p className="text-xs text-slate-600">Setelah Bendahara menandai pembayaran selesai, SIAP membuat 1 PDF arsip (lembar penyelesaian + berkas gabungan + bukti bayar) dan mengirimnya ke Google Drive lewat <b>Apps Script</b>. Cara memasang skripnya ada di <b>PANDUAN_PRODUKSI_TAHAP_C.md</b>.</p>
      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">Alamat Web App Apps Script</label>
        <input value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls + ' font-mono text-xs'} placeholder="https://script.google.com/macros/s/xxxxxxxx/exec" />
        {url && !sah && <p className="text-[11px] text-rose-600 mt-1">Alamat harus berbentuk https://script.google.com/macros/s/…/exec</p>}
      </div>
      {pesan && <div className={`text-xs font-semibold rounded-xl p-3 border ${pesan.ok ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>{pesan.t}</div>}
      <div className="flex flex-wrap justify-end gap-2">
        <button onClick={uji} disabled={sibuk || !sah} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-white hover:bg-blue-50 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><PlugZap className="w-3.5 h-3.5" />Tes koneksi</button>
        <button onClick={simpan} disabled={sibuk || !sah || url.trim() === awal} className="text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40">Simpan alamat</button>
      </div>
      <p className="text-[11px] text-slate-500">Saat rilis ke arsiparis: pasang skrip yang sama di akun Google arsiparis, lalu ganti alamat di sini. Arsip lama tetap ada di Drive sebelumnya.</p>
    </div>
  );
};

/** Alamat Apps Script bezetting untuk cek bentrok (Tahap D). Kosong = sama dengan dashboard. */
const BezettingCard: React.FC<{ namaPengguna: string; onShowSuccess: OnShow }> = ({ namaPengguna, onShowSuccess }) => {
  const [url, setUrl] = useState('');
  const [awal, setAwal] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', 'PRODUKSI_BEZETTING_URL').maybeSingle()
      .then(({ data }) => { const v = ((data as { value?: string } | null)?.value || '').trim(); setUrl(v); setAwal(v); });
  }, []);
  const dipakai = url.trim() || BEZETTING_URL_BAWAAN;
  const sah = !url.trim() || /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url.trim());
  const uji = async () => {
    setSibuk(true); setPesan(null);
    try {
      const n = new Date(); const t = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
      const h = await ambilHari(dipakai, t);
      setPesan(h.ok && h.day ? { ok: true, t: `Tersambung. Hari ini (${h.day.hari} ${h.day.tgl}): ${h.day.progs?.length || 0} acara di bezetting.` } : { ok: false, t: h.error || 'Data hari ini tidak tersedia.' });
    } catch (e) { setPesan({ ok: false, t: 'Tidak bisa menghubungi: ' + (e as Error).message }); }
    setSibuk(false);
  };
  const simpan = async () => {
    setSibuk(true); setPesan(null);
    const { error } = await supabase.from('app_settings').upsert({ key: 'PRODUKSI_BEZETTING_URL', value: url.trim(), updated_at: new Date().toISOString(), updated_by: namaPengguna });
    setSibuk(false);
    if (error) { setPesan({ ok: false, t: error.message }); return; }
    setAwal(url.trim());
    onShowSuccess({ title: 'Alamat Bezetting Tersimpan', message: 'Cek bentrok memakai alamat ini.', type: 'success', badge: 'BEZETTING' });
  };
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 max-w-3xl">
      <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><CalendarCheck2 className="w-4 h-4 text-blue-800" />Bezetting untuk cek bentrok</h3>
      <p className="text-xs text-slate-600">SIAP membaca jadwal dari Apps Script bezetting yang sama dengan panel dashboard, lalu memperingatkan UM bila studio atau orang yang sama sudah terjadwal di jam yang sama. Kosongkan untuk memakai alamat bawaan (sama dengan dashboard).</p>
      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">Alamat Web App bezetting (opsional)</label>
        <input value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls + ' font-mono text-xs'} placeholder={BEZETTING_URL_BAWAAN} />
        {!sah && <p className="text-[11px] text-rose-600 mt-1">Alamat harus berbentuk https://script.google.com/macros/s/…/exec</p>}
      </div>
      {pesan && <div className={`text-xs font-semibold rounded-xl p-3 border ${pesan.ok ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>{pesan.t}</div>}
      <div className="flex flex-wrap justify-end gap-2">
        <button onClick={uji} disabled={sibuk || !sah} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-white hover:bg-blue-50 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><PlugZap className="w-3.5 h-3.5" />Tes koneksi</button>
        <button onClick={simpan} disabled={sibuk || !sah || url.trim() === awal} className="text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40">Simpan alamat</button>
      </div>
    </div>
  );
};
