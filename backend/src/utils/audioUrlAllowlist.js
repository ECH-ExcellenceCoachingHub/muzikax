/**
 * Which remote audio URLs the server is willing to fetch.
 *
 * The server fetches audio in the audio proxy and when it builds previews of
 * paid tracks. Without a check, a crafted URL would make it fetch internal
 * services, cloud metadata or anyone's files on our bandwidth.
 *
 * Allowed: our CloudFront domain, our own S3 bucket, and any host listed in
 * AUDIO_PROXY_ALLOWED_HOSTS (comma-separated; a leading dot such as
 * ".example.com" allows subdomains). HTTPS only, no credentials, no custom port.
 */
const BUCKET_NAME = (process.env.S3_BUCKET_NAME || 'muzikax').toLowerCase();

const configuredHosts = () => [
  process.env.CLOUDFRONT_DOMAIN,
  'd3351zjfgw127l.cloudfront.net', // default CloudFront domain used by utils/s3-cloudfront.js
  ...(process.env.AUDIO_PROXY_ALLOWED_HOSTS || '').split(',')
].map((h) => (h || '').trim().toLowerCase()).filter(Boolean);

// Google Drive share links are accepted for track audio (see GOOGLE_SHARE_LINK_SUPPORT.md)
const GOOGLE_DRIVE_HOSTS = ['drive.google.com', 'docs.google.com', '.googleusercontent.com'];

// Uploadcare CDN: most track uploads are stored there (per-project subdomains of ucarecd.net)
const UPLOADCARE_HOSTS = ['.ucarecd.net', 'ucarecdn.com', '.ucarecdn.com'];

const hostMatches = (host, list) =>
  list.some((h) => (h.startsWith('.') ? host.endsWith(h) : host === h));

const parseHttps = (raw) => {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (e) {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return null;
  return parsed;
};

/** Our own storage only (CloudFront + our S3 bucket + configured hosts) */
const isOwnStorageUrl = (raw) => {
  const parsed = parseHttps(raw);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();

  if (hostMatches(host, configuredHosts())) return true;

  // Our S3 bucket: virtual-hosted (bucket.s3.region.amazonaws.com, S3 Express) or path-style
  if (host.endsWith('.amazonaws.com')) {
    if (host.startsWith(`${BUCKET_NAME}.`)) return true;
    if (/^s3[.-]/.test(host) && parsed.pathname.toLowerCase().startsWith(`/${BUCKET_NAME}/`)) return true;
  }
  return false;
};

/** Stored track audio: our storage, Uploadcare, or a Google Drive link */
const isAllowedTrackAudioUrl = (raw) => {
  if (isOwnStorageUrl(raw)) return true;
  const parsed = parseHttps(raw);
  return !!parsed && hostMatches(parsed.hostname.toLowerCase(), [...UPLOADCARE_HOSTS, ...GOOGLE_DRIVE_HOSTS]);
};

const AUDIO_URL_MESSAGE = 'Audio must be an https link to MuzikaX storage, Uploadcare or Google Drive';

/** A non-empty audio URL that is not allowed (empty values are left to `required`) */
const isBadAudioUrl = (value) => typeof value === 'string' && value !== '' && !isAllowedTrackAudioUrl(value);

/** Throws (400) if a Mongo update sets audioURL or an audio variant to a URL that is not allowed */
const assertAudioUpdateAllowed = (update) => {
  if (!update || typeof update !== 'object') return;
  for (const part of [update, update.$set || {}]) {
    for (const [key, value] of Object.entries(part)) {
      let values = [];
      if (key === 'audioURL' || key.startsWith('audioVariants.')) values = [value];
      else if (key === 'audioVariants' && value && typeof value === 'object') values = Object.values(value);
      if (values.some(isBadAudioUrl)) {
        const err = new Error(AUDIO_URL_MESSAGE);
        err.statusCode = 400;
        throw err;
      }
    }
  }
};

module.exports = { isOwnStorageUrl, isAllowedTrackAudioUrl, isBadAudioUrl, assertAudioUpdateAllowed, AUDIO_URL_MESSAGE };
