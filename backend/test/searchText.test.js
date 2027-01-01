const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  escapeRegex, cleanSearchText, literalPattern, containsRegex, wordPrefixRegex, MAX_SEARCH_CHARS
} = require('../src/utils/searchText');
const { PUBLIC_CREATOR_FIELDS, PUBLIC_USER_FIELDS } = require('../src/utils/publicUserFields');

test('regex syntax in search text is matched literally', () => {
  assert.ok(containsRegex('a+b').test('song a+b remix'));
  assert.ok(!containsRegex('a+b').test('aaab'));
  assert.ok(containsRegex('(feat.)').test('Song (feat.) X'));
  assert.ok(!containsRegex('.*').test('anything at all'));
  assert.ok(containsRegex('$100').test('Make $100'));
});

test('a catastrophic-backtracking pattern is harmless once escaped', () => {
  const evil = '(a+)+$';
  const started = Date.now();
  assert.ok(!containsRegex(evil).test('a'.repeat(40) + '!'));
  assert.ok(Date.now() - started < 50);
  assert.equal(literalPattern(evil), '\\(a\\+\\)\\+\\$');
});

test('every escaped character round-trips to itself', () => {
  const special = '.*+?^${}()|[]\\/-';
  assert.ok(new RegExp(`^${escapeRegex(special)}$`).test(special));
});

test('non-string query values (arrays, objects) count as empty', () => {
  assert.equal(cleanSearchText(['a', 'b']), '');
  assert.equal(cleanSearchText({ $ne: null }), '');
  assert.equal(cleanSearchText(undefined), '');
  assert.equal(literalPattern({ $gt: '' }), '');
});

test('search text is trimmed, collapsed and length-capped', () => {
  assert.equal(cleanSearchText('  love   story  '), 'love story');
  assert.equal(cleanSearchText('x'.repeat(500)).length, MAX_SEARCH_CHARS);
});

test('word-prefix suggestions match the start of any word only', () => {
  const re = wordPrefixRegex('lo');
  assert.ok(re.test('Love Story'));
  assert.ok(re.test('My Lover'));
  assert.ok(!re.test('Hello'));
});

test('public user fields never include private data', () => {
  for (const fields of [PUBLIC_CREATOR_FIELDS, PUBLIC_USER_FIELDS]) {
    const list = fields.split(/\s+/);
    for (const secret of ['email', 'password', 'googleId', 'tokenVersion', 'twoFactorSecret',
      'resetPasswordToken', 'favorites', 'playlists', 'recentlyPlayed', 'following', 'emailNotifications']) {
      assert.ok(!list.includes(secret), `${secret} must not be public`);
    }
    assert.ok(!list.some((f) => f.startsWith('-')), 'use an include list, not exclusions');
  }
});
