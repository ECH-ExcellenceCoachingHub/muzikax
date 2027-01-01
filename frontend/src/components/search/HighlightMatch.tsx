/**
 * Shows `text` with the part matching `query` emphasised: the start of the
 * first word that begins with the query, else the first occurrence anywhere.
 * Plain text rendering only (no HTML), so names cannot inject markup.
 */
export default function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase()
  if (!q) return <>{text}</>

  const lower = text.toLowerCase()
  let at = lower.startsWith(q) ? 0 : -1
  if (at === -1) {
    const wordStart = lower.search(new RegExp(`\\s${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
    at = wordStart === -1 ? lower.indexOf(q) : wordStart + 1
  }
  if (at === -1) return <>{text}</>

  return (
    <>
      {text.slice(0, at)}
      <span className="font-semibold text-primary">{text.slice(at, at + q.length)}</span>
      {text.slice(at + q.length)}
    </>
  )
}
