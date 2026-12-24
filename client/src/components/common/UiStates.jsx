import React from 'react';
import { Loader2, AlertCircle } from 'lucide-react';

/**
 * Consistent empty state card used across lists and dashboards.
 */
export const EmptyState = ({ icon: Icon, title, description, action }) => (
  <div className="py-10 px-4 text-center rounded-2xl border border-slate-800 bg-slate-900/50 space-y-2.5">
    {Icon && (
      <div className="w-10 h-10 rounded-xl bg-slate-800/80 text-slate-400 mx-auto flex items-center justify-center">
        <Icon className="w-5 h-5" />
      </div>
    )}
    {title && <div className="text-sm font-bold text-white">{title}</div>}
    {description && <p className="text-xs text-slate-400 max-w-sm mx-auto">{description}</p>}
    {action && <div className="pt-1">{action}</div>}
  </div>
);

/**
 * Consistent inline loading indicator.
 */
export const LoadingState = ({ label = 'Loading...' }) => (
  <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
    <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
    <span>{label}</span>
  </div>
);

/**
 * Consistent inline error banner.
 */
export const ErrorBanner = ({ message, onRetry }) => {
  if (!message) return null;
  return (
    <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 min-w-0">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span className="truncate">{message}</span>
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold cursor-pointer shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
};
