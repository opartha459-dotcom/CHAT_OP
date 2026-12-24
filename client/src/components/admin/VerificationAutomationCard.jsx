import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldCheck, Zap, Save, ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react';

export const VerificationAutomationCard = ({ authHeaders, showMsg }) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  // Store callbacks in refs so parent re-renders / polling never re-trigger fetch or wipe edits
  const authHeadersRef = useRef(authHeaders);
  const showMsgRef = useRef(showMsg);
  authHeadersRef.current = authHeaders;
  showMsgRef.current = showMsg;

  const [cfg, setCfg] = useState({
    enabled: false,
    delaySeconds: 5,
    codeExpiryMinutes: 15,
    maxAutoCodesPerEmailPerDay: 3,
    maxAutoCodesPerIpPerHour: 5,
    cooldownSeconds: 60,
    allowedDomains: [],
    blockedDomains: ['tempmail.com', 'mailinator.com', '10minutemail.com', 'guerrillamail.com', 'yopmail.com'],
    requireValidUsername: true,
    minUsernameLength: 3,
    blockSuspiciousUserAgents: true,
    requireEmailPattern: true
  });
  const [allowedText, setAllowedText] = useState('');
  const [blockedText, setBlockedText] = useState('tempmail.com, mailinator.com, 10minutemail.com, guerrillamail.com, yopmail.com');

  const loadRules = useCallback(async ({ force = false } = {}) => {
    if (!force && hasLoaded) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/verification-codes/automation', {
        headers: authHeadersRef.current(),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success && data.automation) {
        setCfg(data.automation);
        setAllowedText((data.automation.allowedDomains || []).join(', '));
        setBlockedText((data.automation.blockedDomains || []).join(', '));
        setHasLoaded(true);
      }
    } catch {}
    setLoading(false);
  }, [hasLoaded]);

  // Load strictly once on mount (never re-runs on parent polling/re-render)
  useEffect(() => {
    loadRules();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...cfg,
        delaySeconds: Number(cfg.delaySeconds) || 0,
        codeExpiryMinutes: Number(cfg.codeExpiryMinutes) || 15,
        maxAutoCodesPerEmailPerDay: Number(cfg.maxAutoCodesPerEmailPerDay) || 3,
        maxAutoCodesPerIpPerHour: Number(cfg.maxAutoCodesPerIpPerHour) || 5,
        cooldownSeconds: Number(cfg.cooldownSeconds) || 60,
        minUsernameLength: Number(cfg.minUsernameLength) || 3,
        allowedDomains: allowedText.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
        blockedDomains: blockedText.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
      };
      const res = await fetch('/api/admin/verification-codes/automation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeadersRef.current() },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setCfg(data.automation);
        setAllowedText((data.automation.allowedDomains || []).join(', '));
        setBlockedText((data.automation.blockedDomains || []).join(', '));
        showMsgRef.current?.('Verification automation & anti-bot rules saved.');
      } else {
        showMsgRef.current?.(data.message || 'Failed to save rules.');
      }
    } catch {
      showMsgRef.current?.('Network error saving automation rules.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#1E1833] border border-violet-900/40 overflow-hidden text-xs">
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-[#13102a]/70">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${cfg.enabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-white flex items-center gap-2">
              <span>Automatic Code Dispatch &amp; Anti-Bot Rules</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                cfg.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
              }`}>
                {cfg.enabled ? 'AUTO ON' : 'MANUAL ONLY'}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Automatically dispatch codes only to verified human users who pass your anti-bot &amp; rate-limit rules.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
        >
          <span>{open ? 'Hide Rules' : 'Configure Rules'}</span>
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {open && (
        <form onSubmit={handleSave} className="p-4 space-y-4 border-t border-violet-900/30">
          {loading ? (
            <div className="py-4 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>
          ) : (
            <>
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <div>
                    <div className="font-bold text-white">Enable Automatic Verification Code Dispatch</div>
                    <div className="text-[11px] text-slate-400">Requests failing any rule below stay pending for manual Admin approval.</div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(cfg.enabled)}
                  onChange={(e) => setCfg((c) => ({ ...c, enabled: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div>
                  <label htmlFor="va-delay" className="block text-[11px] text-slate-400 mb-1">Send Delay (sec)</label>
                  <input id="va-delay" type="number" min={0} max={60} value={cfg.delaySeconds} onChange={(e) => setCfg((c) => ({ ...c, delaySeconds: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
                <div>
                  <label htmlFor="va-expiry" className="block text-[11px] text-slate-400 mb-1">Expiry (min)</label>
                  <input id="va-expiry" type="number" min={1} max={1440} value={cfg.codeExpiryMinutes} onChange={(e) => setCfg((c) => ({ ...c, codeExpiryMinutes: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
                <div>
                  <label htmlFor="va-cooldown" className="block text-[11px] text-slate-400 mb-1">Cooldown (sec)</label>
                  <input id="va-cooldown" type="number" min={0} max={3600} value={cfg.cooldownSeconds} onChange={(e) => setCfg((c) => ({ ...c, cooldownSeconds: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
                <div>
                  <label htmlFor="va-email-limit" className="block text-[11px] text-slate-400 mb-1">Max / Email / Day</label>
                  <input id="va-email-limit" type="number" min={1} max={50} value={cfg.maxAutoCodesPerEmailPerDay} onChange={(e) => setCfg((c) => ({ ...c, maxAutoCodesPerEmailPerDay: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
                <div>
                  <label htmlFor="va-ip-limit" className="block text-[11px] text-slate-400 mb-1">Max / IP / Hour</label>
                  <input id="va-ip-limit" type="number" min={1} max={100} value={cfg.maxAutoCodesPerIpPerHour} onChange={(e) => setCfg((c) => ({ ...c, maxAutoCodesPerIpPerHour: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="va-blocked" className="block text-[11px] text-slate-400 mb-1">Blocked Disposable Domains (comma-separated)</label>
                  <input id="va-blocked" value={blockedText} onChange={(e) => setBlockedText(e.target.value)} placeholder="tempmail.com, mailinator.com" className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
                <div>
                  <label htmlFor="va-allowed" className="block text-[11px] text-slate-400 mb-1">Allowed Domains Only (blank = allow all non-blocked)</label>
                  <input id="va-allowed" value={allowedText} onChange={(e) => setAllowedText(e.target.value)} placeholder="gmail.com, outlook.com" className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={Boolean(cfg.blockSuspiciousUserAgents)} onChange={(e) => setCfg((c) => ({ ...c, blockSuspiciousUserAgents: e.target.checked }))} />
                  <span>Block bot / script User-Agents</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={Boolean(cfg.requireEmailPattern)} onChange={(e) => setCfg((c) => ({ ...c, requireEmailPattern: e.target.checked }))} />
                  <span>Strict email format check</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={Boolean(cfg.requireValidUsername)} onChange={(e) => setCfg((c) => ({ ...c, requireValidUsername: e.target.checked }))} />
                  <span>Min username length:</span>
                  <input type="number" min={2} max={20} value={cfg.minUsernameLength} onChange={(e) => setCfg((c) => ({ ...c, minUsernameLength: e.target.value }))} className="w-12 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-white" />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => loadRules({ force: true })}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Reload</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Automation Rules</span>
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </div>
  );
};
