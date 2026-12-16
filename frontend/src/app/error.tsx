"use client";

// Route-level error screen (Next.js app router): same brand screen as the boundaries.
import DataFetchError from "../components/DataFetchError";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <DataFetchError error={error} reset={reset} />;
}
