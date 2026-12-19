import Link from "next/link";

export default function NotFound() {
  return (
    <div className="panel" style={{ maxWidth: 520, margin: "40px auto" }}>
      <p className="eyebrow">Page not found</p>
      <h2>This workspace route does not exist</h2>
      <p className="muted" style={{ marginBottom: 16 }}>
        Return to the MediCard command overview or open the Scheduling Hub.
      </p>
      <div className="ws-item-actions">
        <Link href="/" className="primary-button">
          Go to Overview
        </Link>
        <Link href="/scheduling" className="secondary-button">
          Open Scheduling Hub
        </Link>
      </div>
    </div>
  );
}
