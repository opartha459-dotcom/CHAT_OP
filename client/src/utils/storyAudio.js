/**
 * Shared helpers for Story audio / YouTube music parsing and built-in Web Audio playback.
 */

export const STORY_MUSIC_LIBRARY = [
  { id: 'sunset-lofi', title: 'Sunset Lo-Fi', mood: 'Chill', url: 'builtin:sunset-lofi', notes: [261.63, 329.63, 392.0, 493.88], tempoMs: 680, wave: 'sine' },
  { id: 'midnight-pulse', title: 'Midnight Pulse', mood: 'Synth', url: 'builtin:midnight-pulse', notes: [220.0, 261.63, 329.63, 392.0], tempoMs: 460, wave: 'triangle' },
  { id: 'ocean-calm', title: 'Ocean Breeze', mood: 'Ambient', url: 'builtin:ocean-calm', notes: [196.0, 246.94, 293.66, 392.0], tempoMs: 820, wave: 'sine' },
  { id: 'neon-arcade', title: 'Neon Groove', mood: 'Upbeat', url: 'builtin:neon-arcade', notes: [293.66, 349.23, 440.0, 523.25], tempoMs: 360, wave: 'triangle' },
  { id: 'morning-glow', title: 'Morning Glow', mood: 'Warm', url: 'builtin:morning-glow', notes: [246.94, 293.66, 369.99, 440.0], tempoMs: 620, wave: 'sine' },
  { id: 'cosmic-drift', title: 'Cosmic Drift', mood: 'Dreamy', url: 'builtin:cosmic-drift', notes: [174.61, 220.0, 261.63, 349.23], tempoMs: 760, wave: 'sine' }
];

export const extractYouTubeId = (rawUrl = '') => {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (host.includes('youtube.com')) {
      if (parsed.searchParams.get('v')) {
        const id = parsed.searchParams.get('v');
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live');
      if (markerIdx >= 0 && parts[markerIdx + 1]) {
        const id = parts[markerIdx + 1];
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
      }
    }
  } catch {
    return '';
  }
  return '';
};

export const parseStoryAudioInput = (rawUrl = '', title = '') => {
  const url = String(rawUrl || '').trim();
  if (!url) return null;

  if (url.startsWith('builtin:')) {
    const preset = STORY_MUSIC_LIBRARY.find((t) => t.url === url);
    if (!preset) return null;
    return {
      url: preset.url,
      title: String(title || preset.title).trim(),
      sourceType: 'builtin',
      youtubeId: '',
      autoPlay: true
    };
  }

  const ytId = extractYouTubeId(url);
  if (ytId) {
    return {
      url,
      title: String(title || 'YouTube Audio').trim(),
      sourceType: 'youtube',
      youtubeId: ytId,
      autoPlay: true
    };
  }

  return {
    url,
    title: String(title || 'Story Audio').trim(),
    sourceType: 'direct',
    youtubeId: '',
    autoPlay: true
  };
};

export const getYouTubeEmbedUrl = (youtubeId, muted = false) => {
  if (!youtubeId) return '';
  const params = new URLSearchParams({
    autoplay: '1',
    loop: '1',
    playlist: youtubeId,
    mute: muted ? '1' : '0',
    controls: '0',
    modestbranding: '1',
    rel: '0',
    playsinline: '1',
    enablejsapi: '1'
  });
  return `https://www.youtube.com/embed/${youtubeId}?${params.toString()}`;
};

// ── Lightweight Web Audio synth engine for built-in Story Music presets ──────
let activeCtx = null;
let activeTimer = null;
let activeMasterGain = null;

export const stopBuiltInTrack = () => {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
  if (activeMasterGain && activeCtx) {
    try {
      activeMasterGain.gain.setTargetAtTime(0, activeCtx.currentTime, 0.05);
    } catch {}
  }
};

export const setBuiltInTrackMuted = (muted) => {
  if (activeMasterGain && activeCtx) {
    try {
      activeMasterGain.gain.setTargetAtTime(muted ? 0 : 0.14, activeCtx.currentTime, 0.05);
    } catch {}
  }
};

export const startBuiltInTrack = (urlOrId, muted = false) => {
  stopBuiltInTrack();
  const track = STORY_MUSIC_LIBRARY.find((t) => t.url === urlOrId || t.id === urlOrId);
  if (!track) return false;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!activeCtx) activeCtx = new AudioCtx();
    if (activeCtx.state === 'suspended') {
      activeCtx.resume().catch(() => {});
    }

    if (!activeMasterGain) {
      activeMasterGain = activeCtx.createGain();
      activeMasterGain.connect(activeCtx.destination);
    }
    activeMasterGain.gain.setValueAtTime(muted ? 0 : 0.14, activeCtx.currentTime);

    let step = 0;
    const playNote = () => {
      if (!activeCtx || activeCtx.state !== 'running') return;
      const now = activeCtx.currentTime;
      const freq = track.notes[step % track.notes.length];
      step++;

      const osc = activeCtx.createOscillator();
      const pad = activeCtx.createOscillator();
      const env = activeCtx.createGain();

      osc.type = track.wave || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      pad.type = 'sine';
      pad.frequency.setValueAtTime(freq / 2, now);

      env.gain.setValueAtTime(0.001, now);
      env.gain.exponentialRampToValueAtTime(0.35, now + 0.06);
      env.gain.exponentialRampToValueAtTime(0.001, now + (track.tempoMs / 1000) * 1.15);

      osc.connect(env);
      pad.connect(env);
      env.connect(activeMasterGain);

      osc.start(now);
      pad.start(now);
      osc.stop(now + (track.tempoMs / 1000) * 1.2);
      pad.stop(now + (track.tempoMs / 1000) * 1.2);
    };

    playNote();
    activeTimer = setInterval(playNote, track.tempoMs);
    return true;
  } catch {
    return false;
  }
};
