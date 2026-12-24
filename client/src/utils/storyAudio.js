/**
 * Shared helpers for Story audio / YouTube music parsing and playback.
 */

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
    playsinline: '1'
  });
  return `https://www.youtube.com/embed/${youtubeId}?${params.toString()}`;
};
