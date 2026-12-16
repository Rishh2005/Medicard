"use client";

import { ArrowUpRight, MapPin } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CareNetworkMapPanel } from "@/components/CareNetworkMapPanel";
import { useMediCard } from "@/components/MediCardProvider";

export default function CareNetworkPage() {
  const router = useRouter();
  const { mapsApiKey, selectedFacility, setSelectedFacility } = useMediCard();

  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">PUBLIC FACILITY DIRECTORY</p>
          <h1>Care Network Map</h1>
          <p className="muted">
            Discover clinics, hospitals, pharmacies, and rehabilitation centers, estimate driving routes, and attach facilities to scheduling or workflows.
          </p>
        </div>
        {selectedFacility && (
          <Link href="/scheduling" className="primary-button">
            Schedule at {selectedFacility.name}
            <ArrowUpRight size={14} />
          </Link>
        )}
      </div>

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
        onAttachFacility={(facility) => {
          setSelectedFacility(facility);
        }}
        onScheduleFacility={(facility) => {
          setSelectedFacility(facility);
          router.push("/scheduling");
        }}
      />
    </div>
  );
}
