const { test } = require('node:test');
const assert = require('node:assert/strict');
const { uploadWithStemSeparation } = require('../src/controllers/stemController');

// The URL check runs before anything touches the database or spawns a process
const call = async (body) => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; }
  };
  await uploadWithStemSeparation({ body, user: { _id: 'u1', creatorType: 'artist' } }, res);
  return res;
};

test('stem upload rejects server paths and internal or foreign URLs', async () => {
  for (const audioURL of [
    '/etc/passwd',
    '../.env',
    'C:\\Windows\\win.ini',
    'file:///etc/passwd',
    'http://169.254.169.254/latest/meta-data/',
    'https://localhost/admin',
    'https://evil.example.com/song.mp3',
    'http://d3351zjfgw127l.cloudfront.net/a.mp3' // plain http
  ]) {
    const res = await call({ title: 'Song', audioURL, copyrightAccepted: true });
    assert.equal(res.statusCode, 400, audioURL);
    assert.match(res.body.error, /https link/i, audioURL);
  }
});

test('stem upload requires a string title and URL', async () => {
  assert.equal((await call({ title: { $ne: '' }, audioURL: 'https://x', copyrightAccepted: true })).statusCode, 400);
  assert.equal((await call({ title: 'Song', audioURL: ['a'], copyrightAccepted: true })).statusCode, 400);
});
