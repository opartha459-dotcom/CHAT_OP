import React from 'react';
import { Palette, Eye, RotateCcw, Check, Sun, Moon } from 'lucide-react';
import { STORAGE_KEYS } from '../../constants';

export const ADMIN_THEME_STORAGE_KEY = STORAGE_KEYS.ADMIN_THEME;

export const ADMIN_THEME_PRESETS = [
  {
    id: 'executive-slate',
    name: 'Executive Slate',
    desc: 'Clean, neutral SaaS admin palette',
    mode: 'dark',
    bg: '#0B1120',
    surface: '#111827',
    surfaceAlt: '#1E293B',
    accent: '#6366F1',
    text: '#F8FAFC',
    warmth: 0
  },
  {
    id: 'midnight-plum',
    name: 'Midnight Plum',
    desc: 'Deep violet-plum admin theme',
    mode: 'dark',
    bg: '#161226',
    surface: '#1E1833',
    surfaceAlt: '#13102a',
    accent: '#8B5CF6',
    text: '#FFFFFF',
    warmth: 0
  },
  {
    id: 'obsidian-oled',
    name: 'Obsidian OLED',
    desc: 'Ultra-deep black for dark rooms',
    mode: 'dark',
    bg: '#09090B',
    surface: '#141418',
    surfaceAlt: '#101014',
    accent: '#6366F1',
    text: '#F4F4F5',
    warmth: 0
  },
  {
    id: 'warm-eyecare',
    name: 'Warm Eye-Care',
    desc: 'Low blue-light amber-tinted dark mode',
    mode: 'dark',
    bg: '#1A1614',
    surface: '#241F1C',
    surfaceAlt: '#1E1916',
    accent: '#F59E0B',
    text: '#FAF5EE',
    warmth: 12
  },
  {
    id: 'emerald-forest',
    name: 'Emerald Forest',
    desc: 'Calm green-slate contrast',
    mode: 'dark',
    bg: '#0B1512',
    surface: '#12221D',
    surfaceAlt: '#0E1B17',
    accent: '#10B981',
    text: '#ECFDF5',
    warmth: 0
  },
  {
    id: 'ocean-slate',
    name: 'Ocean Slate',
    desc: 'Crisp midnight navy & sky accent',
    mode: 'dark',
    bg: '#0B1120',
    surface: '#131C31',
    surfaceAlt: '#0F172A',
    accent: '#38BDF8',
    text: '#F1F5F9',
    warmth: 0
  },
  {
    id: 'soft-daylight',
    name: 'Soft Daylight',
    desc: 'Clean light mode for bright rooms',
    mode: 'light',
    bg: '#F1F5F9',
    surface: '#FFFFFF',
    surfaceAlt: '#E2E8F0',
    accent: '#6D28D9',
    text: '#0F172A',
    warmth: 0
  }
];

export const getSavedAdminTheme = () => {
  try {
    const raw = localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
    if (!raw) return ADMIN_THEME_PRESETS[0];
    return { ...ADMIN_THEME_PRESETS[0], ...JSON.parse(raw) };
  } catch {
    return ADMIN_THEME_PRESETS[0];
  }
};

