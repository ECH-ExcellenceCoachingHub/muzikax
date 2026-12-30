const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.S3_BUCKET_NAME = process.env.S3_BUCKET_NAME || 'muzikax';
const BUCKET = process.env.S3_BUCKET_NAME.toLowerCase();
const { isPrivateStorageUrl, publicAudioOf } = require('../src/utils/paidAudioStorage');
const { _internal } = require('../src/middleware/paidAudioGuard');

const PRIVATE = `https://${BUCKET}.s3.us-east-1.amazonaws.com/paid-audio/t1/full-1.mp3`;

test('only direct S3 links into our bucket count as private', () => {
  assert.equal(isPrivateStorageUrl(PRIVATE), true);
  assert.equal(isPrivateStorageUrl(`https://s3.us-east-1.amazonaws.com/${BUCKET}/paid-audio/a.mp3`), true);
  // CloudFront serves the bucket publicly
  assert.equal(isPrivateStorageUrl('https://d3351zjfgw127l.cloudfront.net/paid-audio/a.mp3'), false);
  assert.equal(isPrivateStorageUrl('https://abc.ucarecd.net/uuid/'), false);
  assert.equal(isPrivateStorageUrl(`https://other-bucket.s3.us-east-1.amazonaws.com/a.mp3`), false);
  assert.equal(isPrivateStorageUrl('not a url'), false);
});

test('publicAudioOf lists every public file of a track', () => {
  const pending = publicAudioOf({
    audioURL: 'https://abc.ucarecd.net/uuid/',
    audioVariants: { low: PRIVATE, high: 'https://d3351zjfgw127l.cloudfront.net/h.ogg', m4a: '' }
  });
  assert.deepEqual(pending.map((p) => p.field), ['audioURL', 'audioVariants.high']);
  assert.deepEqual(publicAudioOf({ audioURL: PRIVATE, audioVariants: {} }), []);
});

test('the owner of a paid track gets private links queued for signing', () => {
  const OWNER = '64b0000000000000000000aa';
  _internal.setPaidTracks(new Map([['64b000000000000000000009', OWNER]]), new Set());
  const ctx = { user: { _id: OWNER, role: 'creator' }, base: 'https://api.test', toSign: [] };
  const body = { _id: '64b000000000000000000009', paymentType: 'paid', creatorId: OWNER, audioURL: PRIVATE, audioVariants: { high: PRIVATE } };
  _internal.walk(body, ctx, 0);
  assert.deepEqual(ctx.toSign.map((s) => s.field).sort(), ['audioURL', 'high']);

  // Anyone else gets the preview and nothing to sign
  const other = { user: { _id: 'x', role: 'fan' }, base: 'https://api.test', toSign: [] };
  const body2 = { _id: '64b000000000000000000009', paymentType: 'paid', creatorId: OWNER, audioURL: PRIVATE };
  _internal.walk(body2, other, 0);
  assert.equal(other.toSign.length, 0);
  assert.match(body2.audioURL, /\/preview$/);
});
