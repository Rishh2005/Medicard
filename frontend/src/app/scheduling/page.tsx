"use client";

import { SchedulingHubPanel } from "@/components/SchedulingHubPanel";

export default function SchedulingPage() {
  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">CARE COORDINATION &amp; SCHEDULING</p>
          <h1>Scheduling Hub</h1>
          <p className="muted">
            Unified Google Calendar, Google Meet, Google Tasks, Gmail, Sheets, Docs, Maps travel estimation, and AI scheduling.
          </p>
        </div>
      </div>

      <SchedulingHubPanel />
    </div>
  );
}
