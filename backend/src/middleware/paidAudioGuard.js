/**
 * Keeps the full audio of paid tracks out of API responses.
 *
 * Tracks reach the client through many controllers (lists, charts, search,
 * playlists, albums, populated fields, lean queries...). Rather than patch each
 * one, this wraps res.json: any object in the payload that is a paid track has
 * its audioURL replaced by the public preview endpoint and its audio variants
 * removed. The track's owner and admins (when the route identified them via
 * `protect`) still get the real URLs. Buyers use GET /api/tracks/:id/full-audio.
 *
 * A track object is treated as paid when it says so (paymentType: 'paid'), OR
 * when its id or audio URL belongs to a paid track. The second check uses a list
 * of paid tracks refreshed every PAID_CACHE_MS, so a query that selects
 * `audioURL` but forgets `paymentType` still cannot leak a full track.
 */
const { PREVIEW_SECONDS, isOwnerOrAdmin, toFetchableUrl } = require('../utils/trackPreview');
const { isPrivateStorageUrl } = require('../utils/paidAudioStorage');

const MAX_DEPTH = 15;
const PAID_CACHE_MS = 30 * 1000;

// ---- Paid track list (id -> creatorId, plus every full-audio URL) ----
let paidById = new Map();
let paidUrls = new Set();
let loadedAt = 0;
let loading = null;

const refreshPaidTracks = () => {
  if (loading) return loading;
  // Required lazily so this middleware can be loaded before the database models
  const Track = require('../models/Track');
  loading = Track.find({ paymentType: 'paid' })
    .select('_id creatorId audioURL audioVariants')
    .lean()
    .then((tracks) => {
      const byId = new Map();
      const urls = new Set();
      for (const t of tracks) {
        byId.set(String(t._id), t.creatorId);
        if (t.audioURL) urls.add(t.audioURL);
        for (const v of Object.values(t.audioVariants || {})) if (typeof v === 'string' && v) urls.add(v);
      }
      paidById = byId;
      paidUrls = urls;
      loadedAt = Date.now();
    })
    .catch((err) => console.warn('paidAudioGuard: could not load paid tracks:', err.message))
    .finally(() => { loading = null; });
  return loading;
};

const ensurePaidTracks = async () => {
  if (Date.now() - loadedAt < PAID_CACHE_MS) return;
  // First load: wait for it. Later refreshes: wait too (it is one small indexed query
  // every 30 s), so a track made paid a moment ago is not served in full.
  await refreshPaidTracks();
};

/** Forget the cached list (call after a track's price or audio changes) */
const invalidatePaidTracks = () => { loadedAt = 0; };

// ---- Redaction ----
const apiBase = (req) =>
  (process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

const hasAudio = (node) => 'audioURL' in node || 'audioUrl' in node || 'audioVariants' in node;

const idOfNode = (node) => {
  const id = node._id || node.id;
  return id ? String(id) : null;
};

const isPaidTrack = (node) => {
  if (!hasAudio(node)) return false;
  if (node.paymentType === 'paid') return true;
  if (node.paymentType === 'free') return false;
  const id = idOfNode(node);
  if (id && paidById.has(id)) return true;
  return paidUrls.has(node.audioURL) || paidUrls.has(node.audioUrl);
};

const redactTrack = (track, ctx) => {
  const id = idOfNode(track);
  const creatorId = track.creatorId || (id ? paidById.get(id) : undefined);
  if (isOwnerOrAdmin(ctx.user, { creatorId })) {
    // Owner/admin keep the full audio. In private storage it needs a signed URL to play.
    for (const field of ['audioURL', 'audioUrl']) {
      if (typeof track[field] === 'string' && isPrivateStorageUrl(track[field])) ctx.toSign.push({ obj: track, field });
    }
    for (const [key, value] of Object.entries(track.audioVariants || {})) {
      if (typeof value === 'string' && isPrivateStorageUrl(value)) ctx.toSign.push({ obj: track.audioVariants, field: key });
    }
    return;
  }
  const preview = id ? `${ctx.base}/api/tracks/${id}/preview` : '';
  if ('audioURL' in track) track.audioURL = preview;
  if ('audioUrl' in track) track.audioUrl = preview;
  if ('audioVariants' in track) track.audioVariants = {};
  delete track.previewURL;
  track.isPreview = true;
  track.previewSeconds = PREVIEW_SECONDS;
};

const walk = (node, ctx, depth) => {
  if (!ctx.toSign) ctx.toSign = [];
  if (!node || typeof node !== 'object' || depth > MAX_DEPTH) return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, ctx, depth + 1);
    return;
  }
  if (isPaidTrack(node)) redactTrack(node, ctx);
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (value && typeof value === 'object') walk(value, ctx, depth + 1);
  }
};

const paidAudioGuard = (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (!body || typeof body !== 'object') return originalJson(body);

    const text = JSON.stringify(body);
    // Fast path: no audio in this response
    if (text === undefined || !/"audio(URL|Url|Variants)"/.test(text)) return originalJson(body);

    const plain = JSON.parse(text);
    ensurePaidTracks()
      .catch(() => {})
      .then(() => {
        const ctx = { user: req.user, base: apiBase(req), toSign: [] };
        walk(plain, ctx, 0);
        return Promise.all(ctx.toSign.map(async ({ obj, field }) => {
          obj[field] = await toFetchableUrl(obj[field]);
        })).catch(() => {}).then(() => originalJson(plain));
      });
    return res;
  };
  next();
};

module.exports = paidAudioGuard;
module.exports.invalidatePaidTracks = invalidatePaidTracks;
// Exposed for tests
module.exports._internal = {
  walk,
  isPaidTrack,
  setPaidTracks: (byId, urls) => { paidById = byId; paidUrls = urls; loadedAt = Date.now(); }
};
