"use client";

import { CheckCircle2, ShieldAlert, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";

export function OfflineBanner({
  pendingSyncCount = 0,
  syncMessage = "",
  showTravelerLink = true,
}: {
  pendingSyncCount?: number;
  syncMessage?: string;
  showTravelerLink?: boolean;
}) {
  const isOnline = useOnlineStatus();
  const wasOfflineRef = useRef(false);
  const [reconnectedNotice, setReconnectedNotice] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setReconnectedNotice(false);
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setReconnectedNotice(true);
      const timer = window.setTimeout(() => setReconnectedNotice(false), 3800);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline]);

  if (!isOnline) {
    return (
      <div className="offline-banner" role="status" aria-live="polite">
        <WifiOff size={15} aria-hidden="true" />
        <span>
          Offline mode — using cached data
          {pendingSyncCount > 0 ? ` (${pendingSyncCount} queued)` : ""}
        </span>
        {showTravelerLink && (
          <Link href="/travel-kit" className="offline-banner-link">
            <ShieldAlert size={13} aria-hidden="true" /> Traveler aid
          </Link>
        )}
      </div>
    );
  }

  if (reconnectedNotice || syncMessage) {
    return (
      <div className="offline-banner online" role="status" aria-live="polite">
        <CheckCircle2 size={15} aria-hidden="true" />
        <span>{syncMessage || "Back online — connection restored"}</span>
      </div>
    );
  }

  return null;
}
