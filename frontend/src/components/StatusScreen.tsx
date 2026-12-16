"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import BrandLogo from "./BrandLogo";

/**
 * Full-page status screen (errors, offline, not found) in the brand style:
 * mark + Weave block, sentence-case Unbounded headline, a message that says
 * what happened and what to do, flame primary action, outlined secondary.
 */

export type StatusAction =
  | { label: string; href: string; onClick?: never; icon?: ReactNode }
  | { label: string; onClick: () => void; href?: never; icon?: ReactNode };

interface StatusScreenProps {
  eyebrow?: string;
  title: string;
  message: string;
  detail?: string;
  primary?: StatusAction;
  secondary?: StatusAction[];
  links?: { label: string; href: string }[];
  /** Cover the whole viewport (for boundaries that sit above the app shell). */
  fullscreen?: boolean;
}

function ActionButton({ action, variant }: { action: StatusAction; variant: "primary" | "secondary" }) {
  const cls = `mx-btn ${variant === "primary" ? "mx-btn-primary" : "mx-btn-secondary"}`;
  const inner = (
    <>
      {action.icon}
      {action.label}
    </>
  );
  return action.href ? (
    <Link href={action.href} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} className={cls}>
      {inner}
    </button>
  );
}

export default function StatusScreen({
  eyebrow,
  title,
  message,
  detail,
  primary,
  secondary = [],
  links = [],
  fullscreen = false,
}: StatusScreenProps) {
  return (
    <div
      className={`${fullscreen ? "fixed inset-0 z-50 overflow-y-auto" : "min-h-[80vh]"} flex items-center justify-center bg-background px-4 py-12`}
    >
      <div className="w-full max-w-xl">
        <div className="overflow-hidden rounded-3xl border border-border-light bg-surface">
          {/* Imigongo Weave block with the mark */}
          <div
            className="relative h-24 sm:h-28 bg-weave bg-repeat"
            style={{ backgroundSize: "300px auto" }}
            aria-hidden="true"
          >
            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-surface" />
            <div className="absolute left-6 sm:left-8 -bottom-1 w-14 h-14 rounded-2xl bg-background border border-border-light flex items-center justify-center">
              <BrandLogo variant="mark" height={24} />
            </div>
          </div>

          <div className="px-6 sm:px-8 pt-6 pb-8">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1 className="mt-2 font-display font-semibold text-[26px] leading-[32px] sm:text-[30px] sm:leading-[36px] text-text-primary">
              {title}
            </h1>
            <p className="mt-3 text-base text-text-secondary">{message}</p>

            {detail && (
              <p className="mt-4 rounded-xl bg-surface-elevated border border-border-light px-4 py-3 text-xs text-text-muted font-mono break-words">
                {detail}
              </p>
            )}

            {(primary || secondary.length > 0) && (
              <div className="mt-6 flex flex-wrap gap-3">
                {primary && <ActionButton action={primary} variant="primary" />}
                {secondary.map((a) => (
                  <ActionButton key={a.label} action={a} variant="secondary" />
                ))}
              </div>
            )}
          </div>

          {links.length > 0 && (
            <div className="border-t border-border-light px-6 sm:px-8 py-4 flex flex-wrap gap-x-5 gap-y-2">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="text-sm font-semibold text-flame-text hover:underline underline-offset-4"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** True when the error is a stale-build chunk failure (happens after a deploy). */
export function isChunkLoadError(error?: Error | null) {
  if (!error) return false;
  return (
    error.name === "ChunkLoadError" ||
    /Loading chunk [\w-]+ failed|Failed to load chunk|Loading CSS chunk/i.test(error.message || "")
  );
}

/**
 * After a new deploy, an open tab can request files that no longer exist.
 * Reload once to pick up the new build; the session flag prevents a loop.
 * Returns true when a reload was started.
 */
export function reloadOnceForChunkError(error?: Error | null) {
  if (typeof window === "undefined" || !isChunkLoadError(error)) return false;
  const key = "mx-chunk-reload";
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last < 30_000) return false; // already tried just now: show the screen instead
  sessionStorage.setItem(key, String(Date.now()));
  window.location.reload();
  return true;
}
