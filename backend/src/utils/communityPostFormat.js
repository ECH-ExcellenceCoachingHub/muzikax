// How community posts are sent to clients. One shape for the feed, trending
// and single-post endpoints, so the app never has to guess which fields exist.

const { verifyAccessToken } = require('./jwt');

/**
 * Populate option for a post's attached track: only what a post card shows.
 * No audio URLs: the app loads the track through /api/tracks/:id when the
 * listener presses play, which applies the usual paid-audio rules.
 */
const RELATED_TRACK_POPULATE = {
  path: 'relatedTrackId',
  select: 'title coverURL type genre paymentType isPublic creatorId',
  populate: { path: 'creatorId', select: 'name' }
};

const idOf = (value) => {
  if (!value) return null;
  if (typeof value === 'object' && value._id) return String(value._id);
  return String(value);
};

/** The attached track as a post card shows it, or null (none, deleted or private). */
const trackSummary = (track) => {
  if (!track || typeof track !== 'object' || !track.title) return null;
  if (track.isPublic === false) return null;
  const creator = track.creatorId && typeof track.creatorId === 'object' ? track.creatorId : null;
  return {
    id: String(track._id),
    title: track.title,
    coverURL: track.coverURL || '',
    type: track.type || 'song',
    genre: track.genre || '',
    paymentType: track.paymentType || 'free',
    artist: (creator && creator.name) || 'Unknown Artist',
    artistId: creator ? String(creator._id) : idOf(track.creatorId)
  };
};

/**
 * The signed-in viewer's id, if the request carries a valid access token.
 * The feed is public, so a missing or bad token just means "anonymous".
 */
const viewerIdFromRequest = (req) => {
  if (req.user && req.user._id) return String(req.user._id);
  const header = (req.headers && req.headers.authorization) || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const decoded = verifyAccessToken(token);
  return decoded && decoded.id ? String(decoded.id) : null;
};

const formatPost = (post, viewerId = null) => ({
  id: post._id,
  userId: post.userId,
  userName: post.userName,
  userAvatar: post.userAvatar,
  userRole: post.userRole,
  circleId: post.circleId,
  circleName: post.circleName,
  postType: post.postType,
  content: post.content,
  mediaUrl: post.mediaUrl,
  mediaThumbnail: post.mediaThumbnail,
  likes: post.likes,
  comments: post.comments,
  shares: post.shares,
  views: post.views,
  isPinned: post.isPinned,
  isVerified: post.isVerified,
  language: post.language,
  location: post.location,
  genre: post.genre,
  tags: post.tags,
  relatedTrackId: idOf(post.relatedTrackId),
  relatedTrack: trackSummary(post.relatedTrackId),
  relatedArtistId: post.relatedArtistId,
  challengeId: post.challengeId,
  pollOptions: post.pollOptions,
  pollEndsAt: post.pollEndsAt,
  liked: viewerId
    ? (post.likedBy || []).some((id) => String(id) === viewerId)
    : false,
  createdAt: post.createdAt
});

module.exports = { RELATED_TRACK_POPULATE, trackSummary, viewerIdFromRequest, formatPost };
