/** Bilah Mode Demo: tampil selama demo aktif — ganti persona & keluar demo. */
import React, { useEffect, useState } from 'react';
import { FlaskConical, LogOut, Users, Check, RotateCcw } from 'lucide-react';
import { SIMULASI } from '../lib/simulasi';
import { demoAktif, jenisDemo, personaDemo, pilihPersona, keluarDemo, onDemoBerubah, resetDemo, PERSONA } from '../lib/demo';

export const DemoBar: React.FC = () => {
  const [, setV] = useState(0);
  const [buka, setBuka] = useState(false);
  useEffect(() => onDemoBerubah(() => setV(v => v + 1)), []);
  if (!demoAktif()) return null;
  const j = jenisDemo()!; const kini = personaDemo();
  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[9999] w-[min(760px,calc(100vw-24px))] text-xs">
      {buka && (
        <div className="mb-2 bg-white border-2 border-fuchsia-400 rounded-2xl shadow-2xl p-2 grid sm:grid-cols-2 gap-1.5 max-h-[55vh] overflow-y-auto">
          {PERSONA[j].map(p => (
            <button key={p.id} onClick={() => { setBuka(false); pilihPersona(p.id); }}
              className={`text-left rounded-xl border px-3 py-2 cursor-pointer ${p.id === kini?.id ? 'bg-fuchsia-50 border-fuchsia-400' : 'border-slate-200 hover:bg-slate-50'}`}>
              <div className="font-bold text-slate-800 flex items-center gap-1">{p.id === kini?.id && <Check className="w-3.5 h-3.5 text-fuchsia-600" />}{p.nama}</div>
              <div className="text-[10px] text-slate-500">{p.ket}</div>
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 bg-fuchsia-700 text-white rounded-2xl shadow-2xl px-3 py-2 border-2 border-fuchsia-300">
        <FlaskConical className="w-4 h-4 shrink-0" />
        <div className="min-w-0">
          <div className="font-extrabold leading-tight">{SIMULASI ? 'SIMULASI' : 'MODE DEMO'} {j === 'CUTI' ? 'CUTI' : 'PRODUKSI'}</div>
          <div className="text-[10px] opacity-90 truncate">{SIMULASI ? 'Data contoh di browser — tidak terhubung ke data asli' : 'Data tiruan di browser — tidak tersimpan ke server'}</div>
        </div>
        <button onClick={() => setBuka(b => !b)} className="ml-auto inline-flex items-center gap-1.5 bg-white text-fuchsia-800 font-bold rounded-xl px-3 py-1.5 cursor-pointer max-w-[55%]">
          <Users className="w-3.5 h-3.5 shrink-0" /><span className="truncate">Sebagai: {kini?.nama}</span>
        </button>
        {SIMULASI && <button onClick={() => { if (window.confirm('Kembalikan data simulasi ini ke awal?')) resetDemo(j); }} title="Kembalikan data simulasi ke awal" className="inline-flex items-center gap-1.5 bg-fuchsia-900/60 hover:bg-fuchsia-900 font-bold rounded-xl px-3 py-1.5 cursor-pointer"><RotateCcw className="w-3.5 h-3.5" />Reset</button>}
        <button onClick={keluarDemo} className="inline-flex items-center gap-1.5 bg-fuchsia-900/60 hover:bg-fuchsia-900 font-bold rounded-xl px-3 py-1.5 cursor-pointer"><LogOut className="w-3.5 h-3.5" />{SIMULASI ? 'Pilih simulasi' : 'Keluar'}</button>
      </div>
    </div>
  );
};