export const saveAdminTheme = (theme) => {
  try {
    localStorage.setItem(ADMIN_THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {}
};

export const AdminThemeCustomizer = ({ adminTheme, onChangeTheme, showMsg }) => {
  const applyPreset = (preset) => {
    onChangeTheme(preset);
    saveAdminTheme(preset);
    showMsg?.(`Admin style switched to ${preset.name}.`);
  };

  const updateCustom = (patch) => {
    const next = { ...adminTheme, id: 'custom', name: 'Custom Style', ...patch };
    onChangeTheme(next);
    saveAdminTheme(next);
  };

  const resetDefault = () => {
    applyPreset(ADMIN_THEME_PRESETS[0]);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Palette className="w-5 h-5 text-violet-400" />
            <span>Admin Panel Eye-Comfort &amp; Style</span>
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            Personalize your Admin Panel colors, surface contrast, and warm eye-care filter without affecting users.
          </p>
        </div>
        <button
          type="button"
          onClick={resetDefault}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E1833] border border-violet-900/40 text-xs font-semibold hover:border-violet-500 cursor-pointer"
        >
          <RotateCcw size={13} />
          <span>Reset Default</span>
        </button>
      </div>

      {/* Presets Grid */}
      <div className="space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider opacity-70">Eye-Comfort Presets</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ADMIN_THEME_PRESETS.map((preset) => {
            const active = adminTheme.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`text-left p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-3 ${
                  active
                    ? 'border-violet-500 ring-2 ring-violet-500/30'
                    : 'border-violet-900/40 hover:border-violet-500/50'
                }`}
                style={{ backgroundColor: preset.surface, color: preset.text }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm flex items-center gap-1.5">
                    {preset.mode === 'light' ? <Sun size={14} /> : <Moon size={14} />}
                    {preset.name}
                  </span>
                  {active && <Check size={15} style={{ color: preset.accent }} />}
                </div>
                <div className="text-[11px] opacity-75">{preset.desc}</div>
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="w-5 h-5 rounded-full border border-white/20" style={{ backgroundColor: preset.bg }} title="Background" />
                  <span className="w-5 h-5 rounded-full border border-white/20" style={{ backgroundColor: preset.surface }} title="Surface" />
                  <span className="w-5 h-5 rounded-full border border-white/20" style={{ backgroundColor: preset.accent }} title="Accent" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Color Pickers + Warmth */}
      <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-5 space-y-4">
        <div className="text-sm font-bold flex items-center gap-2">
          <Eye size={16} className="text-violet-400" />
          <span>Custom Colors &amp; Eye-Care Filter</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs opacity-75 mb-1.5">Main Background</label>
            <div className="flex items-center gap-2 bg-[#120e24] border border-violet-900/40 rounded-xl p-2">
              <input
                type="color"
                value={adminTheme.bg}
                onChange={(e) => updateCustom({ bg: e.target.value })}
                className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
              />
              <span className="text-xs font-mono">{adminTheme.bg}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs opacity-75 mb-1.5">Sidebar &amp; Cards</label>
            <div className="flex items-center gap-2 bg-[#120e24] border border-violet-900/40 rounded-xl p-2">
              <input
                type="color"
                value={adminTheme.surface}
                onChange={(e) => updateCustom({ surface: e.target.value, surfaceAlt: e.target.value })}
                className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
              />
              <span className="text-xs font-mono">{adminTheme.surface}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs opacity-75 mb-1.5">Accent Highlight</label>
            <div className="flex items-center gap-2 bg-[#120e24] border border-violet-900/40 rounded-xl p-2">
              <input
                type="color"
                value={adminTheme.accent}
                onChange={(e) => updateCustom({ accent: e.target.value })}
                className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
              />
              <span className="text-xs font-mono">{adminTheme.accent}</span>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-violet-900/30 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">Blue-Light Eye Comfort Filter (Warmth)</span>
            <span className="font-mono text-amber-400">{adminTheme.warmth || 0}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={35}
            value={adminTheme.warmth || 0}
            onChange={(e) => updateCustom({ warmth: Number(e.target.value) })}
            className="w-full accent-amber-500 cursor-pointer"
          />
        </div>

        <div className="pt-2 border-t border-violet-900/30 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold">Text Contrast Mode</div>
            <div className="text-[11px] opacity-65">Switch between Dark Mode (light text) and Light Mode (dark text)</div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => updateCustom({ mode: 'dark', text: '#FFFFFF' })}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                adminTheme.mode !== 'light'
                  ? 'bg-violet-600 border-violet-500 text-white'
                  : 'border-violet-900/40 opacity-70'
              }`}
            >
              Dark Text
            </button>
            <button
              type="button"
              onClick={() => updateCustom({ mode: 'light', text: '#0F172A' })}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                adminTheme.mode === 'light'
                  ? 'bg-violet-600 border-violet-500 text-white'
                  : 'border-violet-900/40 opacity-70'
              }`}
            >
              Light Mode
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
