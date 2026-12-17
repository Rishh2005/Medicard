"use client";

import { Bot, CheckCircle2, Play, RotateCcw, Send, ShieldAlert, Wrench } from "lucide-react";
import { FormEvent, useState } from "react";
import { ConfirmActionRequest } from "./ConfirmActionModal";
import { AssistantProposedAction, AssistantTurnRecord, useMediCard } from "./MediCardProvider";

const QUICK_PROMPTS = [
  "Summarize my recent Gmail messages and upcoming Calendar events.",
  "Check my Google Tasks and propose a follow-up task for today's clinic coordination.",
  "Evaluate urgent clinician review routing and draft a care coordination Google Doc.",
];

export function AiCoordinatorPanel({
  workspaceToken,
  activeFacilityName,
  activeWorkflowTitle,
  onAuthExpired,
  onRequestConfirm,
}: {
  workspaceToken: string;
  activeFacilityName?: string;
  activeWorkflowTitle?: string;
  onAuthExpired: () => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}) {
  const { aiTurns: turns, setAiTurns: setTurns, aiInteractionId, setAiInteractionId } = useMediCard();
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function executeWorkspaceAction(action: AssistantProposedAction) {
    const headers = {
      Authorization: `Bearer ${workspaceToken}`,
      "Content-Type": "application/json",
    };

    let endpoint = "";
    let body: Record<string, unknown> = action.payload;

    switch (action.actionType) {
      case "send_email":
        endpoint = "/api/workspace/gmail";
        break;
      case "create_calendar_event":
        endpoint = "/api/workspace/calendar";
        break;
      case "create_task":
        endpoint = "/api/workspace/tasks";
        break;
      case "create_doc":
      case "append_doc":
        endpoint = "/api/workspace/docs";
        break;
      case "create_sheet":
      case "append_sheet_row":
        endpoint = "/api/workspace/sheets";
        break;
      case "create_meet_space":
        endpoint = "/api/workspace/meet";
        body = {};
        break;
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    });

    if (res.status === 401) {
      onAuthExpired();
      throw new Error("Google Workspace session expired. Please sign in again.");
    }

    const data = (await res.json()) as { detail?: string; error?: string };
    if (!res.ok) {
      throw new Error(data.detail || data.error || `Failed (${res.status})`);
    }
  }

  async function sendPrompt(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || busy) return;

    setBusy(true);
    setError("");
    const userTurn: AssistantTurnRecord = {
      id: `user-${Date.now()}`,
      role: "user",
      text: clean,
    };
    setTurns((prev) => [...prev, userTurn]);
    setPrompt("");

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${workspaceToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: clean,
          previousInteractionId: aiInteractionId || undefined,
          context: {
            selectedFacility: activeFacilityName || null,
            activeWorkflow: activeWorkflowTitle || null,
          },
        }),
        cache: "no-store",
      });

      const data = (await res.json()) as {
        reply?: string;
        interactionId?: string;
        toolsUsed?: Array<{ name: string; status: string }>;
        pendingActions?: AssistantProposedAction[];
        workspaceAuthExpired?: boolean;
        detail?: string;
        error?: string;
      };

      if (res.status === 401 || data.workspaceAuthExpired) {
        onAuthExpired();
      }

      if (!res.ok) {
        throw new Error(data.detail || data.error || "Assistant request failed.");
      }

      if (data.interactionId) {
        setAiInteractionId(data.interactionId);
      }

      setTurns((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: data.reply || "Completed.",
          toolsUsed: data.toolsUsed ?? [],
          pendingActions: data.pendingActions ?? [],
          executedIndexes: [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant request failed.");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendPrompt(prompt);
  }

  function triggerActionConfirmation(turnId: string, idx: number, action: AssistantProposedAction) {
    const detailRows = Object.entries(action.payload)
      .filter(([, val]) => val !== undefined && val !== "")
      .slice(0, 5)
      .map(([key, val]) => ({
        label: key,
        value: typeof val === "string" ? val.slice(0, 200) : JSON.stringify(val),
      }));

    onRequestConfirm({
      title: `Approve AI Proposal: ${action.actionType.replaceAll("_", " ")}`,
      description: action.summary,
      confirmLabel: "Approve & Execute",
      details: detailRows,
      onConfirm: async () => {
        await executeWorkspaceAction(action);
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? { ...t, executedIndexes: [...(t.executedIndexes ?? []), idx] }
              : t
          )
        );
      },
    });
  }

  return (
    <article className="panel full-span-panel" id="ai-coordinator">
      <div className="panel-heading workspace-hub-header">
        <div className="workspace-hub-title">
          <div className="icon-tile violet">
            <Bot size={18} />
          </div>
          <div>
            <h3>AI Operations Coordinator</h3>
            <p>
              Gemini-powered assistant connected to Gmail, Calendar, Tasks, Docs, Sheets, Meet, and MediCard routing tools. Mutations always require confirmation.
            </p>
          </div>
        </div>
        {turns.length > 0 && (
          <button
            type="button"
            className="secondary-button"
            disabled={busy}
            onClick={() => {
              setTurns([]);
              setAiInteractionId(null);
              setError("");
            }}
          >
            <RotateCcw size={13} /> New thread
          </button>
        )}
      </div>

      <div className="chip-row">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="filter-chip"
            disabled={busy}
            onClick={() => void sendPrompt(q)}
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      <div className="ai-chat-feed">
        {turns.length === 0 ? (
          <div className="empty-state-box">
            <Bot size={18} />
            <p>
              Ask the coordinator to inspect your live Google Workspace inbox, calendar, tasks, or docs, or propose follow-up actions.
            </p>
          </div>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className={`ai-turn ${turn.role}`}>
              <div className="ai-turn-role">
                {turn.role === "user" ? "Clinician" : "MediCard AI Coordinator"}
              </div>
              <div className="ai-turn-text">{turn.text}</div>

              {turn.toolsUsed && turn.toolsUsed.length > 0 && (
                <div className="tool-trace-row">
                  {turn.toolsUsed.map((tool, tIdx) => (
                    <span key={`${tool.name}-${tIdx}`} className={`tool-pill ${tool.status}`}>
                      <Wrench size={11} />
                      {tool.name}
                    </span>
                  ))}
                </div>
              )}

              {turn.pendingActions && turn.pendingActions.length > 0 && (
                <div className="proposal-list">
                  {turn.pendingActions.map((action, idx) => {
                    const executed = turn.executedIndexes?.includes(idx);
                    return (
                      <div key={idx} className="proposal-card">
                        <div className="proposal-meta">
                          <ShieldAlert size={15} />
                          <div>
                            <b>Proposed: {action.actionType.replaceAll("_", " ")}</b>
                            <small>{action.summary}</small>
                          </div>
                        </div>
                        {executed ? (
                          <span className="executed-badge">
                            <CheckCircle2 size={14} /> Executed
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="primary-button"
                            onClick={() => triggerActionConfirmation(turn.id, idx, action)}
                          >
                            <Play size={13} /> Review &amp; Confirm
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <form className="inline-form ai-prompt-form" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="ai-coordinator-prompt">
          Ask MediCard AI Coordinator
        </label>
        <input
          id="ai-coordinator-prompt"
          placeholder="Ask about your Workspace emails, calendar, tasks, docs, or propose an action…"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={busy}
        />
        <button type="submit" className="primary-button" disabled={busy || !prompt.trim()}>
          <Send size={14} />
          {busy ? "Running tools…" : "Send"}
        </button>
      </form>
    </article>
  );
}
