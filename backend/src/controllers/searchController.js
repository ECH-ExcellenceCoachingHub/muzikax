const Track = require('../models/Track');
const User = require('../models/User');
const Album = require('../models/Album');
const Playlist = require('../models/Playlist');
const { cleanSearchText, containsRegex, wordPrefixRegex } = require('../utils/searchText');

const TYPES = ['all', 'tracks', 'mixes', 'artists', 'albums', 'playlists'];
// Results per section: one type on its own gets a longer list than the "all" overview
const LIMIT_ALL = 20;
const LIMIT_SINGLE = 60;
const SUGGEST_LIMIT = 8;

// Tracks hidden by their creator (or still processing) never appear in search
const PUBLIC_TRACK = { isPublic: { $ne: false } };

const artistName = (creator) => (creator && creator.name) || 'Unknown Artist';

/**
 * Matches by relevance: title starting with the text first, then a word in the
 * title starting with it, then anything else (description, bio...). Within a
 * group the original order (popularity) is kept.
 */
const rankByName = (items, text, nameOf) => {
  if (!text) return items;
  const lower = text.toLowerCase();
  const startsWord = wordPrefixRegex(text);
  const score = (item) => {
    const name = String(nameOf(item) || '').toLowerCase();
    if (name.startsWith(lower)) return 0;
    if (startsWord.test(name)) return 1;
    if (name.includes(lower)) return 2;
    return 3;
  };
  return items
    .map((item, index) => ({ item, index, rank: score(item) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
};

// GET /api/search?q=&type=&genre=  - search tracks, mixes, artists, albums and playlists
const searchAll = async (req, res) => {
  try {
    const query = cleanSearchText(req.query.q);
    const type = TYPES.includes(req.query.type) ? req.query.type : 'all';
    const genre = cleanSearchText(req.query.genre);

    if (!query && !genre) {
      return res.status(400).json({ message: 'Search query or genre filter is required' });
    }

    const searchRegex = query ? containsRegex(query) : null;
    const limit = type === 'all' ? LIMIT_ALL : LIMIT_SINGLE;
    const wants = (t) => type === 'all' || type === t;

    const trackSearch = (extra) => {
      const q = { ...PUBLIC_TRACK, ...extra };
      if (searchRegex) q.$or = [{ title: searchRegex }, { description: searchRegex }];
      if (genre) q.genre = genre;
      return Track.find(q)
        .populate('creatorId', 'name avatar whatsappContact')
        .sort({ plays: -1, createdAt: -1 })
        .limit(limit)
        .lean();
    };

    const [tracks, mixes, artists, albums, playlists] = await Promise.all([
      wants('tracks') ? trackSearch({ type: { $ne: 'mix' } }) : null,
      wants('mixes') ? trackSearch({ type: 'mix' }) : null,
      // Artists have no genre, so a genre-only search skips them
      wants('artists') && searchRegex
        ? User.find({ role: 'creator', $or: [{ name: searchRegex }, { bio: searchRegex }] })
            .select('name avatar creatorType followersCount')
            .sort({ followersCount: -1, createdAt: -1 })
            .limit(limit)
            .lean()
        : null,
      wants('albums')
        ? Album.find({
            ...(searchRegex ? { $or: [{ title: searchRegex }, { description: searchRegex }] } : {}),
            ...(genre ? { genre } : {})
          })
            .populate('creatorId', 'name')
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean()
        : null,
      wants('playlists')
        ? Playlist.find({
            isPublic: true,
            ...(searchRegex ? { $or: [{ name: searchRegex }, { description: searchRegex }] } : {})
          })
            .populate('userId', 'name role')
            .populate({
              path: 'tracks',
              select: 'title genre creatorId coverURL audioURL paymentType',
              populate: { path: 'creatorId', select: 'name' }
            })
            .sort({ createdAt: -1 })
            .limit(genre ? limit * 3 : limit) // genre is filtered below, so fetch a few more
            .lean()
        : null
    ]);

    const results = {};

    if (tracks) {
      results.tracks = rankByName(tracks, query, (t) => t.title).map((track) => ({
        id: track._id,
        title: track.title,
        artist: artistName(track.creatorId),
        album: '',
        plays: track.plays,
        likes: track.likes,
        coverImage: track.coverURL || '',
        duration: '',
        audioURL: track.audioURL,
        type: track.type || 'song',
        genre: track.genre,
        paymentType: track.paymentType || 'free',
        price: track.price || 0,
        creatorId: track.creatorId ? track.creatorId._id : null,
        creatorWhatsapp: track.creatorId ? track.creatorId.whatsappContact : null
      }));
    }

    if (mixes) {
      results.mixes = rankByName(mixes, query, (t) => t.title).map((track) => ({
        id: track._id,
        title: track.title,
        artist: artistName(track.creatorId),
        plays: track.plays,
        likes: track.likes,
        coverImage: track.coverURL || '',
        audioURL: track.audioURL,
        type: track.type,
        genre: track.genre,
        paymentType: track.paymentType || 'free',
        price: track.price || 0,
        creatorId: track.creatorId ? track.creatorId._id : null
      }));
    }

    if (wants('artists')) {
      results.artists = rankByName(artists || [], query, (a) => a.name).map((artist) => ({
        id: artist._id,
        name: artist.name,
        type: artist.creatorType || 'artist',
        followers: artist.followersCount || 0,
        avatar: artist.avatar || '',
        verified: false
      }));
    }

    if (albums) {
      results.albums = rankByName(albums, query, (a) => a.title).map((album) => ({
        id: album._id,
        title: album.title,
        artist: artistName(album.creatorId),
        coverImage: album.coverURL || '',
        year: album.releaseDate ? new Date(album.releaseDate).getFullYear() : new Date().getFullYear(),
        tracks: album.tracks ? album.tracks.length : 0
      }));
    }

    if (playlists) {
      let list = playlists.filter((p) => p.userId);
      if (genre) list = list.filter((p) => (p.tracks || []).some((t) => t && t.genre === genre));
      list = rankByName(list, query, (p) => p.name);
      // MuzikaX (admin) playlists first; the sort is stable, so relevance is kept within each group
      list.sort((a, b) => (b.userId.role === 'admin') - (a.userId.role === 'admin'));

      results.playlists = list.slice(0, limit).map((playlist) => ({
        id: playlist._id,
        name: playlist.name,
        description: playlist.description || '',
        creator: playlist.userId.role === 'admin' ? 'MuzikaX' : playlist.userId.name,
        coverImage: (playlist.tracks && playlist.tracks[0] && playlist.tracks[0].coverURL) || '',
        tracks: (playlist.tracks || []).filter(Boolean),
        isPublic: playlist.isPublic
      }));
    }

    res.json(results);
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ message: 'Search failed. Please try again.' });
  }
};

/**
 * GET /api/search/suggest?q=  - quick suggestions while the user types.
 *
 * Small and fast: names only (no audio, no descriptions), a few per kind, and
 * matches on the start of a word ("lo" finds "Love Story" and "My Lover") so
 * the list stays relevant from the first letter.
 */
const suggest = async (req, res) => {
  try {
    const query = cleanSearchText(req.query.q);
    if (!query) return res.json({ query: '', suggestions: [] });

    const regex = wordPrefixRegex(query);
    const [tracks, artists, albums, playlists] = await Promise.all([
      Track.find({ ...PUBLIC_TRACK, title: regex })
        .select('title coverURL type creatorId')
        .populate('creatorId', 'name')
        .sort({ plays: -1 })
        .limit(SUGGEST_LIMIT)
        .lean(),
      User.find({ role: 'creator', name: regex })
        .select('name avatar creatorType followersCount')
        .sort({ followersCount: -1 })
        .limit(SUGGEST_LIMIT)
        .lean(),
      Album.find({ title: regex })
        .select('title coverURL creatorId')
        .populate('creatorId', 'name')
        .limit(4)
        .lean(),
      Playlist.find({ isPublic: true, name: regex })
        .select('name')
        .limit(4)
        .lean()
    ]);

    const suggestions = [
      ...rankByName(artists, query, (a) => a.name).map((a) => ({
        kind: 'artist',
        id: a._id,
        text: a.name,
        subtitle: a.creatorType ? a.creatorType[0].toUpperCase() + a.creatorType.slice(1) : 'Artist',
        image: a.avatar || ''
      })),
      ...rankByName(tracks, query, (t) => t.title).map((t) => ({
        kind: t.type === 'mix' ? 'mix' : 'track',
        id: t._id,
        text: t.title,
        subtitle: `${t.type === 'mix' ? 'Mix' : 'Song'} · ${artistName(t.creatorId)}`,
        image: t.coverURL || ''
      })),
      ...rankByName(albums, query, (a) => a.title).map((a) => ({
        kind: 'album',
        id: a._id,
        text: a.title,
        subtitle: `Album · ${artistName(a.creatorId)}`,
        image: a.coverURL || ''
      })),
      ...rankByName(playlists, query, (p) => p.name).map((p) => ({
        kind: 'playlist',
        id: p._id,
        text: p.name,
        subtitle: 'Playlist',
        image: ''
      }))
    ];

    // Best matches first across kinds: names that start with the text lead
    const ranked = rankByName(suggestions, query, (s) => s.text).slice(0, SUGGEST_LIMIT);

    res.set('Cache-Control', 'public, max-age=30');
    res.json({ query, suggestions: ranked });
  } catch (error) {
    console.error('Search suggest error:', error);
    res.status(500).json({ message: 'Could not load suggestions' });
  }
};

module.exports = { searchAll, suggest };
