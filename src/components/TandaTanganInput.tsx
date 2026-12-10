import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PenLine, Upload, Eraser, Check } from 'lucide-react';

/** Ukuran kanvas tetap supaya hasil tanda tangan di PDF selalu proporsional. */
const LEBAR = 560;
const TINGGI = 200;

const KOTAK_TRANSPARAN: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg,#e2e8f0 25%,transparent 25%),linear-gradient(-45deg,#e2e8f0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e2e8f0 75%),linear-gradient(-45deg,transparent 75%,#e2e8f0 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
  backgroundColor: '#fff'
};

/** Ubah foto tanda tangan (latar putih) menjadi PNG transparan, dipusatkan dan diperkecil. */
export async function fotoKeTandaTangan(file: File, ambang: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img: HTMLImageElement = await new Promise((resolve, reject) => {
      const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('Gambar tidak bisa dibaca.')); i.src = url;
    });
    const skala = Math.min(1, 1200 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * skala)), h = Math.max(1, Math.round(img.height * skala));
    const kerja = document.createElement('canvas'); kerja.width = w; kerja.height = h;
    const ctx = kerja.getContext('2d')!; ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const terang = 0.299 * data.data[i] + 0.587 * data.data[i + 1] + 0.114 * data.data[i + 2];
        if (terang >= ambang) { data.data[i + 3] = 0; }          // latar -> transparan
        else {
          // goresan: tarik warnanya ke biru-hitam pekat dengan transparansi halus di tepi
          const a = Math.min(255, Math.round((ambang - terang) / ambang * 255 * 1.6));
          data.data[i] = 15; data.data[i + 1] = 23; data.data[i + 2] = 42; data.data[i + 3] = a;
          if (a > 40) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        }
      }
    }
    if (maxX < 0) throw new Error('Tanda tangan tidak terdeteksi. Coba naikkan ketajaman atau gunakan foto yang lebih terang.');
    ctx.putImageData(data, 0, 0);
    // potong pinggir kosong, lalu tempatkan di tengah kanvas LEBAR x TINGGI
    const cw = maxX - minX + 1, ch = maxY - minY + 1;
    const hasil = document.createElement('canvas'); hasil.width = LEBAR; hasil.height = TINGGI;
    const k = Math.min((LEBAR - 40) / cw, (TINGGI - 30) / ch, 3);
    const dw = cw * k, dh = ch * k;
    hasil.getContext('2d')!.drawImage(kerja, minX, minY, cw, ch, (LEBAR - dw) / 2, (TINGGI - dh) / 2, dw, dh);
    return hasil.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface Props {
  /** Tanda tangan yang sudah tersimpan (data URL) atau null. */
  tersimpan: string | null;
  /** Dipanggil saat pengguna menekan "Simpan tanda tangan". */
  onSimpan: (dataUrl: string) => Promise<void> | void;
  menyimpan?: boolean;
}

