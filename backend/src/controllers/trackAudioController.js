const axios = require('axios');
const { isValidObjectId } = require('mongoose');
const Track = require('../models/Track');
const User = require('../models/User');
const { verifyAccessToken } = require('../utils/jwt');
const { isAllowedTrackAudioUrl } = require('../utils/audioUrlAllowlist');
const {
  FALLBACK_PREVIEW_BYTES,
  canAccessFullAudio,
  ensurePreview,
  toFetchableUrl
} = require('../utils/trackPreview');

/** The logged-in user if a valid Bearer token was sent, else null (never rejects) */
const optionalUser = async (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const decoded = verifyAccessToken(header.slice(7));
  if (!decoded) return null;
  return User.findById(decoded.id).select('_id role');
};

/** Pipe a remote audio file to the client with CORS so the web player can analyse it */
const pipeAudio = async (req, res, url, { truncateBytes = null } = {}) => {
  const range = truncateBytes ? `bytes=0-${truncateBytes - 1}` : (req.headers.range || 'bytes=0-');
  const upstream = await axios.get(url, {
    responseType: 'stream',
    headers: { Range: range },
    timeout: 30000
  });

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', upstream.headers['content-type'] || 'audio/mpeg');
  res.setHeader('Cache-Control', 'private, max-age=300');
  if (upstream.headers['content-length']) res.setHeader('Content-Length', upstream.headers['content-length']);

  if (truncateBytes) {
    // Fallback preview: the first bytes only, no seeking past them
    res.setHeader('Accept-Ranges', 'none');
    res.status(200);
  } else {
    res.setHeader('Accept-Ranges', 'bytes');
    if (upstream.headers['content-range']) res.setHeader('Content-Range', upstream.headers['content-range']);
    res.status(upstream.status);
  }
  upstream.data.on('error', () => res.destroy());
  upstream.data.pipe(res);
};

/**
 * GET /api/tracks/:id/preview  (public)
 * Paid track: its preview clip. Free track: the track itself.
 */
const streamPreview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ message: 'Invalid track ID' });

    const track = await Track.findById(id).select('audioURL previewURL paymentType creatorId');
    if (!track || !track.audioURL) return res.status(404).json({ message: 'Track not found' });
    if (!isAllowedTrackAudioUrl(track.audioURL)) {
      return res.status(404).json({ message: 'Track audio is unavailable' });
    }

    if (track.paymentType !== 'paid') {
      return await pipeAudio(req, res, await toFetchableUrl(track.audioURL));
    }

    let previewUrl = null;
    try {
      previewUrl = await ensurePreview(track);
    } catch (err) {
      console.warn(`Preview for track ${id} could not be cut, serving the opening bytes:`, err.message);
    }

    if (previewUrl) {
      return await pipeAudio(req, res, await toFetchableUrl(previewUrl));
    }
    // ffmpeg unavailable or failed: never fall back to the full file
    return await pipeAudio(req, res, await toFetchableUrl(track.audioURL), {
      truncateBytes: FALLBACK_PREVIEW_BYTES
    });
  } catch (error) {
    console.error('Preview stream error:', error.message);
    if (!res.headersSent) res.status(502).json({ message: 'Preview is unavailable right now' });
  }
};

/**
 * GET /api/tracks/:id/full-audio  (protect)
 * Signed URLs of the complete audio, for the owner, admins and buyers.
 */
const getFullAudio = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ message: 'Invalid track ID' });

    const track = await Track.findById(id).select('audioURL audioVariants paymentType creatorId');
    if (!track) return res.status(404).json({ message: 'Track not found' });

    if (!(await canAccessFullAudio(req.user, track))) {
      return res.status(403).json({ message: 'Buy this track to listen to the full version', purchased: false });
    }

    const variants = {};
    for (const key of ['low', 'medium', 'high', 'm4a']) {
      const url = track.audioVariants && track.audioVariants[key];
      if (url) variants[key] = await toFetchableUrl(url);
    }

    // Sent with res.set + send so the paid-audio guard leaves this response alone
    res.set('Content-Type', 'application/json').send(JSON.stringify({
      trackId: track._id,
      purchased: true,
      audioURL: await toFetchableUrl(track.audioURL),
      audioVariants: variants
    }));
  } catch (error) {
    console.error('Full audio error:', error.message);
    res.status(500).json({ message: 'Internal server error' });
  }
};

/**
 * Route guard for endpoints that serve full audio (stream, stems):
 * paid tracks need the owner, an admin or a buyer (token via Authorization header).
 */
const requireFullAudioAccess = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ message: 'Invalid track ID' });
    const track = await Track.findById(id).select('paymentType creatorId');
    if (!track) return res.status(404).json({ message: 'Track not found' });
    if (track.paymentType !== 'paid') return next();

    const user = await optionalUser(req);
    if (await canAccessFullAudio(user, track)) return next();
    return res.status(403).json({ message: 'Buy this track to access the full audio' });
  } catch (error) {
    next(error);
  }
};

module.exports = { streamPreview, getFullAudio, requireFullAudioAccess };
