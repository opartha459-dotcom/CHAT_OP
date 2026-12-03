import React, { useState, useEffect } from 'react';
import { Keyboard, RotateCcw, Check } from 'lucide-react';
import {
  SHORTCUT_META,
  getShortcuts,
  saveShortcuts,
  resetShortcuts,
  eventToCombo,
  formatCombo
} from '../../utils/shortcuts';

export const ShortcutsPanel = () => {
  const [shortcuts, setShortcuts] = useState(getShortcuts);
  const [recordingId, setRecordingId] = useState(null);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    const sync = (e) => {
      if (e.detail) setShortcuts(e.detail);
      else setShortcuts(getShortcuts());
    };
    window.addEventListener('pulse:shortcuts-updated', sync);
    return () => window.removeEventListener('pulse:shortcuts-updated', sync);
  }, []);

  useEffect(() => {
    if (!recordingId) return;
    const handleKeyDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const combo = eventToCombo(e);
      if (!combo) return;
      const updated = saveShortcuts({ ...shortcuts, [recordingId]: combo });
      setShortcuts(updated);
      setRecordingId(null);
      setSavedNotice('Shortcut updated!');
      setTimeout(() => setSavedNotice(''), 2000);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recordingId, shortcuts]);

  const handleReset = () => {
    const def = resetShortcuts();
    setShortcuts(def);
    setRecordingId(null);
    setSavedNotice('Shortcuts reset to defaults.');
    setTimeout(() => setSavedNotice(''), 2000);
  };

  return (
    <div className="space-y-4 max-w-xl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Keyboard size={14} className="text-violet-400" />
          <span>Click any shortcut button and press your custom key combination.</span>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-violet-300 border border-violet-900/40 text-xs font-semibold cursor-pointer"
        >
          <RotateCcw size={12} />
          <span>Reset Defaults</span>
        </button>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 text-xs px-3 py-2 rounded-xl">
          <Check size={13} /> {savedNotice}
        </div>
      )}

      <div className="space-y-2">
        {SHORTCUT_META.map((item) => {
          const isRec = recordingId === item.id;
          return (
            <div
              key={item.id}
              className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">{item.label}</div>
                <div className="text-xs text-slate-400">{item.desc}</div>
              </div>
              <button
                type="button"
                onClick={() => setRecordingId(isRec ? null : item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer shrink-0 ${
                  isRec
                    ? 'bg-violet-600 border-violet-400 text-white animate-pulse'
                    : 'bg-[#120e24] border-violet-900/50 text-violet-300 hover:border-violet-500'
                }`}
              >
                {isRec ? 'Press keys...' : formatCombo(shortcuts[item.id])}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
