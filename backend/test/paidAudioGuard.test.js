const { test } = require('node:test');
const assert = require('node:assert/strict');
const { _internal } = require('../src/middleware/paidAudioGuard');

const PAID_ID = '64b000000000000000000001';
const OTHER_PAID_ID = '64b000000000000000000002';
const FREE_ID = '64b000000000000000000003';
const OWNER = '64b0000000000000000000aa';
const FULL_URL = 'https://bucket.example.com/full-track.mp3';

const ctx = (user = null) => ({ user, base: 'https://api.test' });

const setup = () => _internal.setPaidTracks(
  new Map([[PAID_ID, OWNER], [OTHER_PAID_ID, OWNER]]),
  new Set([FULL_URL])
);

test('redacts a track marked paid', () => {
  setup();
  const body = { track: { _id: PAID_ID, paymentType: 'paid', audioURL: FULL_URL, audioVariants: { high: 'x' } } };
  _internal.walk(body, ctx(), 0);
  assert.equal(body.track.audioURL, `https://api.test/api/tracks/${PAID_ID}/preview`);
  assert.deepEqual(body.track.audioVariants, {});
  assert.equal(body.track.isPreview, true);
});

test('redacts a paid track even when the query left out paymentType', () => {
  setup();
  const body = { playlist: { tracks: [{ _id: OTHER_PAID_ID, title: 'Song', audioURL: 'https://cdn/other.mp3' }] } };
  _internal.walk(body, ctx(), 0);
  assert.equal(body.playlist.tracks[0].audioURL, `https://api.test/api/tracks/${OTHER_PAID_ID}/preview`);
});

test('redacts by URL when neither paymentType nor a known id is present', () => {
  setup();
  const body = [{ audioURL: FULL_URL }];
  _internal.walk(body, ctx(), 0);
  assert.notEqual(body[0].audioURL, FULL_URL);
});

test('leaves free tracks alone', () => {
  setup();
  const body = { _id: FREE_ID, paymentType: 'free', audioURL: 'https://cdn/free.mp3' };
  _internal.walk(body, ctx(), 0);
  assert.equal(body.audioURL, 'https://cdn/free.mp3');
});

test('the owner and admins keep the full URL', () => {
  setup();
  const owned = { _id: OTHER_PAID_ID, audioURL: 'https://cdn/other.mp3' };
  _internal.walk(owned, ctx({ _id: OWNER, role: 'creator' }), 0);
  assert.equal(owned.audioURL, 'https://cdn/other.mp3');

  const forAdmin = { _id: PAID_ID, paymentType: 'paid', audioURL: FULL_URL };
  _internal.walk(forAdmin, ctx({ _id: 'someone', role: 'admin' }), 0);
  assert.equal(forAdmin.audioURL, FULL_URL);
});

test('another logged-in user does not get the full URL', () => {
  setup();
  const body = { _id: PAID_ID, paymentType: 'paid', audioURL: FULL_URL };
  _internal.walk(body, ctx({ _id: 'stranger', role: 'fan' }), 0);
  assert.notEqual(body.audioURL, FULL_URL);
});
