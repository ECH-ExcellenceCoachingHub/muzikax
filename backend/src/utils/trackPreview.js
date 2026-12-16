/**
 * Paid-track previews.
 *
 * Paid tracks used to send their full audio file to every visitor; the 40 s
 * limit was only enforced by the web player, so anyone could download the
 * whole track for free. Now:
 *   - every API response swaps a paid track's audioURL for /api/tracks/:id/preview
 *     (see middleware/paidAudioGuard.js), unless the caller is its owner or an admin;
 *   - that endpoint serves a PREVIEW_SECONDS clip cut by ffmpeg and stored in S3;
 *   - buyers fetch the full file from GET /api/tracks/:id/full-audio.
 */
const fsp = require('fs').promises;
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const Track = require('../models/Track');
const Payment = require('../models/Payment');
const { uploadToS3Direct, getDownloadSignedUrl } = require('./s3');
const { isAllowedTrackAudioUrl } = require('./audioUrlAllowlist');

const execFileAsync = promisify(execFile);

const PREVIEW_SECONDS = Number(process.env.PREVIEW_SECONDS || 40);
// Used only if ffmpeg cannot cut a clip: about PREVIEW_SECONDS of audio at 128 kbps
const FALLBACK_PREVIEW_BYTES = Math.ceil((PREVIEW_SECONDS * 128000) / 8);

const idOf = (value) => (value && value._id ? value._id : value)?.toString();

const isOwnerOrAdmin = (user, track) =>
  !!user && (user.role === 'admin' || (!!track.creatorId && idOf(track.creatorId) === idOf(user._id)));

/** Owner, admin or buyer of a paid track (free tracks: everyone) */
const canAccessFullAudio = async (user, track) => {
  if (track.paymentType !== 'paid') return true;
  if (!user) return false;
  if (isOwnerOrAdmin(user, track)) return true;
  return !!(await Payment.exists({ trackId: track._id, buyerId: user._id, status: 'completed' }));
};

/** A URL the server can download: S3 objects get a short-lived signed URL */
const toFetchableUrl = async (url) => {
  if (!url) return null;
  if (url.includes('amazonaws.com')) {
    try {
      const key = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
      return await getDownloadSignedUrl(key);
    } catch (e) {
      return url;
    }
  }
  return url;
};

const generatePreview = async (track) => {
  if (!track.audioURL || !isAllowedTrackAudioUrl(track.audioURL)) {
    throw new Error('Track audio is not stored where previews can be made from');
  }
  const source = await toFetchableUrl(track.audioURL);
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'muzikax-preview-'));
  const out = path.join(dir, 'preview.mp3');
  try {
    // "-t" before "-i" makes ffmpeg read only the first PREVIEW_SECONDS of the source.
    // execFile (no shell) so the URL can never be interpreted as a command.
    const fadeStart = Math.max(0, PREVIEW_SECONDS - 3);
    await execFileAsync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-t', String(PREVIEW_SECONDS),
      '-i', source,
      '-vn', '-ac', '2', '-b:a', '128k',
      '-af', `afade=t=out:st=${fadeStart}:d=3`,
      out
    ], { timeout: 120000 });

    const buffer = await fsp.readFile(out);
    const url = await uploadToS3Direct(buffer, `previews/${track._id}-${Date.now()}.mp3`, 'audio/mpeg');
    await Track.updateOne({ _id: track._id }, { $set: { previewURL: url } });
    return url;
  } finally {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
};

// One generation per track at a time, however many listeners arrive together
const inFlight = new Map();

/** The preview clip's URL, cutting it first if it does not exist yet */
const ensurePreview = (track) => {
  if (track.previewURL) return Promise.resolve(track.previewURL);
  const id = track._id.toString();
  if (!inFlight.has(id)) {
    inFlight.set(id, generatePreview(track).finally(() => inFlight.delete(id)));
  }
  return inFlight.get(id);
};

/** Fire-and-forget: used after upload/edit so the first listener does not wait */
const queuePreview = (track) => {
  if (!track || track.paymentType !== 'paid' || track.previewURL || !track.audioURL) return;
  ensurePreview(track).catch((err) =>
    console.warn(`Preview for track ${track._id} not generated yet:`, err.message));
};

module.exports = {
  PREVIEW_SECONDS,
  FALLBACK_PREVIEW_BYTES,
  isOwnerOrAdmin,
  canAccessFullAudio,
  toFetchableUrl,
  ensurePreview,
  queuePreview
};
