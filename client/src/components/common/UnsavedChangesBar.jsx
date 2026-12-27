import React, { useState, useEffect } from 'react';
import { Check, Loader2, EyeOff, ChevronUp } from 'lucide-react';

/**
 * Reusable floating Unsaved Changes save bar with a Hide/Minimize toggle
 * so it never permanently overlaps content behind it.
 */
export const UnsavedChangesBar = ({
  visible = false,
  saving = false,
  label = 'Unsaved Changes',
  saveLabel = 'Save & Publish',
  savingLabel = 'Saving...',
  discardLabel = 'Discard',
  onSave,
  onDiscard
}) => {
  const [hidden, setHidden] = useState(false);

  // Re-open automatically when a new dirty state begins
  useEffect(() => {
    if (!visible) setHidden(false);
  }, [visible]);

  if (!visible) return null;

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        className="fixed bottom-4 right-4 z-[90] inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/95 hover:bg-slate-800 backdrop-blur-xl border border-accent-subtle text-white text-xs font-semibold shadow-2xl cursor-pointer transition active:scale-95"
        title="Show unsaved changes bar"
      >
        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
        <span>{label}</span>
        <ChevronUp className="w-3.5 h-3.5 text-slate-300" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100vw-1.5rem)] bg-slate-900/95 backdrop-blur-xl border border-accent-subtle shadow-2xl rounded-2xl px-3 sm:px-4 py-2 flex items-center gap-2 sm:gap-3 text-xs text-white flex-wrap sm:flex-nowrap justify-center">
      <div className="flex items-center gap-2 pr-2 sm:pr-3 sm:border-r border-slate-700/80 shrink-0">
        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
        <span className="font-semibold text-slate-100 whitespace-nowrap">{label}</span>
      </div>

      {onDiscard && (
        <button
          type="button"
          disabled={saving}
          onClick={onDiscard}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer disabled:opacity-50 shrink-0"
        >
          {discardLabel}
        </button>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={onSave}
        className="px-3.5 sm:px-4 py-1.5 rounded-xl bg-accent bg-accent-hover text-white font-bold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50 cursor-pointer shadow-lg shrink-0"
      >
        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
        <span>{saving ? savingLabel : saveLabel}</span>
      </button>

      <button
        type="button"
        onClick={() => setHidden(true)}
        className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 transition cursor-pointer shrink-0"
        title="Hide save bar so nothing is covered"
        aria-label="Hide unsaved changes bar"
      >
        <EyeOff className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
