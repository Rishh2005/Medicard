"use client";

import { Bot } from "lucide-react";
import { AiCoordinatorPanel } from "@/components/AiCoordinatorPanel";
import { useMediCard } from "@/components/MediCardProvider";

export default function AssistantPage() {
  const {
    workspaceToken,
    selectedFacility,
    workflows,
    handleWorkspaceAuthExpired,
    requestConfirm,
    reconnectGoogle,
    setGlobalError,
  } = useMediCard();

  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">GEMINI TOOL CALLING</p>
          <h1>AI Operations Coordinator</h1>
          <p className="muted">
            Coordinate schedules, inspect emails, tasks, docs, and sheets, and review AI-proposed Workspace actions with confirmation gates.
          </p>
        </div>
      </div>

      {!workspaceToken ? (
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile violet">
              <Bot size={18} />
            </div>
            <div>
              <h3>Connect Google Workspace</h3>
              <p>Sign in with Google so the AI Operations Coordinator can inspect live Workspace tools.</p>
            </div>
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={() => void reconnectGoogle().catch((e) => setGlobalError(String(e)))}
          >
            Connect Google Workspace
          </button>
        </article>
      ) : (
        <AiCoordinatorPanel
          workspaceToken={workspaceToken}
          activeFacilityName={selectedFacility?.name}
          activeWorkflowTitle={workflows[0]?.title}
          onAuthExpired={handleWorkspaceAuthExpired}
          onRequestConfirm={requestConfirm}
        />
      )}
    </div>
  );
}
