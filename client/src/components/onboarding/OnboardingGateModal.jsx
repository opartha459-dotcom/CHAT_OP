import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Loader2, ShieldAlert, ArrowRight, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export const OnboardingGateModal = ({ forceOpen = false, onClose }) => {
  const { user, token } = useAuth();
  const { socket } = useSocket();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fields, setFields] = useState([]);
  const [values, setValues] = useState({});
  const [isLocked, setIsLocked] = useState(false);
  const [missingCount, setMissingCount] = useState(0);
  const [currentStep, setCurrentStep] = useState(1);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [uploadingKey, setUploadingKey] = useState(null);

  const loadOnboarding = useCallback(async () => {
    if (!token || !user?._id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/onboarding/me', {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) {
        setFields(data.fields || []);
        setValues(data.values || {});
        setIsLocked(Boolean(data.isLocked));
        setMissingCount((data.missingMandatoryFields || []).length);
        setCurrentStep(data.lastSavedStep || 1);
      }
    } catch {}
    setLoading(false);
  }, [token, user?._id]);

  useEffect(() => {
    loadOnboarding();
  }, [loadOnboarding]);

  useEffect(() => {
    if (!socket) return;
    const onUpdate = () => loadOnboarding();
    socket.on('onboarding:updated', onUpdate);
    return () => socket.off('onboarding:updated', onUpdate);
  }, [socket, loadOnboarding]);

  const isVisible = isLocked || forceOpen;
  if (!isVisible || loading) return null;

  const steps = Array.from(new Set(fields.map((f) => f.step || 1))).sort((a, b) => a - b);
  const activeSteps = steps.length > 0 ? steps : [1];
  const stepFields = fields.filter((f) => (f.step || 1) === currentStep);
  const visibleFields = stepFields.length > 0 ? stepFields : fields;

  const handleFileUpload = async (fieldKey, file) => {
    if (!file) return;
    setUploadingKey(fieldKey);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/users/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const data = await res.json();
      if (data.success && (data.url || data.fileUrl)) {
        setValues((prev) => ({ ...prev, [fieldKey]: data.url || data.fileUrl }));
      } else {
        setError(data.message || 'File upload failed.');
      }
    } catch {
      setError('Network error during file upload.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async (finalize = false) => {
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/onboarding/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({ values, lastSavedStep: currentStep, finalize })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || 'Please check your entries and try again.');
      } else {
        setFields(data.fields || []);
        setValues(data.values || {});
        setIsLocked(Boolean(data.isLocked));
        setMissingCount((data.missingMandatoryFields || []).length);
        setSuccessMsg(data.message || 'Saved!');
        if (!data.isLocked && finalize && onClose) {
          onClose();
        }
      }
    } catch {
      setError('Network error saving onboarding details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-xs">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {isLocked ? 'Required Information Needed' : 'Business & Account Onboarding'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isLocked
                  ? `${missingCount} mandatory field(s) must be completed before continuing.`
                  : 'Complete or update your profile and business details.'}
              </p>
            </div>
          </div>
          {!isLocked && onClose && (
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer">
              Skip for now
            </button>
          )}
        </div>

        {/* Stepper */}
        {activeSteps.length > 1 && (
          <div className="px-6 py-2.5 border-b border-slate-800/80 flex items-center gap-2 bg-slate-900/50">
            {activeSteps.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setCurrentStep(st)}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  currentStep === st ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                Step {st}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {visibleFields.map((f) => {
            const val = values[f.key] !== undefined ? values[f.key] : f.defaultValue || '';
            const fieldId = `onb-${f.key}`;
            return (
              <div key={f.key} className="space-y-1.5">
                <label htmlFor={fieldId} className="block font-semibold text-slate-200">
                  {f.label}{' '}
                  {f.required ? (
                    <span className="text-rose-400">*</span>
                  ) : (
                    <span className="text-slate-500 font-normal">(optional)</span>
                  )}
                </label>
                {f.description && <p className="text-[11px] text-slate-400">{f.description}</p>}
                {f.reviewStatus === 'rejected' && f.adminNote && (
                  <p className="text-[11px] text-rose-300">Admin Note: {f.adminNote}</p>
                )}

                {f.fieldType === 'dropdown' ? (
                  <select
                    id={fieldId}
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    <option value="">Select {f.label}...</option>
                    {(f.options || []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                ) : f.fieldType === 'multiselect' ? (
                  <div className="flex flex-wrap gap-2">
                    {(f.options || []).map((opt) => {
                      const arr = Array.isArray(val) ? val : [];
                      const checked = arr.includes(opt);
                      return (
                        <label key={opt} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer text-slate-200">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setValues((p) => ({
                                ...p,
                                [f.key]: e.target.checked ? [...arr, opt] : arr.filter((x) => x !== opt)
                              }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : f.fieldType === 'checkbox' ? (
                  <label htmlFor={fieldId} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      id={fieldId}
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.checked }))}
                    />
                    <span>{f.placeholder || 'Yes / Confirm'}</span>
                  </label>
                ) : f.fieldType === 'file' ? (
                  <div className="flex items-center gap-2">
                    <input
                      id={fieldId}
                      value={val}
                      onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.placeholder || 'File URL or upload'}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                    <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer flex items-center gap-1">
                      {uploadingKey === f.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>Upload</span>
                      <input type="file" className="hidden" onChange={(e) => handleFileUpload(f.key, e.target.files?.[0])} />
                    </label>
                  </div>
                ) : (
                  <input
                    id={fieldId}
                    type={f.fieldType === 'number' ? 'number' : f.fieldType === 'email' ? 'email' : f.fieldType === 'date' ? 'date' : f.fieldType === 'phone' ? 'tel' : 'text'}
                    placeholder={f.placeholder || ''}
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(false)}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            Save Progress
          </button>
          <div className="flex items-center gap-2">
            {activeSteps.indexOf(currentStep) < activeSteps.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  handleSave(false);
                  setCurrentStep(activeSteps[activeSteps.indexOf(currentStep) + 1]);
                }}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>Next Step</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Submit &amp; Continue</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
