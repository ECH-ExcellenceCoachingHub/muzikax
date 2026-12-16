/**
 * MuzikaX logo, from the brand kit (public/MuzikaX Brand Kit/01 Logos).
 *
 * Rules from the brand guidelines:
 * - Header: horizontal lockup at 28px height; the mark alone below 360px screen width.
 * - Never retype the wordmark, recolour the chevrons, or add glow/shadow/borders.
 * - Minimum sizes: mark 16px, horizontal lockup 96px wide.
 */

type Variant = 'horizontal' | 'mark' | 'stacked' | 'app-icon';
type Tone = 'on-dark' | 'on-light';

const RATIO: Record<Variant, number> = {
  horizontal: 1325 / 196,
  mark: 304 / 272,
  stacked: 1, // stacked art is close to square; height drives size
  'app-icon': 1,
};

function src(variant: Variant, tone: Tone) {
  switch (variant) {
    case 'horizontal':
      return `/brand/muzikax-logo-horizontal-${tone}.svg`;
    case 'stacked':
      return `/brand/muzikax-logo-stacked-${tone}.svg`;
    case 'mark':
      return `/brand/muzikax-mark-color-${tone}.svg`;
    case 'app-icon':
      return '/brand/muzikax-app-icon.svg';
  }
}

interface BrandLogoProps {
  variant?: Variant;
  tone?: Tone;
  /** Rendered height in px. */
  height?: number;
  /** For the horizontal lockup: swap to the mark alone below 360px screen width. */
  responsive?: boolean;
  className?: string;
}

export default function BrandLogo({
  variant = 'horizontal',
  tone = 'on-dark',
  height = 28,
  responsive = true,
  className = '',
}: BrandLogoProps) {
  if (variant === 'horizontal' && responsive) {
    return (
      <span className={`inline-flex items-center ${className}`}>
        <img
          src={src('horizontal', tone)}
          alt="MuzikaX"
          height={height}
          width={Math.round(height * RATIO.horizontal)}
          style={{ height, width: 'auto' }}
          className="max-[359px]:hidden block"
          draggable={false}
        />
        <img
          src={src('mark', tone)}
          alt="MuzikaX"
          height={height}
          width={Math.round(height * RATIO.mark)}
          style={{ height, width: 'auto' }}
          className="min-[360px]:hidden block"
          draggable={false}
        />
      </span>
    );
  }

  return (
    <img
      src={src(variant, tone)}
      alt="MuzikaX"
      height={height}
      width={Math.round(height * RATIO[variant])}
      style={{ height, width: 'auto' }}
      className={`block ${className}`}
      draggable={false}
    />
  );
}
