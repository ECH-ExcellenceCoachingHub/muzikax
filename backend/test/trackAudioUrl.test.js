const { test } = require('node:test');
const assert = require('node:assert/strict');
const Track = require('../src/models/Track');
const { assertAudioUpdateAllowed } = require('../src/utils/audioUrlAllowlist');

const base = () => ({
  title: 'Song',
  creatorId: '64b0000000000000000000aa',
  type: 'song'
});

const firstError = (doc) => {
  const err = doc.validateSync();
  return err && (err.errors.audioURL || Object.values(err.errors).find((e) => /audioVariants/.test(e.path)));
};

test('a server file path is rejected as audioURL', () => {
  for (const bad of ['../.env', '/etc/passwd', 'C:\\Windows\\win.ini', 'file:///etc/passwd']) {
    const doc = new Track({ ...base(), audioURL: bad });
    assert.ok(firstError(doc), bad);
  }
});

test('internal or foreign hosts are rejected', () => {
  for (const bad of ['http://169.254.169.254/latest/meta-data/', 'https://evil.example.com/a.mp3', 'http://ucarecdn.com/x']) {
    assert.ok(firstError(new Track({ ...base(), audioURL: bad })), bad);
  }
});

test('trusted storage is accepted', () => {
  for (const good of [
    'https://30w05s3e4v.ucarecd.net/8d701628-6a8e-4c8c-b9c5-f313fa20396a/',
    'https://d3351zjfgw127l.cloudfront.net/tracks/a.mp3',
    'https://drive.google.com/uc?id=abc'
  ]) {
    assert.equal(firstError(new Track({ ...base(), audioURL: good })), undefined, good);
  }
});

test('audio variants are checked too', () => {
  const doc = new Track({ ...base(), audioURL: 'https://d3351zjfgw127l.cloudfront.net/a.mp3', audioVariants: { high: '../../.env' } });
  assert.ok(firstError(doc));
});

test('updates are checked even without runValidators', () => {
  for (const bad of [{ $set: { audioURL: '/etc/passwd' } }, { audioURL: '../.env' },
    { $set: { 'audioVariants.high': 'http://169.254.169.254/' } }, { audioVariants: { low: 'x.mp3' } }]) {
    assert.throws(() => assertAudioUpdateAllowed(bad), /Audio must be an https link/, JSON.stringify(bad));
  }
});

test('updates that do not touch audio, or use trusted storage, pass', () => {
  assert.doesNotThrow(() => assertAudioUpdateAllowed({ $inc: { plays: 1 } }));
  assert.doesNotThrow(() => assertAudioUpdateAllowed({ $set: { audioURL: 'https://d3351zjfgw127l.cloudfront.net/a.mp3', title: 'x' } }));
  assert.doesNotThrow(() => assertAudioUpdateAllowed({ $set: { 'audioVariants.high': '' } }));
});
