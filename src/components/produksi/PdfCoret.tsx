import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { PenLine, Highlighter, Undo2, Eraser, Loader2 } from 'lucide-react';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

/** Warna pembeda coretan per pemeriksa (pena tegas, stabilo transparan warna yang sama) */
export type PeranCoret = 'VERIFIKATOR' | 'BENDAHARA' | 'PPK';
export const WARNA_CORET: Record<PeranCoret, { label: string; r: number; g: number; b: number; nama: string; kelas: string }> = {
  VERIFIKATOR: { label: 'Verifikator', nama: 'merah', r: 220, g: 38, b: 38, kelas: 'bg-red-600' },
  BENDAHARA: { label: 'Bendahara', nama: 'hijau', r: 22, g: 163, b: 74, kelas: 'bg-green-600' },
  PPK: { label: 'PPK', nama: 'biru', r: 37, g: 99, b: 235, kelas: 'bg-blue-600' },
};
import { DataProduksi } from '../../lib/produksi';

/**
 * Penampil PDF dengan alat coret (warna per pemeriksa: Verifikator merah, Bendahara hijau, PPK biru) untuk Verifikator/Bendahara.
 * Coretan disimpan sebagai garis vektor ke salinan PDF (berkas asli tidak diubah).
 */
type Titik = [number, number];                       // koordinat 0..1 dari kiri-atas halaman
interface Goresan { alat: 'pena' | 'stabilo'; titik: Titik[] }
export interface PdfCoretHandle { adaCoretan: () => boolean; buatPdfCoretan: () => Promise<Uint8Array | null> }

const LEBAR = 820;

