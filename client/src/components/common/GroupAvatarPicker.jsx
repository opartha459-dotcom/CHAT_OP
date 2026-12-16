import React, { useState, useRef } from 'react';
import { Upload, RefreshCw, X, Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { ImageCropModal } from './ImageCropModal';

const DICEBEAR_STYLES = [
  'lorelei',
  'shapes',
  'thumbs',
  'bottts',
  'avataaars',
  'fun-emoji',
  'micah',
  'pixel-art',
  'adventurer',
  'notionists'
];
const DEFAULT_SEEDS = ['Alice', 'Orbit', 'Pulse', 'Nova', 'Atlas', 'Echo', 'Zephyr', 'Pixel'];

export function buildPresetList(batchIndex = 0, preferredStyle = null) {
  return DEFAULT_SEEDS.map((seed, idx) => {
    const style = preferredStyle || DICEBEAR_STYLES[(idx + batchIndex * 3) % DICEBEAR_STYLES.length];
    const finalSeed = batchIndex > 0 ? `${seed}-${batchIndex}` : seed;
    return `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(finalSeed)}`;
  });
}

export const FreeAvatarPresetGrid = ({
  value,
  onSelect,
  title = 'Choose a Free Avatar',
  preferredStyle = null,
  columnsClass = 'grid-cols-4 sm:grid-cols-8',
  maxHeightClass = 'max-h-40'
}) => {
  const [presets, setPresets] = useState(() => buildPresetList(0, preferredStyle));
  const [batchCount, setBatchCount] = useState(1);

  const handleLoadMore = () => {
    const nextBatch = batchCount;
    setPresets((prev) => [...prev, ...buildPresetList(nextBatch, preferredStyle)]);
    setBatchCount((c) => c + 1);
  };

  return (
    <div className="space-y-2">
      {title && (
        <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          {title}
        </span>
      )}
      <div className={`${maxHeightClass} overflow-y-auto pr-0.5`}>
        <div className={`grid ${columnsClass} gap-1.5`}>
          {presets.map((url) => {
            const selected = value === url;
            return (
              <button
                key={url}
                type="button"
                onClick={() => onSelect?.(url)}
                className={`aspect-square rounded-xl overflow-hidden border transition cursor-pointer bg-slate-950 ${
                  selected
                    ? 'border-violet-500 ring-2 ring-violet-500/50 scale-105'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
                title="Select free avatar"
              >
                <img src={url} alt="" className="w-full h-full object-cover" />
              </button>
            );
          })}
        </div>
      </div>
      <button
        type="button"
        onClick={handleLoadMore}
        className="w-full py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition border border-slate-700/60"
      >
        <RefreshCw className="w-3 h-3" />
        <span>Load More Avatars</span>
      </button>
    </div>
  );
};

export const GroupAvatarPicker = ({ value, onChange }) => {
  const { user, token } = useAuth();
  const { isFeatureEnabled } = useFeatureFlags();
  const fileInputRef = useRef(null);
  const blobUrlRef = useRef(null);

  const [presets, setPresets] = useState(() => buildPresetList(0));
  const [batchCount, setBatchCount] = useState(1);
  const [cropSrc, setCropSrc] = useState('');
  const [isCropOpen, setIsCropOpen] = useState(false);

  const isAdmin = user?.role === 'admin';
  const canUpload =
    isAdmin ||
    (isFeatureEnabled('customAvatarUpload') &&
      isFeatureEnabled('fileSharingEnabled') &&
      isFeatureEnabled('imageUploadEnabled'));

  const handleLoadMore = () => {
    const nextBatch = batchCount;
    setPresets((prev) => [...prev, ...buildPresetList(nextBatch)]);
    setBatchCount((c) => c + 1);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const localUrl = URL.createObjectURL(file);
    blobUrlRef.current = localUrl;
    setCropSrc(localUrl);
    setIsCropOpen(true);
    e.target.value = '';
  };

  const closeCropModal = () => {
    setIsCropOpen(false);
    setCropSrc('');
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  return (
    <div className="space-y-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
          <span>Group Image</span>
        </span>
        <div className="flex items-center gap-1.5">
          {canUpload && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition"
              title="Upload custom group image"
            >
              <Upload className="w-3 h-3" />
              <span>Upload</span>
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="p-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer transition"
              title="Remove group image"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>

      {!canUpload && (
        <p className="text-[10px] text-amber-400/90">
          Custom image upload is disabled by admin — choose from the preset avatars below.
        </p>
      )}

      {/* Free DiceBear Avatar Presets */}
      <div className="max-h-36 overflow-y-auto pr-0.5">
        <div className="grid grid-cols-8 gap-1.5">
          {presets.map((url) => {
            const selected = value === url;
            return (
              <button
                key={url}
                type="button"
                onClick={() => onChange(url)}
                className={`aspect-square rounded-xl overflow-hidden border transition cursor-pointer bg-slate-950 ${
                  selected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/50 scale-105'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
                title="Select avatar"
              >
                <img src={url} alt="" className="w-full h-full object-cover" />
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={handleLoadMore}
        className="w-full py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition border border-slate-700/60"
      >
        <RefreshCw className="w-3 h-3" />
        <span>Load More Avatars</span>
      </button>

      <ImageCropModal
        isOpen={isCropOpen}
        onClose={closeCropModal}
        imageSrc={cropSrc}
        initialAspectRatio="1:1"
        token={token}
        uploadEndpoint={isAdmin ? '/api/admin/upload' : '/api/users/upload'}
        title="Crop Group Image"
        onCropComplete={(finalUrl) => onChange(finalUrl)}
      />
    </div>
  );
};
