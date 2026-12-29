import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Scissors,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  Check,
  Loader2,
  AlertCircle,
  ZoomIn,
  Crop
} from 'lucide-react';

const ASPECT_PRESETS = [
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: 'original', label: 'Original', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 }
];

const formatTime = (sec = 0) => {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
};

export const VideoTrimCropModal = ({
  isOpen,
  file,
  onCancel,
  onConfirm,
  maxDurationSeconds = 0,
  defaultAspect = '9:16',
  title = 'Trim & Crop Video',
  isOfficial = false
}) => {
  const videoRef = useRef(null);
  const frameRef = useRef(null);
  const dragRef = useRef(null);
  const [objectUrl, setObjectUrl] = useState('');
  const [videoMeta, setVideoMeta] = useState({ width: 0, height: 0, duration: 0 });
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);

  const [aspectId, setAspectId] = useState(defaultAspect);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const effectiveMax = isOfficial ? 0 : Math.max(0, Number(maxDurationSeconds) || 0);

  useEffect(() => {
    if (!isOpen || !file) return undefined;
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    setVideoMeta({ width: 0, height: 0, duration: 0 });
    setStartTime(0);
    setEndTime(0);
    setCurrentTime(0);
    setIsPlaying(true);
    setIsMuted(false);
    setAspectId(defaultAspect);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setProcessing(false);
    setProgress(0);
    setError('');
    return () => {
      URL.revokeObjectURL(url);
      setObjectUrl('');
    };
  }, [isOpen, file, defaultAspect]);

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    const dur = Number.isFinite(v.duration) ? v.duration : 0;
    setVideoMeta({ width: v.videoWidth || 720, height: v.videoHeight || 1280, duration: dur });
    setStartTime(0);
    setEndTime(effectiveMax > 0 && dur > effectiveMax ? effectiveMax : dur);
    setCurrentTime(0);
    v.play().catch(() => setIsPlaying(false));
  };

  useEffect(() => {
    if (!isOpen || !videoRef.current || !videoMeta.duration) return;
    const v = videoRef.current;
    const onTimeUpdate = () => {
      if (v.currentTime >= endTime - 0.05) {
        v.currentTime = startTime;
        if (isPlaying) v.play().catch(() => {});
      }
      setCurrentTime(v.currentTime);
    };
    v.addEventListener('timeupdate', onTimeUpdate);
    return () => v.removeEventListener('timeupdate', onTimeUpdate);
  }, [isOpen, startTime, endTime, isPlaying, videoMeta.duration]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.currentTime < startTime || v.currentTime >= endTime - 0.05) {
        v.currentTime = startTime;
      }
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handleStartChange = (val) => {
    const nextStart = Math.max(0, Math.min(val, videoMeta.duration - 0.3));
    let nextEnd = endTime;
    if (nextStart >= nextEnd - 0.3) {
      nextEnd = Math.min(videoMeta.duration, nextStart + 0.3);
    }
    if (effectiveMax > 0 && nextEnd - nextStart > effectiveMax) {
      nextEnd = Math.min(videoMeta.duration, nextStart + effectiveMax);
    }
    setStartTime(nextStart);
    setEndTime(nextEnd);
    if (videoRef.current) videoRef.current.currentTime = nextStart;
  };

  const handleEndChange = (val) => {
    let nextEnd = Math.max(0.3, Math.min(val, videoMeta.duration));
    let nextStart = startTime;
    if (nextEnd <= nextStart + 0.3) {
      nextStart = Math.max(0, nextEnd - 0.3);
    }
    if (effectiveMax > 0 && nextEnd - nextStart > effectiveMax) {
      nextStart = Math.max(0, nextEnd - effectiveMax);
    }
    setStartTime(nextStart);
    setEndTime(nextEnd);
  };

  const activePreset = ASPECT_PRESETS.find((p) => p.id === aspectId) || ASPECT_PRESETS[0];
  const targetRatio =
    activePreset.ratio ||
    (videoMeta.width && videoMeta.height ? videoMeta.width / videoMeta.height : 9 / 16);

  const selectedDuration = Math.max(0, endTime - startTime);
  const isModified =
    startTime > 0.1 ||
    endTime < Math.max(0, videoMeta.duration - 0.15) ||
    zoom > 1.01 ||
    Math.abs(pan.x) > 1 ||
    Math.abs(pan.y) > 1 ||
    aspectId !== 'original';

  const onPointerDown = (e) => {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPan({
        x: Math.max(-200, Math.min(200, dragRef.current.origX + dx)),
        y: Math.max(-200, Math.min(200, dragRef.current.origY + dy))
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const handleReset = () => {
    setAspectId(defaultAspect);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setStartTime(0);
    setEndTime(effectiveMax > 0 && videoMeta.duration > effectiveMax ? effectiveMax : videoMeta.duration);
    if (videoRef.current) videoRef.current.currentTime = 0;
  };

  const handleConfirm = useCallback(async () => {
    if (!file || processing) return;
    if (effectiveMax > 0 && selectedDuration > effectiveMax + 0.25) {
      setError(`Please trim the video to ${effectiveMax}s or less.`);
      return;
    }

    // Fast path: untouched and within limit -> return original file immediately
    if (!isModified && (effectiveMax === 0 || videoMeta.duration <= effectiveMax + 0.25)) {
      onConfirm(file, videoMeta.duration);
      return;
    }

    // Check MediaRecorder support
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
      if (effectiveMax > 0 && videoMeta.duration > effectiveMax + 0.25) {
        setError('Your browser does not support video trimming. Please select a shorter clip.');
        return;
      }
      onConfirm(file, videoMeta.duration);
      return;
    }

    setProcessing(true);
    setProgress(5);
    setError('');

    const sourceVideo = document.createElement('video');
    sourceVideo.src = objectUrl;
    sourceVideo.playsInline = true;
    sourceVideo.crossOrigin = 'anonymous';
    sourceVideo.muted = false;

    try {
      await new Promise((resolve, reject) => {
        sourceVideo.onloadedmetadata = resolve;
        sourceVideo.onerror = () => reject(new Error('Unable to read video for trimming.'));
      });

      const vw = sourceVideo.videoWidth || 720;
      const vh = sourceVideo.videoHeight || 1280;

      // Compute output dimensions capped to 720px on the shorter edge for fast encoding & small size
      let outW;
      let outH;
      if (targetRatio >= 1) {
        outH = Math.min(720, vh);
        outW = Math.round(outH * targetRatio);
      } else {
        outW = Math.min(720, vw);
        outH = Math.round(outW / targetRatio);
      }
      outW = outW % 2 === 0 ? outW : outW + 1;
      outH = outH % 2 === 0 ? outH : outH + 1;

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');

      const canvasStream = canvas.captureStream(30);
      // Try attaching audio track if supported
      if (typeof sourceVideo.captureStream === 'function') {
        try {
          const vs = sourceVideo.captureStream();
          vs.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
        } catch {}
      } else if (typeof sourceVideo.mozCaptureStream === 'function') {
        try {
          const vs = sourceVideo.mozCaptureStream();
          vs.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
        } catch {}
      }

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const recorder = new MediaRecorder(canvasStream, {
        mimeType: chosenMime,
        videoBitsPerSecond: 2_200_000
      });

      const chunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const recordingDone = new Promise((resolve) => {
        recorder.onstop = resolve;
      });

      const frameEl = frameRef.current;
      const previewW = frameEl ? frameEl.clientWidth : outW;
      const previewH = frameEl ? frameEl.clientHeight : outH;
      const panScaleX = previewW ? outW / previewW : 1;
      const panScaleY = previewH ? outH / previewH : 1;

      // Draw video cropped & zoomed with matching cover + pan transform
      const drawFrame = () => {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, outW, outH);
        const videoRatio = vw / vh;
        const canvasRatio = outW / outH;
        let drawW = outW;
        let drawH = outH;
        if (videoRatio > canvasRatio) {
          drawH = outH;
          drawW = drawH * videoRatio;
        } else {
          drawW = outW;
          drawH = drawW / videoRatio;
        }
        drawW *= zoom;
        drawH *= zoom;
        const x = (outW - drawW) / 2 + pan.x * panScaleX;
        const y = (outH - drawH) / 2 + pan.y * panScaleY;
        ctx.drawImage(sourceVideo, x, y, drawW, drawH);
      };

      sourceVideo.currentTime = startTime;
      await new Promise((resolve) => {
        sourceVideo.onseeked = resolve;
      });

      recorder.start(100);
      await sourceVideo.play();

      const total = Math.max(0.1, endTime - startTime);
      let stopped = false;

      const step = () => {
        if (stopped) return;
        drawFrame();
        const elapsed = Math.max(0, sourceVideo.currentTime - startTime);
        setProgress(Math.min(99, Math.round((elapsed / total) * 100)));
        if (sourceVideo.currentTime >= endTime - 0.04 || sourceVideo.ended) {
          stopped = true;
          sourceVideo.pause();
          recorder.stop();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);

      await recordingDone;
      setProgress(100);

      const blob = new Blob(chunks, { type: 'video/webm' });
      const baseName = (file.name || 'video').replace(/\.[^/.]+$/, '');
      const outFile = new File([blob], `${baseName}-edited.webm`, { type: 'video/webm' });
      onConfirm(outFile, selectedDuration);
    } catch (err) {
      setError(err.message || 'Failed to trim/crop video.');
    } finally {
      sourceVideo.pause();
      sourceVideo.src = '';
      setProcessing(false);
    }
  }, [
    file,
    processing,
    effectiveMax,
    selectedDuration,
    isModified,
    videoMeta.duration,
    objectUrl,
    targetRatio,
    zoom,
    pan.x,
    pan.y,
    startTime,
    endTime,
    onConfirm
  ]);

  if (!isOpen || !file) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/92 backdrop-blur-xl flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-lg max-h-[96dvh] bg-slate-950/95 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-accent/20 border border-accent/30 text-accent flex items-center justify-center shrink-0">
              <Scissors className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">{title}</h3>
              <p className="text-[10px] text-white/55 truncate">
                {effectiveMax > 0
                  ? `Max ${effectiveMax}s allowed • Drag to crop & slide to trim`
                  : isOfficial
                    ? 'Official Story • Unlimited duration'
                    : 'Drag to crop & slide to trim'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
            aria-label="Close video editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5">
          {/* Aspect Ratio Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <Crop className="w-3.5 h-3.5 text-white/50 shrink-0 mr-0.5" />
            {ASPECT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={processing}
                onClick={() => {
                  setAspectId(preset.id);
                  setPan({ x: 0, y: 0 });
                }}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer shrink-0 border ${
                  aspectId === preset.id
                    ? 'bg-accent text-white border-accent shadow-sm'
                    : 'bg-white/5 hover:bg-white/12 text-white/75 border-white/10'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Crop Preview Stage */}
          <div className="flex justify-center bg-black/50 rounded-2xl p-2 border border-white/10">
            <div
              ref={frameRef}
              onPointerDown={onPointerDown}
              className="relative overflow-hidden rounded-xl bg-black border border-white/20 cursor-grab active:cursor-grabbing touch-none select-none w-full max-w-[300px]"
              style={{
                aspectRatio: `${targetRatio}`,
                maxHeight: '42dvh'
              }}
            >
              {objectUrl && (
                <video
                  ref={videoRef}
                  src={objectUrl}
                  playsInline
                  muted={isMuted}
                  onLoadedMetadata={handleLoadedMetadata}
                  className="w-full h-full object-cover pointer-events-none"
                  style={{
                    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`
                  }}
                />
              )}
              {/* Playback controls overlay */}
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={togglePlay}
                  className="pointer-events-auto w-8 h-8 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center border border-white/15 cursor-pointer"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                </button>
                <span className="px-2 py-0.5 rounded-full bg-black/65 border border-white/15 text-[10px] font-mono font-bold text-white">
                  {formatTime(selectedDuration)}
                  {effectiveMax > 0 ? ` / ${effectiveMax}s` : ''}
                </span>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setIsMuted((m) => !m)}
                  className="pointer-events-auto w-8 h-8 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center border border-white/15 cursor-pointer"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Trim Range Controls */}
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-white/85 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-accent" />
                Trim Clip
              </span>
              <span className="font-mono text-white/65">
                {formatTime(startTime)} – {formatTime(endTime)} (Total {formatTime(videoMeta.duration)})
              </span>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="text-[10px] text-white/55 w-9 shrink-0">Start</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, videoMeta.duration)}
                  step={0.1}
                  value={startTime}
                  disabled={processing || !videoMeta.duration}
                  onChange={(e) => handleStartChange(Number(e.target.value))}
                  className="flex-1 accent-indigo-500 h-1.5 cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[10px] text-white/55 w-9 shrink-0">End</span>
                <input
                  type="range"
                  min={0.3}
                  max={Math.max(0.3, videoMeta.duration)}
                  step={0.1}
                  value={endTime}
                  disabled={processing || !videoMeta.duration}
                  onChange={(e) => handleEndChange(Number(e.target.value))}
                  className="flex-1 accent-indigo-500 h-1.5 cursor-pointer"
                />
              </div>
            </div>
            {effectiveMax > 0 && videoMeta.duration > effectiveMax && (
              <p className="text-[10px] text-amber-300 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" />
                Original clip ({formatTime(videoMeta.duration)}) exceeds the {effectiveMax}s limit and was auto-trimmed.
              </p>
            )}
          </div>

          {/* Zoom Slider */}
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center gap-3">
            <ZoomIn className="w-3.5 h-3.5 text-white/60 shrink-0" />
            <span className="text-[11px] font-semibold text-white/80 shrink-0">Zoom</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              disabled={processing}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-indigo-500 h-1.5 cursor-pointer"
            />
            <span className="text-[11px] font-mono text-white/75 w-10 text-right shrink-0">
              {zoom.toFixed(2)}×
            </span>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {processing && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-white/75">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                  Trimming & cropping video...
                </span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between gap-2 shrink-0 bg-slate-950">
          <button
            type="button"
            onClick={handleReset}
            disabled={processing}
            className="h-9 px-3 rounded-full bg-white/5 hover:bg-white/12 border border-white/10 text-white/75 hover:text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={processing}
              className="h-9 px-4 rounded-full bg-white/5 hover:bg-white/12 border border-white/10 text-white/80 text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={processing || !videoMeta.duration}
              className="h-9 px-5 rounded-full bg-accent bg-accent-hover text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-50"
            >
              {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{processing ? 'Processing...' : isModified ? 'Apply & Use' : 'Use Video'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
