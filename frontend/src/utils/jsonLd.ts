/**
 * Serialize data for a <script type="application/ld+json"> tag.
 *
 * JSON.stringify does not escape "<", so a track title such as
 * `</script><script>alert(1)</script>` would close the tag and run as code
 * on every visitor's page (stored XSS). Escaping <, > and & as \u003c etc.
 * keeps the JSON identical for parsers while the HTML parser never sees a tag.
 * U+2028/U+2029 are escaped too: valid in JSON, but line breaks in older JS.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
