const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { refreshCookie, readRefreshCookie, clearRefreshCookie, COOKIE_NAME } = require('../src/middleware/refreshCookie');

const fakeRes = () => {
  const res = {
    headersSent: false,
    cookies: [],
    cleared: [],
    sent: null,
    cookie(name, value, options) { this.cookies.push({ name, value, options }); },
    clearCookie(name, options) { this.cleared.push({ name, options }); },
    json(body) { this.sent = body; return this; }
  };
  return res;
};

test('a response carrying a refresh token also sets the httpOnly cookie', () => {
  const token = jwt.sign({ id: 'u1' }, 'test-secret', { expiresIn: '7d' });
  const res = fakeRes();
  refreshCookie({}, res, () => {});
  res.json({ accessToken: 'a', refreshToken: token });

  assert.equal(res.cookies.length, 1);
  const { name, value, options } = res.cookies[0];
  assert.equal(name, COOKIE_NAME);
  assert.equal(value, token);
  assert.equal(options.httpOnly, true);
  assert.equal(options.path, '/api/auth');
  // Expires with the token itself
  assert.equal(options.expires.getTime(), jwt.decode(token).exp * 1000);
  // The body is passed through unchanged
  assert.equal(res.sent.refreshToken, token);
});

test('responses without a refresh token set no cookie', () => {
  const res = fakeRes();
  refreshCookie({}, res, () => {});
  res.json({ message: 'ok' });
  assert.equal(res.cookies.length, 0);
});

test('cross-site cookie settings in production', () => {
  const saved = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const res = fakeRes();
    refreshCookie({}, res, () => {});
    res.json({ refreshToken: jwt.sign({ id: 'u1' }, 's') });
    const { options } = res.cookies[0];
    assert.equal(options.sameSite, 'none');
    assert.equal(options.secure, true);
    assert.equal(options.partitioned, true);
  } finally {
    process.env.NODE_ENV = saved;
  }
});

test('readRefreshCookie finds our cookie among others', () => {
  assert.equal(readRefreshCookie({ headers: { cookie: `a=1; ${COOKIE_NAME}=abc.def.ghi; b=2` } }), 'abc.def.ghi');
  assert.equal(readRefreshCookie({ headers: { cookie: 'a=1' } }), null);
  assert.equal(readRefreshCookie({ headers: {} }), null);
});

test('clearRefreshCookie uses the same path', () => {
  const res = fakeRes();
  clearRefreshCookie(res);
  assert.equal(res.cleared[0].name, COOKIE_NAME);
  assert.equal(res.cleared[0].options.path, '/api/auth');
});
