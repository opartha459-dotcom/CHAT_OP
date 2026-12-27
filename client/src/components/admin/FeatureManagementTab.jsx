import React, { useState, useEffect, useCallback } from 'react';
import { getTabCache, setTabCache } from '../../utils/tabCache';
import {
  ToggleLeft, ToggleRight, Loader2, Save, Heart, MapPin, Grid3x3,
  Image as ImageIcon, Sliders, MessageSquare, Phone, CircleDashed,
  Bell, Lock, Mic, BarChart2, Users, Code2, ShieldCheck, FileText, Briefcase
} from 'lucide-react';

const FEATURE_GROUPS = [
  {
    title: 'Discovery, Apps & Media',
    items: [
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
        desc: 'Use saved address data to find nearby users',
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
        icon: Code2,
        color: 'violet'
      },
      {
        key: 'businessManagementEnabled',
        label: 'Business Management (Global)',
        desc: 'Master toggle for the PulseChat Business Management module',
        icon: Briefcase,
        color: 'indigo'
      },
      {
        key: 'businessCreationEnabled',
        label: 'Business Room Creation',
        desc: 'Allow users to create new Business Rooms',
        icon: Briefcase,
        color: 'indigo'
      },
      {
        key: 'businessBillingEnabled',
        label: 'Business Billing & Invoices',
        desc: 'Enable invoice creation, GST billing, and PDF generation',
        icon: FileText,
        color: 'emerald'
      },
      {
        key: 'businessExcelExportEnabled',
        label: 'Business Excel & CSV Exports',
        desc: 'Allow exporting business reports to Excel and CSV',
        icon: BarChart2,
        color: 'cyan'
      },
      {
        key: 'businessStoriesEnabled',
        label: 'Business Stories',
        desc: 'Enable separate Business Stories for promotions & updates',
        icon: CircleDashed,
        color: 'violet'
      },
      {
        key: 'imageUploadEnabled',
        label: 'Image Upload',
        desc: 'Allow image uploads across the application',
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
    ]
  },
  {
    title: 'Core Messaging & Communication',
    items: [
      {
        key: 'chatEnabled',
        label: 'Messaging & Chats',
        desc: 'Enable direct and group chat messaging',
        icon: MessageSquare,
        color: 'indigo'
      },
      {
        key: 'statusesEnabled',
        label: 'Pulse Stories',
        desc: 'Enable user & official status stories',
        icon: CircleDashed,
        color: 'violet'
      },
      {
        key: 'storyBackgroundImageEnabled',
        label: 'Story Background Images',
        desc: 'Allow image backgrounds on user & official stories',
        icon: CircleDashed,
        color: 'cyan'
      },
      {
        key: 'storyMediaEnabled',
        label: 'Story Video & Multi-Image',
        desc: 'Allow video & packed multi-image uploads in user & official stories',
        icon: CircleDashed,
        color: 'emerald'
      },
      {
        key: 'storyAudioEnabled',
        label: 'Story Audio & YouTube Music',
        desc: 'Allow direct audio uploads, sound links & YouTube songs in stories',
        icon: Mic,
        color: 'indigo'
      },
      {
        key: 'callsEnabled',
        label: 'Audio & Video Calls',
        desc: 'Enable WebRTC voice and video calling',
        icon: Phone,
        color: 'emerald'
      },
      {
        key: 'voiceMessagesEnabled',
        label: 'Voice Messages',
        desc: 'Allow recording and sending voice notes',
        icon: Mic,
        color: 'cyan'
      },
      {
        key: 'fileSharingEnabled',
        label: 'File Sharing',
        desc: 'Allow file and document attachments in chats',
        icon: FileText,
        color: 'indigo'
      },
      {
        key: 'pollsEnabled',
        label: 'Polls',
        desc: 'Allow creating interactive polls in chats & stories',
        icon: BarChart2,
        color: 'violet'
      }
    ]
  },
  {
    title: 'Business Module Sub-Controls',
    items: [
      {
        key: 'businessVerificationRequired',
        label: 'Business Creator Verification',
        desc: 'Require admin verification before users can create Business Rooms',
        icon: ShieldCheck,
        color: 'indigo'
      },
      {
        key: 'businessApprovalRequired',
        label: 'Manual Business Approval',
        desc: 'Hold newly created businesses in pending approval queue',
        icon: ShieldCheck,
        color: 'violet'
      },
      {
        key: 'businessCustomersEnabled',
        label: 'Business CRM & Customers',
        desc: 'Enable customer management inside Business Rooms',
        icon: Users,
        color: 'emerald'
      },
      {
        key: 'businessProductsEnabled',
        label: 'Business Products',
        desc: 'Enable product catalog management',
        icon: Briefcase,
        color: 'cyan'
      },
      {
        key: 'businessInventoryEnabled',
        label: 'Inventory & Stock Tracking',
        desc: 'Enable stock adjustments and low-stock alerts',
        icon: Sliders,
        color: 'indigo'
      },
      {
        key: 'businessGstEnabled',
        label: 'Indian GST Billing',
        desc: 'Enable CGST / SGST / IGST calculations on invoices',
        icon: FileText,
        color: 'emerald'
      },
      {
        key: 'businessUpiQrEnabled',
        label: 'UPI QR Code on Invoices',
        desc: 'Allow business owners to upload and display UPI payment QR images',
        icon: ImageIcon,
        color: 'cyan'
      },
      {
        key: 'businessPdfEnabled',
        label: 'Invoice PDF & Print',
        desc: 'Allow generating printable PDF and thermal invoices',
        icon: FileText,
        color: 'violet'
      },
      {
        key: 'businessAnnouncementsEnabled',
        label: 'Business Announcements',
        desc: 'Allow businesses to publish notices to customers',
        icon: Bell,
        color: 'indigo'
      },
      {
        key: 'businessStaffEnabled',
        label: 'Staff & Role Permissions',
        desc: 'Allow owners to invite employees with custom permissions',
        icon: Users,
        color: 'cyan'
      },
      {
        key: 'businessAnalyticsEnabled',
        label: 'Business Analytics',
        desc: 'Show sales and payment insights inside Business Dashboards',
        icon: BarChart2,
        color: 'emerald'
      }
    ]
  },
  {
    title: 'Platform, Security & Access',
    items: [
      {
        key: 'e2eeEnabled',
        label: 'End-to-End Encryption',
        desc: 'Client-side cryptographic message encryption',
        icon: Lock,
        color: 'emerald'
      },
      {
        key: 'userRegistrationEnabled',
        label: 'User Registration',
        desc: 'Allow new users to create accounts',
        icon: Users,
        color: 'cyan'
      },
      {
        key: 'announcementsEnabled',
        label: 'System Announcements',
        desc: 'Show global admin announcement banners',
        icon: Bell,
        color: 'violet'
      },
      {
        key: 'notificationsEnabled',
        label: 'Push Notifications',
        desc: 'Enable browser & mobile call/message alerts',
        icon: Bell,
        color: 'indigo'
      },
      {
        key: 'allowOldDataRequests',
        label: 'Account Data Requests',
        desc: 'Allow users to request old account data recovery',
        icon: ShieldCheck,
        color: 'emerald'
      }
    ]
  }
];

