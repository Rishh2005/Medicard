"use client";

import { ArrowLeft, FileText, LockKeyhole, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function LegalContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams?.get("tab") === "privacy" ? "privacy" : "terms";
  const [tab, setTab] = useState<"terms" | "privacy">(initialTab);

  return (
    <div className="page-stack legal-page">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">MediCard Trust &amp; Policies</p>
          <h1>{tab === "terms" ? "Terms of Service" : "Privacy Policy"}</h1>
          <p className="muted">
            Written in plain, simple language so you always know how MediCard protects you and your health information.
          </p>
        </div>
        <Link href="/profile" className="secondary-button">
          <ArrowLeft size={16} /> Back to Profile
        </Link>
      </div>

      <div className="legal-tabs" role="tablist" aria-label="Legal documents">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "terms"}
          className={`legal-tab ${tab === "terms" ? "active" : ""}`}
          onClick={() => setTab("terms")}
        >
          <FileText size={16} /> Terms of Service
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "privacy"}
          className={`legal-tab ${tab === "privacy" ? "active" : ""}`}
          onClick={() => setTab("privacy")}
        >
          <ShieldCheck size={16} /> Privacy Policy
        </button>
      </div>

      {tab === "terms" ? (
        <article className="panel legal-card">
          <div className="legal-meta">Last updated: December 2026</div>

          <section>
            <h2>1. What MediCard Helps You Do</h2>
            <p>
              MediCard helps patients, families, doctors, and verified hospitals keep essential health details ready in one place—including your digital QR Health Card, emergency travel card, daily wellness streak, appointment reminders, and voice translation across 22 Indian languages.
            </p>
          </section>

          <section>
            <h2>2. Not a Medical Diagnosis Tool</h2>
            <p>
              The Health Assistant and Voice Translator share helpful general guidance and help you communicate with caregivers. They do <strong>not</strong> replace a licensed doctor or emergency care. In any emergency—such as chest pain, trouble breathing, heavy bleeding, or sudden confusion—call <strong>112</strong> or <strong>108</strong> immediately or visit the nearest hospital.
            </p>
          </section>

          <section>
            <h2>3. Your Account Responsibilities</h2>
            <ul>
              <li>Keep your sign-in details private and sign out on shared devices.</li>
              <li>Review your allergies, medicines, and emergency contacts regularly so hospital teams receive accurate details when you share your QR Health Card.</li>
              <li>Hospital accounts require valid verification and may only view patient summaries for genuine care purposes.</li>
            </ul>
          </section>

          <section>
            <h2>4. Offline Access &amp; Saved Login</h2>
            <p>
              To help you during travel or poor network coverage, MediCard can keep you signed in and store a copy of your own Health Card, daily fitness streak, and offline phrasebook right on your device. You stay in control and can sign out or delete your account anytime.
            </p>
          </section>

          <section>
            <h2>5. Account Deletion</h2>
            <p>
              You can permanently delete your MediCard account at any time from <strong>Profile → Delete Account</strong> or the avatar menu in the top corner. Deletion removes your account details and clears saved copies on this device.
            </p>
          </section>
        </article>
      ) : (
        <article className="panel legal-card">
          <div className="legal-meta">Last updated: December 2026</div>

          <section>
            <h2>
              <LockKeyhole size={18} /> 1. Information You Choose to Share
            </h2>
            <p>
              MediCard only stores the information you choose to enter: your name, contact details, preferred language, optional health survey (blood group, allergies, conditions, daily medicines, emergency contact), and—for hospitals or doctors—your professional or facility profile.
            </p>
          </section>

          <section>
            <h2>2. Who Can See Your Health Details</h2>
            <ul>
              <li><strong>Patients:</strong> Only you can view or edit your personal profile, fitness streak, and chat history. Verified hospital and doctor accounts can review shared summaries solely for patient care.</li>
              <li><strong>QR Health Card:</strong> Your QR code only shares what you show to someone. You decide when and whom to let scan it.</li>
              <li><strong>No Selling of Health Data:</strong> MediCard never sells your personal or medical information to advertisers or third parties.</li>
            </ul>
          </section>

          <section>
            <h2>3. Voice &amp; Translation Privacy</h2>
            <p>
              When you use Voice &amp; Assistant while online, your spoken phrase or message is processed securely solely to answer or translate it. When offline, MediCard switches to built-in emergency phrases and local help right on your phone without sending anything over the network.
            </p>
          </section>

          <section>
            <h2>4. Local Device Storage for Offline Care</h2>
            <p>
              Your own Health Card snapshot, daily wellness streak, language choice, and recent assistant conversation are stored locally in your browser so they stay available without internet. Shared public network caches never store your private medical records or login tokens.
            </p>
          </section>

          <section>
            <h2>
              <Trash2 size={18} /> 5. Your Control &amp; Right to Delete
            </h2>
            <p>
              You may update your health details, clear your saved information, or permanently delete your entire account at any time inside{" "}
              <Link href="/profile" className="inline-accent-link">
                My Profile
              </Link>
              . Once deleted, your profile and local device records are cleared immediately.
            </p>
          </section>
        </article>
      )}
    </div>
  );
}

export default function LegalPage() {
  return (
    <Suspense
      fallback={
        <div className="page-stack">
          <div className="panel" style={{ padding: 24 }}>
            Loading policy…
          </div>
        </div>
      }
    >
      <LegalContent />
    </Suspense>
  );
}
