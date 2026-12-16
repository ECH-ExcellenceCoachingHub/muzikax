/**
 * Keeps the full audio of paid tracks out of API responses.
 *
 * Tracks reach the client through many controllers (lists, charts, search,
 * playlists, albums, populated fields, lean queries...). Rather than patch each
 * one, this wraps res.json: any object in the payload that is a paid track has
 * its audioURL replaced by the public preview endpoint and its audio variants
 * removed. The track's owner and admins (when the route identified them via
 * `protect`) still get the real URLs. Buyers use GET /api/tracks/:id/full-audio.
 */
const { PREVIEW_SECONDS, isOwnerOrAdmin } = require('../utils/trackPreview');

const MAX_DEPTH = 15;

const apiBase = (req) =>
  (process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

const isPaidTrack = (node) =>
  node.paymentType === 'paid' &&
  ('audioURL' in node || 'audioUrl' in node || 'audioVariants' in node);

const redactTrack = (track, ctx) => {
  if (isOwnerOrAdmin(ctx.user, track)) return;
  const id = track._id || track.id;
  const preview = id ? `${ctx.base}/api/tracks/${id}/preview` : '';
  if ('audioURL' in track) track.audioURL = preview;
  if ('audioUrl' in track) track.audioUrl = preview;
  if ('audioVariants' in track) track.audioVariants = {};
  delete track.previewURL;
  track.isPreview = true;
  track.previewSeconds = PREVIEW_SECONDS;
};

const walk = (node, ctx, depth) => {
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
    // Fast path: nothing paid in this response
    if (text === undefined || !text.includes('"paid"')) return originalJson(body);

    const plain = JSON.parse(text);
    walk(plain, { user: req.user, base: apiBase(req) }, 0);
    return originalJson(plain);
  };
  next();
};

module.exports = paidAudioGuard;
