/**
 * Full audio of paid tracks lives only in the private S3 bucket.
 *
 * Uploadcare, Google Drive and CloudFront links are public: anyone who gets one can
 * download the track without paying. This copies a paid track's audio (and its
 * variants) into the bucket under paid-audio/, points the track at the direct S3 URL
 * (readable only through signed URLs, see trackPreview.toFetchableUrl), and keeps the
 * old URLs in originalAudioURL / originalAudioVariants so the move can be undone.
 *
 * Runs automatically when a track is saved as paid (models/Track.js), and for existing
 * tracks through scripts/migrate-paid-audio-to-s3.js.
 */
const axios = require('axios');
const path = require('path');
const { uploadToS3Direct, getPrivateFileUrl } = require('./s3');
const { isAllowedTrackAudioUrl } = require('./audioUrlAllowlist');

const BUCKET_NAME = (process.env.S3_BUCKET_NAME || 'muzikax').toLowerCase();
const VARIANT_KEYS = ['low', 'medium', 'high', 'm4a'];
const MAX_BYTES = 200 * 1024 * 1024;

/** A direct (non-CloudFront) URL into our bucket: private, served only signed */
const isPrivateStorageUrl = (raw) => {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && u.hostname.endsWith('.amazonaws.com') &&
      (u.hostname.startsWith(`${BUCKET_NAME}.`) || u.pathname.toLowerCase().startsWith(`/${BUCKET_NAME}/`));
  } catch (e) {
    return false;
  }
};

/** Which of a track's audio URLs are still public: [{ field, url }] */
const publicAudioOf = (track) => {
  const out = [];
  if (track.audioURL && !isPrivateStorageUrl(track.audioURL)) out.push({ field: 'audioURL', url: track.audioURL });
  for (const key of VARIANT_KEYS) {
    const url = track.audioVariants && track.audioVariants[key];
    if (url && !isPrivateStorageUrl(url)) out.push({ field: `audioVariants.${key}`, url });
  }
  return out;
};

const EXTENSIONS = { 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/flac': '.flac' };

const extensionFor = (contentType, url) => {
  const type = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (EXTENSIONS[type]) return EXTENSIONS[type];
  const ext = path.extname(new URL(url).pathname).toLowerCase();
  return /^\.(mp3|ogg|m4a|aac|wav|flac)$/.test(ext) ? ext : '.mp3';
};

/** Download one file from trusted storage and store it privately; returns the private URL */
const copyToPrivate = async (trackId, field, url) => {
  if (!isAllowedTrackAudioUrl(url)) throw new Error(`refusing to fetch untrusted URL for ${field}`);
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 120000,
    maxContentLength: MAX_BYTES,
    // Uploadcare and Drive redirect to their CDN; the allowlist was checked on the stored URL
    maxRedirects: 5
  });
  const body = Buffer.from(response.data);
  if (!body.length) throw new Error(`empty download for ${field}`);
  const contentType = response.headers['content-type'] && /^audio\//.test(response.headers['content-type'])
    ? response.headers['content-type'].split(';')[0]
    : 'audio/mpeg';
  const name = field.replace('audioVariants.', 'variant-').replace('audioURL', 'full');
  const key = `paid-audio/${trackId}/${name}-${Date.now()}${extensionFor(contentType, url)}`;
  await uploadToS3Direct(body, key, contentType);
  return { url: getPrivateFileUrl(key), bytes: body.length };
};

/**
 * Move a paid track's public audio into private storage.
 * @returns {{ moved: Array<{field, bytes}>, skipped?: string }}
 */
const moveToPrivateStorage = async (trackId) => {
  const Track = require('../models/Track');
  const track = await Track.findById(trackId)
    .select('paymentType audioURL audioVariants originalAudioURL originalAudioVariants')
    .lean();
  if (!track) return { moved: [], skipped: 'track not found' };
  if (track.paymentType !== 'paid') return { moved: [], skipped: 'not a paid track' };

  const pending = publicAudioOf(track);
  if (!pending.length) return { moved: [], skipped: 'already private' };

  const set = {};
  const moved = [];
  for (const { field, url } of pending) {
    const { url: privateUrl, bytes } = await copyToPrivate(track._id, field, url);
    set[field] = privateUrl;
    moved.push({ field, bytes });
    // Remember where it came from (only the first time: never overwrite the true original)
    if (field === 'audioURL' && !track.originalAudioURL) set.originalAudioURL = url;
    if (field.startsWith('audioVariants.')) {
      const key = field.slice('audioVariants.'.length);
      if (!(track.originalAudioVariants && track.originalAudioVariants[key])) set[`originalAudioVariants.${key}`] = url;
    }
  }

  // Only switch if the track still points at what we copied (it may have been edited meanwhile)
  const unchanged = { _id: track._id, paymentType: 'paid' };
  for (const { field, url } of pending) unchanged[field] = url;
  const result = await Track.updateOne(unchanged, { $set: set });
  if (!result.modifiedCount) return { moved: [], skipped: 'track changed during the copy; will retry on next save' };
  return { moved };
};

// One move per track at a time
const inFlight = new Map();

/** Fire-and-forget: called after a track is saved or updated */
const queueMoveToPrivate = (trackId) => {
  if (!trackId) return;
  const id = String(trackId);
  if (inFlight.has(id)) return;
  inFlight.set(id, moveToPrivateStorage(id)
    .then((r) => { if (r.moved.length) console.log(`Paid track ${id}: audio moved to private storage (${r.moved.map((m) => m.field).join(', ')})`); })
    .catch((err) => console.warn(`Paid track ${id}: audio not moved to private storage yet:`, err.message))
    .finally(() => inFlight.delete(id)));
};

module.exports = { isPrivateStorageUrl, publicAudioOf, moveToPrivateStorage, queueMoveToPrivate };
