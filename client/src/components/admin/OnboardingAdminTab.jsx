import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, Trash2, CheckCircle2, XCircle, Loader2, UserCheck,
  Sliders, Search, Pencil, Eye, EyeOff, Power, ShieldAlert, Save, X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const FIELD_TYPES = ['text', 'number', 'email', 'phone', 'dropdown', 'multiselect', 'date', 'checkbox', 'file'];

const EMPTY_FIELD_FORM = {
  key: '',
  label: '',
  description: '',
  placeholder: '',
  fieldType: 'text',
  optionsText: '',
  defaultValue: '',
  step: 1,
  displayOrder: 0,
  required: false,
  enabled: true,
  visible: true,
  minLength: '',
  maxLength: '',
  pattern: ''
};

export const OnboardingAdminTab = ({ authHeaders, showMsg }) => {
  const { token } = useAuth();
  const [subTab, setSubTab] = useState('fields'); // 'fields' | 'users'
  const [fields, setFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldSearch, setFieldSearch] = useState('');
  const [stepFilter, setStepFilter] = useState('all');

  const [editingFieldId, setEditingFieldId] = useState(null);
  const [form, setForm] = useState(EMPTY_FIELD_FORM);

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

  const resetForm = () => {
    setEditingFieldId(null);
    setForm(EMPTY_FIELD_FORM);
  };

  const startEditField = (f) => {
    setEditingFieldId(f._id);
    setForm({
      key: f.key || '',
      label: f.label || '',
      description: f.description || '',
      placeholder: f.placeholder || '',
      fieldType: f.fieldType || 'text',
      optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
      defaultValue: f.defaultValue ?? '',
      step: Number(f.step) || 1,
      displayOrder: Number(f.displayOrder) || 0,
      required: Boolean(f.required),
      enabled: f.enabled !== false,
      visible: f.visible !== false,
      minLength: f.validation?.minLength ?? '',
      maxLength: f.validation?.maxLength ?? '',
      pattern: f.validation?.pattern || ''
    });
  };

  const handleSubmitField = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      key: form.key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
      label: form.label.trim(),
      description: form.description.trim(),
      placeholder: form.placeholder.trim(),
      fieldType: form.fieldType,
      options: form.optionsText.split(',').map((s) => s.trim()).filter(Boolean),
      defaultValue: form.defaultValue,
      step: Math.max(1, Number(form.step) || 1),
      displayOrder: Number(form.displayOrder) || 0,
      required: Boolean(form.required),
      enabled: Boolean(form.enabled),
      visible: Boolean(form.visible),
      validation: {
        minLength: form.minLength === '' ? null : Number(form.minLength),
        maxLength: form.maxLength === '' ? null : Number(form.maxLength),
        pattern: form.pattern.trim()
      }
    };

    try {
      const url = editingFieldId
        ? `/api/onboarding/admin/fields/${editingFieldId}`
        : '/api/onboarding/admin/fields';
      const res = await fetch(url, {
        method: editingFieldId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', ...getHeaders() },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showMsg?.(editingFieldId ? `Updated field "${payload.label}".` : `Created field "${payload.label}".`);
        resetForm();
        loadFields();
      } else {
        showMsg?.(data.message || 'Failed to save field.', 'error');
      }
    } catch {
      showMsg?.('Network error saving field.', 'error');
    } finally {
      setSaving(false);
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
      if (data.success) {
        showMsg?.(`Updated "${field.label}" (${prop}).`);
        loadFields();
      }
    } catch {}
  };

  const deleteField = async (id, label) => {
    if (!window.confirm(`Delete dynamic field "${label}"?`)) return;
    await fetch(`/api/onboarding/admin/fields/${id}`, { method: 'DELETE', headers: getHeaders(), credentials: 'include' });
    if (editingFieldId === id) resetForm();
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

  const availableSteps = Array.from(new Set(fields.map((f) => Number(f.step) || 1))).sort((a, b) => a - b);
  const filteredFields = fields
    .filter((f) => {
      if (stepFilter !== 'all' && String(f.step || 1) !== stepFilter) return false;
      if (fieldSearch.trim()) {
        const q = fieldSearch.trim().toLowerCase();
        return (
          f.label?.toLowerCase().includes(q) ||
          f.key?.toLowerCase().includes(q) ||
          f.placeholder?.toLowerCase().includes(q) ||
          f.description?.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => (Number(a.step) || 1) - (Number(b.step) || 1) || (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('fields')}
          className={`px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'fields' ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Dynamic Data Collection Fields ({fields.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'users' ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Per-User Mandatory Enforcement</span>
        </button>
      </div>

      {subTab === 'fields' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Create / Edit Dynamic Field Form */}
          <form onSubmit={handleSubmitField} className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-white text-sm flex items-center gap-1.5">
                {editingFieldId ? <Pencil className="w-4 h-4 text-amber-400" /> : <Plus className="w-4 h-4 text-indigo-400" />}
                <span>{editingFieldId ? 'Edit Dynamic Field' : 'Add Dynamic Field'}</span>
              </h4>
              {editingFieldId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Cancel
                </button>
              )}
            </div>

            <div>
              <label htmlFor="onb-key" className="block text-slate-300 font-semibold mb-1">Field Key * <span className="text-slate-500 font-normal">(unique ID)</span></label>
              <input
                id="onb-key"
                required
                disabled={Boolean(editingFieldId)}
                placeholder="e.g. pan_number"
                value={form.key}
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="onb-label" className="block text-slate-300 font-semibold mb-1">Title / Field Label *</label>
              <input
                id="onb-label"
                required
                placeholder="e.g. PAN Card Number"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div>
              <label htmlFor="onb-placeholder" className="block text-slate-300 font-semibold mb-1">Input Placeholder</label>
              <input
                id="onb-placeholder"
                placeholder="e.g. Enter your 10-digit PAN..."
                value={form.placeholder}
                onChange={(e) => setForm((f) => ({ ...f, placeholder: e.target.value }))}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div>
              <label htmlFor="onb-desc" className="block text-slate-300 font-semibold mb-1">Helper Description</label>
              <input
                id="onb-desc"
                placeholder="Short guidance shown under the input"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="onb-type" className="block text-slate-300 font-semibold mb-1">Type</label>
                <select id="onb-type" value={form.fieldType} onChange={(e) => setForm((f) => ({ ...f, fieldType: e.target.value }))} className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white">
                  {FIELD_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="onb-step" className="block text-slate-300 font-semibold mb-1">Step</label>
                <input id="onb-step" type="number" min={1} max={10} value={form.step} onChange={(e) => setForm((f) => ({ ...f, step: Number(e.target.value) || 1 }))} className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label htmlFor="onb-order" className="block text-slate-300 font-semibold mb-1">Order</label>
                <input id="onb-order" type="number" value={form.displayOrder} onChange={(e) => setForm((f) => ({ ...f, displayOrder: Number(e.target.value) || 0 }))} className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            </div>

            {(form.fieldType === 'dropdown' || form.fieldType === 'multiselect') && (
              <div>
                <label htmlFor="onb-opts" className="block text-slate-300 font-semibold mb-1">Options (comma-separated)</label>
                <input id="onb-opts" placeholder="Option A, Option B, Option C" value={form.optionsText} onChange={(e) => setForm((f) => ({ ...f, optionsText: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            )}

            <div>
              <label htmlFor="onb-default" className="block text-slate-300 font-semibold mb-1">Default Value <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="onb-default" placeholder="Pre-filled value" value={form.defaultValue} onChange={(e) => setForm((f) => ({ ...f, defaultValue: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="onb-minlen" className="block text-[10px] text-slate-400 mb-1">Min Len</label>
                <input id="onb-minlen" type="number" min={0} placeholder="—" value={form.minLength} onChange={(e) => setForm((f) => ({ ...f, minLength: e.target.value }))} className="w-full px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label htmlFor="onb-maxlen" className="block text-[10px] text-slate-400 mb-1">Max Len</label>
                <input id="onb-maxlen" type="number" min={1} placeholder="—" value={form.maxLength} onChange={(e) => setForm((f) => ({ ...f, maxLength: e.target.value }))} className="w-full px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label htmlFor="onb-pattern" className="block text-[10px] text-slate-400 mb-1">Regex</label>
                <input id="onb-pattern" placeholder="optional" value={form.pattern} onChange={(e) => setForm((f) => ({ ...f, pattern: e.target.value }))} className="w-full px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} />
                <span>Enabled</span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input type="checkbox" checked={form.visible} onChange={(e) => setForm((f) => ({ ...f, visible: e.target.checked }))} />
                <span>Visible</span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input type="checkbox" checked={form.required} onChange={(e) => setForm((f) => ({ ...f, required: e.target.checked }))} />
                <span>Required</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : editingFieldId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{editingFieldId ? 'Save Field Changes' : 'Create Dynamic Field'}</span>
            </button>
          </form>

          {/* Existing Fields List */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={fieldSearch}
                  onChange={(e) => setFieldSearch(e.target.value)}
                  placeholder="Search fields by title, key, placeholder..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <select
                value={stepFilter}
                onChange={(e) => setStepFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white"
              >
                <option value="all">All Steps</option>
                {availableSteps.map((st) => (
                  <option key={st} value={String(st)}>Step {st}</option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
            ) : filteredFields.length === 0 ? (
              <div className="py-10 text-center text-slate-500 bg-slate-900/50 border border-slate-800 rounded-2xl">
                No matching dynamic fields found.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredFields.map((f) => (
                  <div
                    key={f._id}
                    className={`p-3.5 rounded-2xl border flex flex-wrap items-start justify-between gap-3 transition ${
                      editingFieldId === f._id
                        ? 'bg-indigo-950/30 border-indigo-500/60'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-bold text-white flex flex-wrap items-center gap-2">
                        <span>{f.label}</span>
                        <span className="font-mono text-[10px] text-slate-400">({f.key})</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                          Step {f.step || 1} · #{f.displayOrder || 0} · {f.fieldType}
                        </span>
                      </div>
                      {f.placeholder && (
                        <div className="text-[11px] text-slate-400">
                          Placeholder: <span className="text-slate-300 italic">"{f.placeholder}"</span>
                        </div>
                      )}
                      {f.description && <div className="text-[11px] text-slate-400">{f.description}</div>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleFieldProp(f, 'required')}
                        className={`px-2 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                          f.required ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-400'
                        }`}
                        title="Toggle Mandatory / Optional"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        <span>{f.required ? 'Required' : 'Optional'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFieldProp(f, 'visible')}
                        className={`px-2 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                          f.visible !== false ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-400'
                        }`}
                        title="Toggle Visible / Hidden"
                      >
                        {f.visible !== false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{f.visible !== false ? 'Shown' : 'Hidden'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFieldProp(f, 'enabled')}
                        className={`px-2 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                          f.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                        }`}
                        title="Toggle Enabled / Disabled"
                      >
                        <Power className="w-3 h-3" />
                        <span>{f.enabled ? 'ON' : 'OFF'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditField(f)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-indigo-300 hover:text-white cursor-pointer"
                        title="Edit field"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteField(f._id, f.label)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        title="Delete field"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600 text-white font-semibold cursor-pointer"
                >
                  @{u.username} ({u.email})
                </button>
              ))}
            </div>
          )}

          {loadingUserOnb && <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />}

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
