/**
 * Generated cover for uploads with no artwork (brand guidelines, Imagery):
 * "never show an empty grey box. Generate a cover: surface-2 background, a
 * section of the Weave pattern and the track title in Unbounded."
 *
 * The title hides itself on small thumbnails (container query in globals.css)
 * because Unbounded is never used below 20px.
 */
export default function WeaveCover({
  title,
  className = '',
}: {
  title?: string;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={title ? `${title} (no artwork)` : 'No artwork'}
      className={`mx-weave-cover relative overflow-hidden bg-surface-elevated ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-1/3 bg-weave bg-repeat-x opacity-80"
        style={{ backgroundSize: 'auto 200%', backgroundPosition: 'left top' }}
      />
      {title && (
        <p className="mx-weave-cover-title absolute left-0 right-0 top-0 p-3 font-display font-semibold text-[20px] leading-[24px] text-text-primary line-clamp-3 break-words">
          {title}
        </p>
      )}
    </div>
  );
}
