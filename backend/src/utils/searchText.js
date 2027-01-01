/**
 * Safe handling of user-typed search text.
 *
 * User input must never be compiled as a regular expression: a pattern such as
 * "(a+)+$" makes MongoDB backtrack for seconds (ReDoS), and ".*" matches every
 * document. These helpers turn the text into a literal, length-capped pattern.
 */
const MAX_SEARCH_CHARS = 100;

/** Escape every character that has a meaning in a regular expression */
const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

/**
 * Read one search string from a query value. Express turns ?q=a&q=b into an
 * array and ?q[x]=1 into an object; anything that is not a string counts as empty.
 */
const cleanSearchText = (value) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, MAX_SEARCH_CHARS) : '';

/** Literal pattern string for a Mongo `$regex` (escaped and length-capped) */
const literalPattern = (value) => escapeRegex(cleanSearchText(value));

/** Case-insensitive regex matching the text anywhere */
const containsRegex = (text) => new RegExp(escapeRegex(text), 'i');

/** Case-insensitive regex matching the text at the start of the value or of any word in it */
const wordPrefixRegex = (text) => new RegExp(`(^|\\s)${escapeRegex(text)}`, 'i');

module.exports = { escapeRegex, literalPattern, cleanSearchText, containsRegex, wordPrefixRegex, MAX_SEARCH_CHARS };
