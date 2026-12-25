import type { Metadata } from "next";
import { TriageConsole } from "@/components/triage/TriageConsole";
import "./triage.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Symptom Triage | MediCard",
  description:
    "Pick your symptoms, get a suggested urgency level from a clinician-trained triage model, and send a care handoff for review.",
};

export default function TriagePage({ searchParams }: { searchParams?: { auth?: string } }) {
  return <TriageConsole authError={searchParams?.auth === "error"} />;
}