export const TandaTanganInput: React.FC<Props> = ({ tersimpan, onSimpan, menyimpan }) => {
  const [mode, setMode] = useState<'gambar' | 'foto'>('gambar');
  const [mengubah, setMengubah] = useState(!tersimpan);
  const [hasil, setHasil] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);

  // ---- kanvas
  const kanvasRef = useRef<HTMLCanvasElement>(null);
  const menggambar = useRef(false);
  const terakhir = useRef<{ x: number; y: number } | null>(null);
  const adaGoresan = useRef(false);

  const bersihkanKanvas = useCallback(() => {
    const c = kanvasRef.current; if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    adaGoresan.current = false; setHasil(null);
  }, []);

  useEffect(() => { if (mode === 'gambar' && mengubah) bersihkanKanvas(); }, [mode, mengubah, bersihkanKanvas]);

  const tengah = useRef<{ x: number; y: number } | null>(null);
  const titikXY = (clientX: number, clientY: number) => {
    const c = kanvasRef.current!; const r = c.getBoundingClientRect();
    return { x: (clientX - r.left) * (c.width / r.width), y: (clientY - r.top) * (c.height / r.height) };
  };
  const gayaGaris = (ctx: CanvasRenderingContext2D, tekanan: number) => {
    ctx.strokeStyle = '#0f172a'; ctx.fillStyle = '#0f172a'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = 2 + tekanan * 2.5;
  };
  const mulai = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault(); (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    const p = titikXY(e.clientX, e.clientY);
    const ctx = kanvasRef.current!.getContext('2d')!;
    const tekanan = e.pressure && e.pressure > 0 ? e.pressure : 0.5;
    gayaGaris(ctx, tekanan);
    ctx.beginPath(); ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); // titik awal (ketukan)
    menggambar.current = true; terakhir.current = p; tengah.current = p; adaGoresan.current = true; setPesan(null);
  };
  const gerak = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!menggambar.current) return; e.preventDefault();
    const ctx = kanvasRef.current!.getContext('2d')!;
    // ambil semua titik yang terlewat antar frame agar garis tidak patah-patah
    const native = e.nativeEvent as PointerEvent;
    const daftar = typeof native.getCoalescedEvents === 'function' && native.getCoalescedEvents().length > 0 ? native.getCoalescedEvents() : [native];
    for (const ev of daftar) {
      const p = titikXY(ev.clientX, ev.clientY); const t = terakhir.current!; const m = tengah.current!;
      const mid = { x: (t.x + p.x) / 2, y: (t.y + p.y) / 2 };
      gayaGaris(ctx, ev.pressure && ev.pressure > 0 ? ev.pressure : 0.5);
      // kurva berkesinambungan: dari titik tengah sebelumnya, berbelok di titik terakhir, berakhir di titik tengah baru
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.quadraticCurveTo(t.x, t.y, mid.x, mid.y); ctx.stroke();
      terakhir.current = p; tengah.current = mid;
    }
  };
  const selesai = () => {
    if (!menggambar.current) return;
    const ctx = kanvasRef.current!.getContext('2d')!; const t = terakhir.current, m = tengah.current;
    if (t && m) { gayaGaris(ctx, 0.5); ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(t.x, t.y); ctx.stroke(); }
    menggambar.current = false; terakhir.current = null; tengah.current = null;
    if (adaGoresan.current) setHasil(potongDanPusatkan(kanvasRef.current!));
  };

  // ---- foto
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [ambang, setAmbang] = useState(200);
  useEffect(() => {
    if (!fotoFile) return; let batal = false;
    fotoKeTandaTangan(fotoFile, ambang)
      .then(d => { if (!batal) { setHasil(d); setPesan(null); } })
      .catch(err => { if (!batal) { setHasil(null); setPesan(err.message); } });
    return () => { batal = true; };
  }, [fotoFile, ambang]);

  const simpan = async () => {
    if (!hasil) { setPesan('Buat atau unggah tanda tangan terlebih dahulu.'); return; }
    await onSimpan(hasil); setMengubah(false); setHasil(null); setFotoFile(null);
  };

  if (!mengubah && tersimpan) {
    return (
      <div className="flex items-center justify-between gap-3 border border-emerald-200 bg-emerald-50/60 rounded-xl p-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src={tersimpan} alt="Tanda tangan tersimpan" className="h-14 bg-white rounded border border-slate-200 px-2" style={KOTAK_TRANSPARAN} />
          <div className="text-xs"><div className="font-bold text-emerald-900">Tanda tangan tersimpan</div><div className="text-slate-500">Dipakai otomatis pada formulir.</div></div>
        </div>
        <button type="button" onClick={() => { setMengubah(true); setHasil(null); setFotoFile(null); }} className="text-xs font-bold text-blue-800 border border-blue-300 bg-white hover:bg-blue-50 rounded-lg px-3 py-1.5 cursor-pointer">Ganti</button>
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-xl p-3 space-y-3 bg-white">
      <div className="flex gap-2 text-xs font-bold">
        <button type="button" onClick={() => { setMode('gambar'); setHasil(null); setPesan(null); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer ${mode === 'gambar' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><PenLine className="w-3.5 h-3.5" />Gambar langsung</button>
        <button type="button" onClick={() => { setMode('foto'); setHasil(null); setPesan(null); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer ${mode === 'foto' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><Upload className="w-3.5 h-3.5" />Unggah foto</button>
      </div>

      {mode === 'gambar' ? (
        <div className="space-y-2">
          <canvas
            ref={kanvasRef} width={LEBAR} height={TINGGI}
            onPointerDown={mulai} onPointerMove={gerak} onPointerUp={selesai} onPointerCancel={selesai} onPointerLeave={selesai}
            className="w-full rounded-lg border border-dashed border-slate-400 touch-none cursor-crosshair"
            style={{ ...KOTAK_TRANSPARAN, aspectRatio: `${LEBAR} / ${TINGGI}` }}
          />
          <div className="flex justify-between items-center text-[11px] text-slate-500">
            <span>Tanda tangani di dalam kotak dengan jari, stylus, atau mouse.</span>
            <button type="button" onClick={bersihkanKanvas} className="flex items-center gap-1 font-bold text-rose-700 cursor-pointer"><Eraser className="w-3.5 h-3.5" />Hapus</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <input type="file" accept="image/*" onChange={(e) => setFotoFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:text-white file:px-3 file:py-1.5 file:font-bold file:cursor-pointer" />
          <p className="text-[11px] text-slate-500">Gunakan foto tanda tangan di kertas putih polos, cahaya merata, tanda tangan di tengah. Latar putih dihapus otomatis.</p>
          {fotoFile && (
            <label className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
              Ketajaman
              <input type="range" min={120} max={245} value={ambang} onChange={(e) => setAmbang(parseInt(e.target.value, 10))} className="flex-1" />
            </label>
          )}
          {hasil && <img src={hasil} alt="Pratinjau" className="w-full max-w-sm rounded-lg border border-slate-200" style={KOTAK_TRANSPARAN} />}
        </div>
      )}

      {pesan && <p className="text-xs font-semibold text-rose-700">{pesan}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={simpan} disabled={!hasil || menyimpan} className="flex items-center gap-1.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-lg px-4 py-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"><Check className="w-3.5 h-3.5" />{menyimpan ? 'Menyimpan…' : 'Simpan tanda tangan'}</button>
        {tersimpan && <button type="button" onClick={() => { setMengubah(false); setHasil(null); setFotoFile(null); }} className="text-xs font-bold text-slate-600 border border-slate-300 rounded-lg px-4 py-2 cursor-pointer">Batal</button>}
      </div>
    </div>
  );
};

/** Potong ruang kosong di sekitar goresan lalu pusatkan pada kanvas LEBAR x TINGGI. */
function potongDanPusatkan(c: HTMLCanvasElement): string {
  const ctx = c.getContext('2d')!; const { width: w, height: h } = c;
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 20) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  if (maxX < 0) return c.toDataURL('image/png');
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const out = document.createElement('canvas'); out.width = LEBAR; out.height = TINGGI;
  const k = Math.min((LEBAR - 40) / cw, (TINGGI - 30) / ch, 2);
  out.getContext('2d')!.drawImage(c, minX, minY, cw, ch, (LEBAR - cw * k) / 2, (TINGGI - ch * k) / 2, cw * k, ch * k);
  return out.toDataURL('image/png');
}
