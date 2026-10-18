import React, { useState, useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';

const DISMISS_KEY = 'siap_banner_dismissed_logbook_dashboard_v2';

export const NewFeatureBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // abaikan kalau localStorage tidak tersedia
    }
  };

  if (dismissed) return null;

  return (
    <div className="bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-slate-950">
      <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center space-x-2 text-xs font-bold min-w-0">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span className="truncate">🎉 Fitur baru: Dashboard TVRI Sumsel &amp; Logbook Harian kini tersedia — buka di menu "Monitoring & Informasi".</span>
        </div>
        <button
          onClick={handleDismiss}
          aria-label="Tutup pemberitahuan"
          className="shrink-0 p-1 rounded-full hover:bg-amber-500/40 transition-all"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