export const PdfCoret = forwardRef<PdfCoretHandle, { path: string; bisaCoret: boolean; peran?: PeranCoret; namaPemeriksa?: string }>(({ path, bisaCoret, peran = 'VERIFIKATOR', namaPemeriksa }, ref) => {
  const W = WARNA_CORET[peran];
  const [halaman, setHalaman] = useState<{ w: number; h: number; url: string }[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [alat, setAlat] = useState<'pena' | 'stabilo'>('pena');
  const goresan = useRef<Goresan[][]>([]);
  const [versi, setVersi] = useState(0);
  const asli = useRef<Uint8Array | null>(null);
  const kanvas = useRef<(HTMLCanvasElement | null)[]>([]);
  const aktif = useRef<{ hal: number; g: Goresan } | null>(null);

  useEffect(() => {
    let batal = false;
    (async () => {
      setMemuat(true); setGalat(null);
      try {
        const bytes = await DataProduksi.ambilBerkas(path);
        if (!bytes) throw new Error('Berkas tidak dapat diunduh.');
        asli.current = bytes;
        const pdfjs = await import('pdfjs-dist');
        const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
        const hasil: { w: number; h: number; url: string }[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const pg = await doc.getPage(i);
          const v0 = pg.getViewport({ scale: 1 });
          const vp = pg.getViewport({ scale: (LEBAR / v0.width) * 1.5 });
          const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
          await pg.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          hasil.push({ w: LEBAR, h: Math.round(LEBAR * v0.height / v0.width), url: c.toDataURL('image/jpeg', 0.85) });
          if (batal) return;
        }
        goresan.current = hasil.map(() => []);
        setHalaman(hasil);
      } catch (e) { if (!batal) setGalat((e as Error).message); }
      if (!batal) setMemuat(false);
    })();
    return () => { batal = true; };
  }, [path]);

  const gambarUlang = useCallback((i: number) => {
    const c = kanvas.current[i]; if (!c) return;
    const ctx = c.getContext('2d')!; ctx.clearRect(0, 0, c.width, c.height);
    for (const g of goresan.current[i] || []) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = g.alat === 'pena' ? `rgba(${W.r},${W.g},${W.b},0.95)` : `rgba(${W.r},${W.g},${W.b},0.3)`;
      ctx.lineWidth = g.alat === 'pena' ? 2.2 : 14;
      ctx.beginPath();
      g.titik.forEach(([x, y], k) => { const px = x * c.width, py = y * c.height; if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
      ctx.stroke();
    }
  }, [W]);
  useEffect(() => { halaman.forEach((_, i) => gambarUlang(i)); }, [halaman, versi, gambarUlang]);

  const xy = (e: React.PointerEvent<HTMLCanvasElement>): Titik => {
    const r = (e.target as HTMLCanvasElement).getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const mulai = (i: number) => (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!bisaCoret) return;
    e.preventDefault(); (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    const g: Goresan = { alat, titik: [xy(e)] };
    goresan.current[i].push(g); aktif.current = { hal: i, g };
  };
  const gerak = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!aktif.current) return; e.preventDefault();
    aktif.current.g.titik.push(xy(e)); gambarUlang(aktif.current.hal);
  };
  const selesai = () => { if (aktif.current) { aktif.current = null; setVersi(v => v + 1); } };

  const urungkan = () => {
    for (let i = goresan.current.length - 1; i >= 0; i--) if (goresan.current[i].length) { goresan.current[i].pop(); break; }
    setVersi(v => v + 1);
  };
  const hapusSemua = () => { if (window.confirm('Hapus semua coretan?')) { goresan.current = goresan.current.map(() => []); setVersi(v => v + 1); } };
  const jumlah = goresan.current.reduce((s, h) => s + h.length, 0);

  useImperativeHandle(ref, () => ({
    adaCoretan: () => goresan.current.some(h => h.length > 0),
    buatPdfCoretan: async () => {
      if (!asli.current || !goresan.current.some(h => h.length)) return null;
      const doc = await PDFDocument.load(asli.current, { ignoreEncryption: true });
      const warna = rgb(W.r / 255, W.g / 255, W.b / 255);
      const huruf = await doc.embedFont(StandardFonts.HelveticaBold);
      const urutan = (['VERIFIKATOR', 'BENDAHARA', 'PPK'] as PeranCoret[]).indexOf(peran);
      doc.getPages().forEach((pg, i) => {
        if ((goresan.current[i] || []).length) {
          // keterangan warna kecil di pojok kanan atas halaman yang dicoret
          const { width: w0, height: h0 } = pg.getSize();
          const teks = `Coretan ${W.label}${namaPemeriksa ? ' - ' + namaPemeriksa : ''}`;
          const tw = huruf.widthOfTextAtSize(teks, 7);
          const y = h0 - 10 - urutan * 10;
          pg.drawRectangle({ x: w0 - tw - 22, y: y - 1, width: 7, height: 7, color: warna });
          pg.drawText(teks, { x: w0 - tw - 12, y, size: 7, font: huruf, color: warna });
        }
        const { width: w, height: h } = pg.getSize();
        for (const g of goresan.current[i] || []) {
          for (let k = 1; k < g.titik.length; k++) {
            const [x1, y1] = g.titik[k - 1], [x2, y2] = g.titik[k];
            pg.drawLine({
              start: { x: x1 * w, y: h - y1 * h }, end: { x: x2 * w, y: h - y2 * h },
              thickness: g.alat === 'pena' ? 1.4 : 9, color: warna,
              opacity: g.alat === 'pena' ? 1 : 0.3, lineCap: 1
            });
          }
          if (g.titik.length === 1 && g.alat === 'pena') pg.drawCircle({ x: g.titik[0][0] * w, y: h - g.titik[0][1] * h, size: 1.2, color: warna });
        }
      });
      return await doc.save();
    }
  }), [W, peran, namaPemeriksa]);

  if (memuat) return <div className="flex items-center gap-2 text-xs text-slate-500 p-6"><Loader2 className="w-4 h-4 animate-spin" />Memuat berkas…</div>;
  if (galat) return <div className="text-xs font-semibold text-rose-700 p-4">{galat}</div>;

  return (
    <div className="space-y-2">
      {bisaCoret && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-white/95 backdrop-blur border border-slate-200 rounded-xl p-2 text-xs font-bold">
          <button onClick={() => setAlat('pena')} style={alat === 'pena' ? { background: `rgb(${W.r},${W.g},${W.b})`, color: '#fff' } : { color: `rgb(${W.r},${W.g},${W.b})`, borderColor: `rgba(${W.r},${W.g},${W.b},0.4)` }} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 cursor-pointer ${alat === 'pena' ? '' : 'border'}`}><PenLine className="w-3.5 h-3.5" />Pena {W.nama}</button>
          <button onClick={() => setAlat('stabilo')} style={alat === 'stabilo' ? { background: `rgba(${W.r},${W.g},${W.b},0.3)`, color: '#0f172a' } : { color: `rgb(${W.r},${W.g},${W.b})`, borderColor: `rgba(${W.r},${W.g},${W.b},0.4)` }} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 cursor-pointer ${alat === 'stabilo' ? '' : 'border'}`}><Highlighter className="w-3.5 h-3.5" />Stabilo {W.nama}</button>
          <button onClick={urungkan} disabled={!jumlah} className="inline-flex items-center gap-1 text-slate-700 border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer disabled:opacity-40"><Undo2 className="w-3.5 h-3.5" />Urungkan</button>
          <button onClick={hapusSemua} disabled={!jumlah} className="inline-flex items-center gap-1 text-slate-700 border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer disabled:opacity-40"><Eraser className="w-3.5 h-3.5" />Hapus semua</button>
          <span className="text-slate-500 font-semibold ml-auto">{halaman.length} halaman · {jumlah} coretan</span>
        </div>
      )}
      <div className="max-h-[75vh] overflow-y-auto bg-slate-200/70 rounded-xl p-3 space-y-3">
        {halaman.map((h, i) => (
          <div key={i} className="relative mx-auto shadow bg-white" style={{ maxWidth: h.w }}>
            <img src={h.url} alt={`Halaman ${i + 1}`} className="w-full block select-none" draggable={false} />
            <canvas ref={el => { kanvas.current[i] = el; }} width={h.w * 1.5} height={h.h * 1.5}
              onPointerDown={mulai(i)} onPointerMove={gerak} onPointerUp={selesai} onPointerCancel={selesai}
              className={`absolute inset-0 w-full h-full ${bisaCoret ? 'cursor-crosshair touch-none' : ''}`} />
            <span className="absolute bottom-1 right-2 text-[10px] font-bold text-slate-400">{i + 1}/{halaman.length}</span>
          </div>
        ))}
      </div>
    </div>
  );
});
PdfCoret.displayName = 'PdfCoret';
