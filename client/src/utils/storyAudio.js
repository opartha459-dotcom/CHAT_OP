/**
 * Shared helpers for Story audio / YouTube music parsing and built-in Web Audio playback.
 */

export const STORY_MUSIC_LIBRARY = [
  { id: 'sunset-lofi', title: 'Sunset Lo-Fi', mood: 'Chill', url: 'builtin:sunset-lofi', notes: [261.63, 329.63, 392.0, 493.88], tempoMs: 680, wave: 'sine' },
  { id: 'midnight-pulse', title: 'Midnight Pulse', mood: 'Synth', url: 'builtin:midnight-pulse', notes: [220.0, 261.63, 329.63, 392.0], tempoMs: 460, wave: 'triangle' },
  { id: 'ocean-calm', title: 'Ocean Breeze', mood: 'Ambient', url: 'builtin:ocean-calm', notes: [196.0, 246.94, 293.66, 392.0], tempoMs: 820, wave: 'sine' },
  { id: 'neon-arcade', title: 'Neon Groove', mood: 'Upbeat', url: 'builtin:neon-arcade', notes: [293.66, 349.23, 440.0, 523.25], tempoMs: 360, wave: 'triangle' },
  { id: 'morning-glow', title: 'Morning Glow', mood: 'Warm', url: 'builtin:morning-glow', notes: [246.94, 293.66, 369.99, 440.0], tempoMs: 620, wave: 'sine' },
  { id: 'cosmic-drift', title: 'Cosmic Drift', mood: 'Dreamy', url: 'builtin:cosmic-drift', notes: [174.61, 220.0, 261.63, 349.23], tempoMs: 760, wave: 'sine' },
  { id: 'rainy-cafe', title: 'Rainy Cafe', mood: 'Lo-Fi', url: 'builtin:rainy-cafe', notes: [220.0, 246.94, 293.66, 329.63], tempoMs: 700, wave: 'sine' },
  { id: 'city-lights', title: 'City Lights', mood: 'Night', url: 'builtin:city-lights', notes: [261.63, 311.13, 392.0, 466.16], tempoMs: 500, wave: 'triangle' },
  { id: 'golden-hour', title: 'Golden Hour', mood: 'Acoustic', url: 'builtin:golden-hour', notes: [293.66, 369.99, 440.0, 587.33], tempoMs: 580, wave: 'sine' },
  { id: 'retro-wave', title: 'Retro Wave', mood: 'Retro', url: 'builtin:retro-wave', notes: [196.0, 293.66, 349.23, 440.0], tempoMs: 390, wave: 'triangle' },
  { id: 'soft-clouds', title: 'Soft Clouds', mood: 'Calm', url: 'builtin:soft-clouds', notes: [261.63, 329.63, 349.23, 392.0], tempoMs: 880, wave: 'sine' },
  { id: 'velvet-sky', title: 'Velvet Sky', mood: 'Romantic', url: 'builtin:velvet-sky', notes: [220.0, 277.18, 329.63, 415.3], tempoMs: 650, wave: 'sine' },
  { id: 'pixel-dash', title: 'Pixel Dash', mood: 'Energetic', url: 'builtin:pixel-dash', notes: [329.63, 392.0, 493.88, 659.25], tempoMs: 300, wave: 'square' },
  { id: 'deep-focus', title: 'Deep Focus', mood: 'Focus', url: 'builtin:deep-focus', notes: [164.81, 196.0, 246.94, 329.63], tempoMs: 900, wave: 'sine' },
  { id: 'summer-vibes', title: 'Summer Vibes', mood: 'Pop', url: 'builtin:summer-vibes', notes: [261.63, 329.63, 392.0, 523.25], tempoMs: 420, wave: 'triangle' },
  { id: 'desert-mirage', title: 'Desert Mirage', mood: 'Cinematic', url: 'builtin:desert-mirage', notes: [196.0, 233.08, 293.66, 392.0], tempoMs: 740, wave: 'triangle' },
  { id: 'starlight-echo', title: 'Starlight Echo', mood: 'Dreamy', url: 'builtin:starlight-echo', notes: [246.94, 329.63, 392.0, 493.88], tempoMs: 720, wave: 'sine' },
  { id: 'cyber-funk', title: 'Cyber Funk', mood: 'Synth', url: 'builtin:cyber-funk', notes: [146.83, 220.0, 261.63, 329.63], tempoMs: 340, wave: 'sawtooth' },
  { id: 'forest-mist', title: 'Forest Mist', mood: 'Ambient', url: 'builtin:forest-mist', notes: [174.61, 207.65, 261.63, 311.13], tempoMs: 860, wave: 'sine' },
  { id: 'morning-coffee', title: 'Morning Coffee', mood: 'Chill', url: 'builtin:morning-coffee', notes: [293.66, 329.63, 392.0, 440.0], tempoMs: 600, wave: 'sine' },
  { id: 'electric-dream', title: 'Electric Dream', mood: 'Upbeat', url: 'builtin:electric-dream', notes: [246.94, 311.13, 369.99, 493.88], tempoMs: 370, wave: 'triangle' },
  { id: 'midnight-rain', title: 'Midnight Rain', mood: 'Lo-Fi', url: 'builtin:midnight-rain', notes: [196.0, 246.94, 293.66, 369.99], tempoMs: 780, wave: 'sine' },
  { id: 'horizon-bloom', title: 'Horizon Bloom', mood: 'Warm', url: 'builtin:horizon-bloom', notes: [261.63, 293.66, 349.23, 440.0], tempoMs: 640, wave: 'sine' },
  { id: 'night-drive', title: 'Night Drive', mood: 'Night', url: 'builtin:night-drive', notes: [185.0, 220.0, 277.18, 369.99], tempoMs: 440, wave: 'triangle' }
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
