"use client";

import { ArrowUpRight, Layers, MapPin } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CareNetworkMapPanel } from "@/components/CareNetworkMapPanel";
import { useMediCard } from "@/components/MediCardProvider";

function CareNetworkContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    mapsApiKey,
    firebaseUser,
    selectedFacility,
    setSelectedFacility,
    activeRoute,
    saveWorkflow,
    setGlobalError,
  } = useMediCard();
  const [savingWorkflow, setSavingWorkflow] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  const initialQuery = searchParams.get("q") || "";
  const rawType = (searchParams.get("type") || "hospital").toLowerCase();
  const initialCategory =
    rawType === "clinic" || rawType === "pharmacy" || rawType === "rehab"
      ? rawType
      : "hospital";
  const autoLocate = searchParams.get("autolocate") === "1";

  async function handleSaveFacilityWorkflow() {
    if (!selectedFacility || !firebaseUser) return;
    setSavingWorkflow(true);
    setGlobalError("");
    setSavedNotice("");
    try {
      await saveWorkflow({
        title: `Facility follow-up: ${selectedFacility.name}`,
        priority: (activeRoute?.priority as "routine" | "urgent" | "immediate") || "routine",
        route:
          (activeRoute?.route as
            | "routine_review_queue"
            | "urgent_clinician_review"
            | "immediate_clinician_review") || "routine_review_queue",
        facilityName: selectedFacility.name,
        facilityAddress: selectedFacility.address,
        notes: "Attached via Care Network Map",
      });
      setSavedNotice(`Saved Care Workflow for ${selectedFacility.name}.`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Failed to save facility workflow.");
    } finally {
      setSavingWorkflow(false);
    }
  }

  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">Care network</p>
          <h1>Care Network Map</h1>
          <p className="muted">
            Discover real hospitals, clinics, pharmacies, and rehabilitation centers by typing any location or using GPS, estimate driving routes, and attach facilities to scheduling or workflows.
          </p>
        </div>
        {selectedFacility && (
          <div className="ws-item-actions">
            {firebaseUser && (
              <button
                type="button"
                className="secondary-button"
                disabled={savingWorkflow}
                onClick={() => void handleSaveFacilityWorkflow()}
              >
                <Layers size={14} /> {savingWorkflow ? "Saving…" : "Save Care Workflow"}
              </button>
            )}
            <Link href="/scheduling" className="primary-button">
              Schedule at {selectedFacility.name}
              <ArrowUpRight size={14} />
            </Link>
          </div>
        )}
      </div>

      {savedNotice && (
        <div className="verified-result" role="status" style={{ marginBottom: 14 }}>
          <Layers size={16} />
          <span>
            <b>{savedNotice}</b>
            <small>View or schedule it under Scheduling Hub or Clinical &amp; Identity.</small>
          </span>
        </div>
      )}

      {selectedFacility && (
        <div className="notice-banner">
          <MapPin size={18} />
          <p>
            <b>Attached facility: {selectedFacility.name}</b> — {selectedFacility.address}
          </p>
          <button
            type="button"
            className="text-button"
            onClick={() => setSelectedFacility(null)}
          >
            Clear
          </button>
        </div>
      )}

      <CareNetworkMapPanel
        mapsApiKey={mapsApiKey}
        initialQuery={initialQuery}
        initialCategory={initialCategory}
        autoLocate={autoLocate}
        onAttachFacility={(facility) => {
          setSelectedFacility(facility);
          setSavedNotice("");
        }}
        onScheduleFacility={(facility) => {
          setSelectedFacility(facility);
          router.push("/scheduling");
        }}
      />
    </div>
  );
}

export default function CareNetworkPage() {
  return (
    <Suspense
      fallback={
        <div className="panel">
          <p className="muted">Loading interactive Care Network Map…</p>
        </div>
      }
    >
      <CareNetworkContent />
    </Suspense>
  );
}
