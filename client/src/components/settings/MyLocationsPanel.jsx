import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin, Home, Building2, Save, Trash2, Plus, Edit3, Check,
  AlertCircle, Loader2, ToggleLeft, ToggleRight, Info
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const EMPTY_ADDR = { country: '', state: '', district: '', city: '', area: '', pinCode: '', details: '' };

const AddressForm = ({ title, icon: Icon, addr, hasAddr, onSave, onDelete, loading }) => {
  const [editing, setEditing] = useState(!hasAddr);
  const [form, setForm] = useState({ ...EMPTY_ADDR, ...addr });
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({ ...EMPTY_ADDR, ...addr });
    setEditing(!hasAddr);
  }, [addr, hasAddr]);

  const handleChange = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.country.trim() || !form.state.trim() || !form.city.trim()) {
      setError('Country, State and City are required.');
      return;
    }
    setError('');
    const ok = await onSave(form);
    if (ok) setEditing(false);
  };

  const handleDelete = async () => {
    if (!confirm('Delete this address?')) return;
    await onDelete();
    setEditing(false);
  };

  const field = (label, key, placeholder = '') => (
    <div key={key}>
      <label className="block text-xs text-violet-300 mb-1">{label}</label>
      <input
        value={form[key]}
        onChange={e => handleChange(key, e.target.value)}
        placeholder={placeholder}
        className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
      />
    </div>
  );

  return (
    <div className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon size={16} className="text-violet-400" />
          <span className="font-semibold text-white text-sm">{title}</span>
          {hasAddr && !editing && (
            <span className="text-xs text-emerald-400 bg-emerald-900/30 px-2 py-0.5 rounded-full">Saved</span>
          )}
        </div>
        {hasAddr && !editing && (
          <div className="flex gap-2">
            <button onClick={() => setEditing(true)} className="p-1.5 rounded-lg hover:bg-violet-900/30 text-violet-400">
              <Edit3 size={14} />
            </button>
            <button onClick={handleDelete} disabled={loading} className="p-1.5 rounded-lg hover:bg-red-900/30 text-red-400">
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>

      {!hasAddr && !editing && (
        <button
          onClick={() => setEditing(true)}
          className="flex items-center gap-2 text-violet-400 text-sm hover:text-violet-300"
        >
          <Plus size={14} /> Add address
        </button>
      )}

      {editing && (
        <div className="space-y-2">
          {error && (
            <div className="flex items-center gap-2 text-red-400 text-xs bg-red-900/20 px-3 py-2 rounded-lg">
              <AlertCircle size={12} /> {error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {field('Country *', 'country', 'e.g. India')}
            {field('State *', 'state', 'e.g. Maharashtra')}
            {field('District', 'district', 'e.g. Pune')}
            {field('City / Town / Village *', 'city', 'e.g. Pune City')}
            {field('Area / Locality', 'area', 'e.g. Koregaon Park')}
            {field('PIN Code', 'pinCode', 'e.g. 411001')}
          </div>
          <div>
            <label className="block text-xs text-violet-300 mb-1">Additional Details (optional)</label>
            <textarea
              value={form.details}
              onChange={e => handleChange('details', e.target.value)}
              rows={2}
              placeholder="Landmark, floor, etc."
              className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 resize-none"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={loading}
              className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white text-sm px-4 py-2 rounded-lg disabled:opacity-50"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save
            </button>
            {hasAddr && (
              <button
                onClick={() => { setEditing(false); setForm({ ...EMPTY_ADDR, ...addr }); }}
                className="text-slate-400 text-sm px-3 py-2 rounded-lg hover:bg-slate-800"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {hasAddr && !editing && (
        <div className="text-sm text-slate-300 space-y-0.5">
          <div>{[addr.area, addr.city, addr.district].filter(Boolean).join(', ')}</div>
          <div>{[addr.state, addr.country].filter(Boolean).join(', ')} {addr.pinCode && `– ${addr.pinCode}`}</div>
        </div>
      )}
    </div>
  );
};

export const MyLocationsPanel = () => {
  const { token } = useAuth();
  const [loc, setLoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: '' });

  const showMsg = (text, type = 'success') => {
    setMsg({ text, type });
    setTimeout(() => setMsg({ text: '', type: '' }), 3000);
  };

  const fetchLoc = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/friend-match/location', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setLoc(data.location);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchLoc(); }, [fetchLoc]);

  const saveAddress = async (type, address) => {
    setSaving(true);
    try {
      const res = await fetch('/api/friend-match/location', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type, address })
      });
      const data = await res.json();
      if (data.success) {
        setLoc(data.location);
        showMsg('Address saved!');
        return true;
      } else {
        showMsg(data.message || 'Save failed.', 'error');
        return false;
      }
    } catch {
      showMsg('Network error.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deleteAddress = async (type) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/friend-match/location/${type}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) { setLoc(data.location); showMsg('Address removed.'); }
      else showMsg(data.message || 'Delete failed.', 'error');
    } catch {
      showMsg('Network error.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const savePreference = async (patch) => {
    try {
      const res = await fetch('/api/friend-match/location', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(patch)
      });
      const data = await res.json();
      if (data.success) { setLoc(data.location); showMsg('Preference updated.'); }
      else showMsg(data.message || 'Update failed.', 'error');
    } catch {
      showMsg('Network error.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <Loader2 className="animate-spin text-violet-400" size={28} />
      </div>
    );
  }

  const hasResidential = loc?.hasResidential || false;
  const hasAlternative = loc?.hasAlternative || false;
  const friendMatchEnabled = loc?.friendMatchEnabled ?? true;
  const selectedMatchLocation = loc?.selectedMatchLocation || 'residential';

  return (
    <div className="space-y-4 max-w-xl">
      {/* Toast */}
      {msg.text && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
          msg.type === 'error' ? 'bg-red-900/30 text-red-300' : 'bg-emerald-900/30 text-emerald-300'
        }`}>
          {msg.type === 'error' ? <AlertCircle size={14} /> : <Check size={14} />}
          {msg.text}
        </div>
      )}

      {/* Privacy notice */}
      <div className="flex items-start gap-2 bg-indigo-900/20 border border-indigo-700/30 rounded-lg px-3 py-2 text-xs text-indigo-300">
        <Info size={12} className="mt-0.5 shrink-0" />
        Your exact address is <strong className="text-indigo-200">never shared</strong> with other users. Only approximate distance is shown.
      </div>

      {/* Friend Match toggle */}
      <div className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-4 flex items-center justify-between">
        <div>
          <div className="text-white text-sm font-semibold">Enable Friend Match</div>
          <div className="text-xs text-slate-400 mt-0.5">Allow location-based friend recommendations</div>
        </div>
        <button
          onClick={() => savePreference({ friendMatchEnabled: !friendMatchEnabled })}
          className={`text-2xl transition-colors ${friendMatchEnabled ? 'text-violet-400' : 'text-slate-600'}`}
        >
          {friendMatchEnabled ? <ToggleRight size={32} /> : <ToggleLeft size={32} />}
        </button>
      </div>

      {/* Residential Address */}
      <AddressForm
        title="Residential Address"
        icon={Home}
        addr={loc?.residentialAddress || {}}
        hasAddr={hasResidential}
        onSave={(address) => saveAddress('residential', address)}
        onDelete={() => deleteAddress('residential')}
        loading={saving}
      />

      {/* Alternative Address */}
      <AddressForm
        title="Alternative Address"
        icon={Building2}
        addr={loc?.alternativeAddress || {}}
        hasAddr={hasAlternative}
        onSave={(address) => saveAddress('alternative', address)}
        onDelete={() => deleteAddress('alternative')}
        loading={saving}
      />

      {/* Which address to use */}
      {(hasResidential || hasAlternative) && (
        <div className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-4">
          <div className="text-white text-sm font-semibold mb-3 flex items-center gap-2">
            <MapPin size={15} className="text-violet-400" />
            Use for Friend Match
          </div>
          <div className="flex gap-3">
            {hasResidential && (
              <button
                onClick={() => savePreference({ selectedMatchLocation: 'residential' })}
                className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                  selectedMatchLocation === 'residential'
                    ? 'border-violet-500 bg-violet-900/30 text-violet-300'
                    : 'border-violet-900/40 text-slate-400 hover:border-violet-700'
                }`}
              >
                <Home size={14} />
                Residential
                {selectedMatchLocation === 'residential' && <Check size={12} className="ml-auto text-violet-400" />}
              </button>
            )}
            {hasAlternative && (
              <button
                onClick={() => savePreference({ selectedMatchLocation: 'alternative' })}
                className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                  selectedMatchLocation === 'alternative'
                    ? 'border-violet-500 bg-violet-900/30 text-violet-300'
                    : 'border-violet-900/40 text-slate-400 hover:border-violet-700'
                }`}
              >
                <Building2 size={14} />
                Alternative
                {selectedMatchLocation === 'alternative' && <Check size={12} className="ml-auto text-violet-400" />}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