const colorMap = {
  violet: { text: 'text-violet-400', bg: 'bg-violet-900/25', on: 'text-violet-400' },
  indigo: { text: 'text-indigo-400', bg: 'bg-indigo-900/25', on: 'text-indigo-400' },
  cyan: { text: 'text-cyan-400', bg: 'bg-cyan-900/25', on: 'text-cyan-400' },
  emerald: { text: 'text-emerald-400', bg: 'bg-emerald-900/25', on: 'text-emerald-400' }
};

export const FeatureManagementTab = ({ token, onSettingsSaved, showMsg }) => {
  const cachedFlags = getTabCache('admin:feature-flags');
  const [flags, setFlags] = useState(cachedFlags?.flags || {});
  const [radius, setRadius] = useState(cachedFlags?.radius || { default: 50, max: 500 });
  const [loading, setLoading] = useState(!cachedFlags);
  const [saving, setSaving] = useState(false);

  const loadFlags = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/admin/settings', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success && data.settings) {
        const f = data.settings.featureFlags || {};
        const r = {
          default: f.defaultMatchingRadius ?? 50,
          max: f.maximumMatchingRadius ?? 500
        };
        setFlags(f);
        setRadius(r);
        setTabCache('admin:feature-flags', { flags: f, radius: r });
      }
    } catch {}
    setLoading(false);
  }, [token]);

  useEffect(() => {
    loadFlags(Boolean(cachedFlags));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleToggle = (key) => {
    setFlags((f) => ({ ...f, [key]: f[key] === false }));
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
            defaultMatchingRadius: Number(radius.default) || 50,
            maximumMatchingRadius: Number(radius.max) || 500
          }
        })
      });
      const data = await res.json();
      if (data.success) {
        const nextFlags = data.settings?.featureFlags || {
          ...flags,
          defaultMatchingRadius: Number(radius.default) || 50,
          maximumMatchingRadius: Number(radius.max) || 500
        };
        const nextRadius = {
          default: nextFlags.defaultMatchingRadius ?? 50,
          max: nextFlags.maximumMatchingRadius ?? 500
        };
        setFlags(nextFlags);
        setRadius(nextRadius);
        setTabCache('admin:feature-flags', { flags: nextFlags, radius: nextRadius });
        showMsg('Feature settings saved!');
        if (onSettingsSaved) onSettingsSaved(data.settings);
      } else {
        showMsg(data.message || 'Save failed.');
      }
    } catch {
      showMsg('Network error.');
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
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-white font-bold text-lg">Centralized Feature Management</h2>
          <p className="text-slate-400 text-xs mt-0.5">
            Customize all platform modules and limits in real time without redeployment.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white px-5 py-2.5 rounded-xl text-xs font-semibold shadow-lg shadow-violet-900/40 disabled:opacity-50 cursor-pointer"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>Save All Changes</span>
        </button>
      </div>

      {FEATURE_GROUPS.map((group) => (
        <div key={group.title} className="space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-violet-300/80 px-1">
            {group.title}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {group.items.map(({ key, label, desc, icon: Icon, color }) => {
              const c = colorMap[color];
              const isOn = flags[key] !== false;
              return (
                <div
                  key={key}
                  className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-violet-700/50 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl ${c.bg} flex items-center justify-center shrink-0`}>
                      <Icon size={18} className={c.text} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-white text-sm font-semibold truncate">{label}</div>
                      <div className="text-slate-400 text-xs line-clamp-1">{desc}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggle(key)}
                    className={`transition-colors cursor-pointer shrink-0 ${isOn ? c.on : 'text-slate-600'}`}
                    title={isOn ? 'Turn off' : 'Turn on'}
                  >
                    {isOn ? <ToggleRight size={34} /> : <ToggleLeft size={34} />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Matching Radius */}
      <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Sliders size={16} className="text-violet-400" />
          <span className="text-white font-semibold text-sm">Friend Match Radius Configuration</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-violet-300 mb-1">Default Radius (km)</label>
            <input
              type="number"
              min={1}
              value={radius.default}
              onChange={(e) => setRadius((r) => ({ ...r, default: e.target.value }))}
              className="w-full bg-[#120e24] border border-violet-900/40 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs text-violet-300 mb-1">Maximum Radius (km)</label>
            <input
              type="number"
              min={1}
              value={radius.max}
              onChange={(e) => setRadius((r) => ({ ...r, max: e.target.value }))}
              className="w-full bg-[#120e24] border border-violet-900/40 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
