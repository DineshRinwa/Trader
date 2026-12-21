const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts an 11-character YouTube video ID from standard watch, share, shorts, live, or embed URLs.
 */
export function extractYouTubeId(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_RE.test(id) ? id : null;
  }

  const vParam = parsed.searchParams.get('v');
  if (vParam && YOUTUBE_ID_RE.test(vParam)) {
    return vParam;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(segments[0])) {
    const id = segments[1];
    return YOUTUBE_ID_RE.test(id) ? id : null;
  }

  return null;
}

/**
 * Validates and normalizes an optional YouTube URL for persistence.
 * Returns null for empty values, or throws a 400 error if invalid.
 */
export function sanitizeYouTubeUrl(rawUrl) {
  if (rawUrl === undefined) return undefined;
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return null;

  const id = extractYouTubeId(trimmed);
  if (!id) {
    const err = new Error('Please enter a valid YouTube video URL (youtube.com or youtu.be).');
    err.statusCode = 400;
    throw err;
  }

  return trimmed;
}
