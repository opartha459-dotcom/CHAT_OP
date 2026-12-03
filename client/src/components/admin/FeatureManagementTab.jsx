import React, { useState, useEffect, useCallback } from 'react';
import {
  ToggleLeft, ToggleRight, Loader2, Save, AlertCircle, Check,
  Heart, MapPin, Grid3x3, Image as ImageIcon, Sliders, RefreshCw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const FEATURE_DEFS = [
  {
    key: 'friendMatchEnabled',
    label: 'Friend Match',
    desc: 'Location-based friend recommendation system',
    icon: Heart,
    color: 'violet'
  },
  {
    key: 'locationMatchingEnabled',
    label: 'Location-based Matching',
    desc: 'Use address data to find nearby users',
    icon: MapPin,
    color: 'indigo'
  },
  {
    key: 'exploreAppsEnabled',
    label: 'Explore Apps',
    desc: 'App showcase marketplace for users',
    icon: Grid3x3,
    color: 'cyan'
  },
  {
    key: 'developerModeEnabled',
    label: 'Developer Mode',
    desc: 'Allow users to request developer verification & submit apps',
    icon: Sliders,
    color: 'violet'
  },
  {
    key: 'imageUploadEnabled',
    label: 'Image Upload',
    desc: 'Allow users to upload images throughout the app',
    icon: ImageIcon,
    color: 'emerald'
  },
  {
    key: 'customAvatarUpload',
    label: 'Custom Avatar Upload',
    desc: 'Allow users to upload custom profile pictures',
    icon: ImageIcon,
    color: 'emerald'
  }
];

const colorMap = {
  violet: { text: 'text-violet-400', bg: 'bg-violet-900/20', on: 'text-violet-400', off: 'text-slate-600' },
  indigo: { text: 'text-indigo-400', bg: 'bg-indigo-900/20', on: 'text-indigo-400', off: 'text-slate-600' },
  cyan: { text: 'text-cyan-400', bg: 'bg-cyan-900/20', on: 'text-cyan-400', off: 'text-slate-600' },
  emerald: { text: 'text-emerald-400', bg: 'bg-emerald-900/20', on: 'text-emerald-400', off: 'text-slate-600' }
};

export const FeatureManagementTab = ({ token, currentSettings, onSettingsSaved, showMsg }) => {
  const [flags, setFlags] = useState({});
  const [radius, setRadius] = useState({ default: 50, max: 500 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadFlags = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/settings', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success && data.settings) {
        const f = data.settings.featureFlags || {};
        setFlags(f);
        setRadius({
          default: f.defaultMatchingRadius ?? 50,
          max: f.maximumMatchingRadius ?? 500
        });
      }
    } catch {}
    setLoading(false);
  }, [token]);

  useEffect(() => { loadFlags(); }, [loadFlags]);

  const handleToggle = (key) => {
    setFlags(f => ({ ...f, [key]: !f[key] }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          featureFlags: {
            ...flags,
            defaultMatchingRadius: Number(radius.default),
            maximumMatchingRadius: Number(radius.max)
          }
        })
      });
      const data = await res.json();
      if (data.success) {
        showMsg('Feature settings saved!');
        if (onSettingsSaved) onSettingsSaved(data.settings);
      } else {
        showMsg(data.message || 'Save failed.', 'error');
      }
    } catch {
      showMsg('Network error.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <Loader2 className="animate-spin text-violet-400" size={28} />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-white font-bold text-lg">Feature Management</h2>
        <p className="text-slate-400 text-xs mt-0.5">Control which features are available to users. Changes take effect immediately.</p>
      </div>

      {/* Feature Toggles */}
      <div className="space-y-2">
        {FEATURE_DEFS.map(({ key, label, desc, icon: Icon, color }) => {
          const c = colorMap[color];
          const isOn = flags[key] !== false;
          return (
            <div
              key={key}
              className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-lg ${c.bg} flex items-center justify-center shrink-0`}>
                  <Icon size={18} className={c.text} />
                </div>
                <div>
                  <div className="text-white text-sm font-semibold">{label}</div>
                  <div className="text-slate-500 text-xs">{desc}</div>
                </div>
              </div>
              <button
                onClick={() => handleToggle(key)}
                className={`text-2xl transition-colors ${isOn ? c.on : 'text-slate-600'}`}
                title={isOn ? 'Turn off' : 'Turn on'}
              >
                {isOn ? <ToggleRight size={34} /> : <ToggleLeft size={34} />}
              </button>
            </div>
          );
        })}
      </div>

      {/* Matching Radius */}
      <div className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Sliders size={16} className="text-violet-400" />
          <span className="text-white font-semibold text-sm">Matching Radius</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-violet-300 mb-1">Default Radius (km)</label>
            <input
              type="number"
              min={1}
              value={radius.default}
              onChange={e => setRadius(r => ({ ...r, default: e.target.value }))}
              className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs text-violet-300 mb-1">Maximum Radius (km)</label>
            <input
              type="number"
              min={1}
              value={radius.max}
              onChange={e => setRadius(r => ({ ...r, max: e.target.value }))}
              className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>
      </div>

      {/* Save Button */}
      <button
        onClick={handleSave}
        disabled={saving}
        className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white px-5 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50"
      >
        {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
        Save Feature Settings
      </button>
    </div>
  );
};
