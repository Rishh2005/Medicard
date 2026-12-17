"use client";

import Link from "next/link";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="panel" style={{ maxWidth: 540, margin: "40px auto" }}>
      <p className="eyebrow">WORKSPACE RECOVERY</p>
      <h2>Unable to render this view</h2>
      <p className="muted" style={{ marginBottom: 16 }}>
        {error.message || "An unexpected error occurred in this route."}
      </p>
      <div className="ws-item-actions">
        <button type="button" className="primary-button" onClick={reset}>
          Try again
        </button>
        <Link href="/" className="secondary-button">
          Return to Overview
        </Link>
      </div>
    </div>
  );
}
