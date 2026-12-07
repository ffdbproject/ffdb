// ============================================================
// FFDB - Safe Video & Audio URL Helpers
// Validates external media URLs and builds safe embed descriptors.
// ============================================================

export function parseVideoSource(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Local uploaded video
  if (trimmed.startsWith('/uploads/') && /\.(mp4|webm|ogv)(\?|$)/i.test(trimmed)) {
    return { kind: 'video', src: trimmed };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

  // YouTube (watch, shorts, live, youtu.be, embed)
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        kind: 'iframe',
        src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
        provider: 'YouTube',
      };
    }
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    let id = parsed.searchParams.get('v');
    if (!id) {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live'].includes(parts[0]) && parts[1]) {
        id = parts[1];
      }
    }
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        kind: 'iframe',
        src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
        provider: 'YouTube',
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const parts = parsed.pathname.split('/').filter(Boolean);
    const id = parts.find((seg) => /^\d+$/.test(seg));
    if (id) {
      return {
        kind: 'iframe',
        src: `https://player.vimeo.com/video/${id}?autoplay=1`,
        provider: 'Vimeo',
      };
    }
  }

  // Direct HTML5 video (e.g., Wikimedia Commons .webm / .mp4 / .ogv)
  if (/\.(mp4|webm|ogv)(\?|$)/i.test(parsed.pathname)) {
    return { kind: 'video', src: parsed.toString() };
  }

  return null;
}

export function isSafeAudioUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
