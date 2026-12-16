import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, CheckCircle2, XCircle, Loader2, UserCheck, Sliders, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const OnboardingAdminTab = ({ authHeaders, showMsg }) => {
  const { token } = useAuth();
  const [subTab, setSubTab] = useState('fields'); // 'fields' | 'users'
  const [fields, setFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newField, setNewField] = useState({
    key: '',
    label: '',
    description: '',
    placeholder: '',
    fieldType: 'text',
    optionsText: '',
    step: 1,
    required: false,
    enabled: true
  });

  // Per-User Enforcement State
  const [userQuery, setUserQuery] = useState('');
  const [userMatches, setUserMatches] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userOnboarding, setUserOnboarding] = useState(null);
  const [loadingUserOnb, setLoadingUserOnb] = useState(false);

  const getHeaders = useCallback(
    () => (authHeaders ? authHeaders() : { Authorization: `Bearer ${token}` }),
    [authHeaders, token]
  );

  const loadFields = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/onboarding/admin/fields', { headers: getHeaders(), credentials: 'include' });
      const data = await res.json();
      if (data.success) setFields(data.fields || []);
    } catch {}
    setLoading(false);
  }, [getHeaders]);

  useEffect(() => {
    loadFields();
  }, [loadFields]);

  useEffect(() => {
    if (userQuery.trim().length < 2) {
      setUserMatches([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?query=${encodeURIComponent(userQuery.trim())}`, {
          headers: getHeaders(),
          credentials: 'include'
        });
        const data = await res.json();
        if (data.success) setUserMatches(data.users || []);
      } catch {}
    }, 250);
    return () => clearTimeout(t);
  }, [userQuery, getHeaders]);

  const loadUserOnboarding = async (u) => {
    setSelectedUser(u);
    setLoadingUserOnb(true);
    try {
      const res = await fetch(`/api/onboarding/admin/users/${u._id}`, { headers: getHeaders(), credentials: 'include' });
      const data = await res.json();
      if (data.success) setUserOnboarding(data);
    } catch {}
    setLoadingUserOnb(false);
  };

  const handleCreateField = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/onboarding/admin/fields', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getHeaders() },
        credentials: 'include',
        body: JSON.stringify({
          ...newField,
          options: newField.optionsText.split(',').map((s) => s.trim()).filter(Boolean)
        })
      });
      const data = await res.json();
      if (data.success) {
        showMsg?.('Onboarding field created.');
        setNewField({ key: '', label: '', description: '', placeholder: '', fieldType: 'text', optionsText: '', step: 1, required: false, enabled: true });
        loadFields();
      } else {
        showMsg?.(data.message || 'Failed to create field.', 'error');
      }
    } catch {
      showMsg?.('Network error.', 'error');
    }
  };

  const toggleFieldProp = async (field, prop) => {
    try {
      const res = await fetch(`/api/onboarding/admin/fields/${field._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getHeaders() },
        credentials: 'include',
        body: JSON.stringify({ [prop]: !field[prop] })
      });
      const data = await res.json();
      if (data.success) loadFields();
    } catch {}
  };

  const deleteField = async (id) => {
    if (!window.confirm('Delete this onboarding field?')) return;
    await fetch(`/api/onboarding/admin/fields/${id}`, { method: 'DELETE', headers: getHeaders(), credentials: 'include' });
    loadFields();
  };

  const updateUserOverride = async (fieldKey, patch) => {
    if (!selectedUser) return;
    try {
      const res = await fetch(`/api/onboarding/admin/users/${selectedUser._id}/override`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getHeaders() },
        credentials: 'include',
        body: JSON.stringify({ fieldKey, ...patch })
      });
      const data = await res.json();
      if (data.success) {
        setUserOnboarding(data);
        showMsg?.(`Updated "${fieldKey}" requirement for @${selectedUser.username}.`);
      }
    } catch {}
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('fields')}
          className={`px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'fields' ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Global Onboarding Fields ({fields.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'users' ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Per-User Mandatory Enforcement</span>
        </button>
      </div>

      {subTab === 'fields' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleCreateField} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
            <h4 className="font-bold text-white text-sm flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-violet-400" />
              <span>Add Onboarding Field</span>
            </h4>
            <div>
              <label htmlFor="onb-new-key" className="block text-slate-300 font-semibold mb-1">Field Key *</label>
              <input id="onb-new-key" required placeholder="e.g. pan_number" value={newField.key} onChange={(e) => setNewField((f) => ({ ...f, key: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="onb-new-label" className="block text-slate-300 font-semibold mb-1">Field Label *</label>
              <input id="onb-new-label" required placeholder="e.g. PAN Card Number" value={newField.label} onChange={(e) => setNewField((f) => ({ ...f, label: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="onb-new-type" className="block text-slate-300 font-semibold mb-1">Type</label>
                <select id="onb-new-type" value={newField.fieldType} onChange={(e) => setNewField((f) => ({ ...f, fieldType: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white">
                  {['text', 'number', 'email', 'phone', 'dropdown', 'multiselect', 'date', 'checkbox', 'file'].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="onb-new-step" className="block text-slate-300 font-semibold mb-1">Step</label>
                <input id="onb-new-step" type="number" min={1} max={10} value={newField.step} onChange={(e) => setNewField((f) => ({ ...f, step: Number(e.target.value) || 1 }))} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            </div>
            {(newField.fieldType === 'dropdown' || newField.fieldType === 'multiselect') && (
              <div>
                <label htmlFor="onb-new-opts" className="block text-slate-300 font-semibold mb-1">Options (comma-separated)</label>
                <input id="onb-new-opts" placeholder="Option A, Option B" value={newField.optionsText} onChange={(e) => setNewField((f) => ({ ...f, optionsText: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            )}
            <div>
              <label htmlFor="onb-new-desc" className="block text-slate-300 font-semibold mb-1">Helper Description</label>
              <input id="onb-new-desc" placeholder="Short guidance for user" value={newField.description} onChange={(e) => setNewField((f) => ({ ...f, description: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={newField.required} onChange={(e) => setNewField((f) => ({ ...f, required: e.target.checked }))} />
              <span>Mandatory globally for all users</span>
            </label>
            <button type="submit" className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer">
              Create Field
            </button>
          </form>

          <div className="lg:col-span-2 space-y-2">
            {loading ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-violet-400" /></div>
            ) : fields.map((f) => (
              <div key={f._id} className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white flex items-center gap-2">
                    <span>{f.label}</span>
                    <span className="font-mono text-[10px] text-slate-400">({f.key})</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">Step {f.step} · {f.fieldType}</span>
                  </div>
                  {f.description && <div className="text-slate-400 mt-0.5">{f.description}</div>}
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => toggleFieldProp(f, 'required')} className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${f.required ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-400'}`}>
                    {f.required ? 'Mandatory' : 'Optional'}
                  </button>
                  <button type="button" onClick={() => toggleFieldProp(f, 'enabled')} className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${f.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                    {f.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button type="button" onClick={() => deleteField(f._id)} className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Search user by username or email..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
            />
          </div>
          {userMatches.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {userMatches.map((u) => (
                <button
                  key={u._id}
                  type="button"
                  onClick={() => loadUserOnboarding(u)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-violet-600 text-white font-semibold cursor-pointer"
                >
                  @{u.username} ({u.email})
                </button>
              ))}
            </div>
          )}

          {loadingUserOnb && <Loader2 className="w-6 h-6 animate-spin text-violet-400" />}

          {selectedUser && userOnboarding && (
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-white">
                  Onboarding for @{selectedUser.username} ·{' '}
                  <span className={userOnboarding.isLocked ? 'text-rose-400' : 'text-emerald-400'}>
                    {userOnboarding.isLocked ? `LOCKED (${userOnboarding.missingMandatoryFields?.length} missing mandatory)` : 'UNLOCKED'}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                {(userOnboarding.fields || []).map((f) => (
                  <div key={f.key} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">
                        {f.label} <span className="text-slate-400 font-normal">({f.reviewStatus})</span>
                      </div>
                      <div className="text-slate-300 mt-0.5">
                        Value: <span className="font-mono text-emerald-300">{Array.isArray(f.value) ? f.value.join(', ') : String(f.value || '—')}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateUserOverride(f.key, { required: !f.required })}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${f.required ? 'bg-rose-600/25 text-rose-300' : 'bg-slate-800 text-slate-300'}`}
                      >
                        {f.required ? 'Mandatory' : 'Make Mandatory'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateUserOverride(f.key, { status: 'approved', adminNote: '' })}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const note = window.prompt('Rejection reason for user:') || 'Please update this field.';
                          updateUserOverride(f.key, { status: 'rejected', required: true, adminNote: note });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600/20 text-rose-300 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
