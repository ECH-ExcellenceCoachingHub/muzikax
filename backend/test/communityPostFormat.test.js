const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-long-enough-for-tests-1234';
const jwt = require('jsonwebtoken');
const { trackSummary, viewerIdFromRequest, formatPost } = require('../src/utils/communityPostFormat');

const track = {
  _id: 't1',
  title: 'Pom pom',
  coverURL: 'https://cdn/cover.jpg',
  type: 'song',
  genre: 'afrobeat',
  paymentType: 'paid',
  isPublic: true,
  creatorId: { _id: 'u9', name: 'Bruce Melody' },
  audioURL: 'https://private/full.mp3',
  previewURL: 'https://cdn/preview.mp3'
};

test('an attached track is summarised without any audio URL', () => {
  const summary = trackSummary(track);
  assert.deepEqual(summary, {
    id: 't1', title: 'Pom pom', coverURL: 'https://cdn/cover.jpg', type: 'song',
    genre: 'afrobeat', paymentType: 'paid', artist: 'Bruce Melody', artistId: 'u9'
  });
  assert.ok(!JSON.stringify(summary).includes('mp3'));
});

test('a missing, unpopulated or private track is not shown', () => {
  assert.equal(trackSummary(null), null);
  assert.equal(trackSummary('64b000000000000000000001'), null);
  assert.equal(trackSummary({ ...track, isPublic: false }), null);
});

test('the viewer comes from a valid bearer token only', () => {
  const token = jwt.sign({ id: 'viewer1' }, process.env.JWT_ACCESS_SECRET);
  assert.equal(viewerIdFromRequest({ headers: { authorization: `Bearer ${token}` } }), 'viewer1');
  assert.equal(viewerIdFromRequest({ headers: { authorization: 'Bearer forged.token.here' } }), null);
  assert.equal(viewerIdFromRequest({ headers: {} }), null);
  assert.equal(viewerIdFromRequest({ user: { _id: 'fromProtect' }, headers: {} }), 'fromProtect');
});

test('liked reflects the viewer, and the track id stays a plain id', () => {
  const post = { _id: 'p1', content: 'hi', likedBy: ['a', 'viewer1'], relatedTrackId: track };
  assert.equal(formatPost(post, 'viewer1').liked, true);
  assert.equal(formatPost(post, 'someoneElse').liked, false);
  assert.equal(formatPost(post, null).liked, false);
  assert.equal(formatPost(post).relatedTrackId, 't1');
  assert.equal(formatPost(post).relatedTrack.title, 'Pom pom');
  assert.equal(formatPost({ _id: 'p2', content: 'x' }).relatedTrack, null);
});
