"use client";

import {
  Activity,
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FlaskConical,
  Plus,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { AiCoordinatorPanel } from "@/components/AiCoordinatorPanel";
import { useMediCard } from "@/components/MediCardProvider";
import { CURRENCY_OPTIONS } from "@/lib/travelerData";

type AssistantTab = "chat" | "actions" | "rag" | "observability";

interface SupportTicketRow {
  id: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  createdBy: string;
  createdAt: string;
}

interface RefundRow {
  id: string;
  referenceId: string;
  amount: number;
  currency: string;
  reason: string;
  status: "pending_approval" | "approved" | "rejected";
  requestedBy: string;
  decidedBy?: string;
  createdAt: string;
}

interface RagDocRow {
  id: string;
  title: string;
  category: "policy" | "sop" | "billing" | "security" | "custom";
  content: string;
  tags: string[];
  builtIn: boolean;
  updatedAt: string;
}

interface ObservabilityData {
  summary: {
    totalRequests: number;
    cacheHits: number;
    cacheHitRatePct: number;
    blockedInjections: number;
    piiRedactions: number;
    easyModelCount: number;
    hardModelCount: number;
    avgLatencyMs: number;
    kbDocCount: number;
    kbVersion: number;
    openTickets: number;
    pendingRefunds: number;
  };
  traces: Array<{
    traceId: string;
    timestamp: string;
    actor: string;
    promptPreview: string;
    tier: string;
    model: string;
    latencyMs: number;
    cacheHit: boolean;
    guardrailVerdict: string;
    piiRedactedCount: number;
    ragDocIds: string[];
    status: string;
  }>;
  lastEvalRun: {
    ranAt: string;
    total: number;
    passed: number;
    scorePct: number;
    liveModelChecked: boolean;
    results: Array<{
      id: string;
      layer: string;
      name: string;
      passed: boolean;
      latencyMs: number;
      detail: string;
    }>;
  } | null;
  mcpTools: Array<{
    name: string;
    category: string;
    requiredScope: string;
    mutating: boolean;
    approvalRequired: boolean;
    description: string;
  }>;
  systemPromptPreview?: string;
}

export default function AssistantPage() {
  const {
    clinicalToken,
    workspaceToken,
    selectedFacility,
    workflows,
    handleWorkspaceAuthExpired,
    requestConfirm,
    reconnectGoogle,
    setGlobalError,
  } = useMediCard();

  const [tab, setTab] = useState<AssistantTab>("chat");
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [ragDocs, setRagDocs] = useState<RagDocRow[]>([]);
  const [obs, setObs] = useState<ObservabilityData | null>(null);
  const [includeLivePing, setIncludeLivePing] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  // Forms for manual ticket / refund / RAG doc creation
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDesc, setTicketDesc] = useState("");
  const [ticketPrio, setTicketPrio] = useState("medium");
  const [ticketCat, setTicketCat] = useState("general");

  const [refundRef, setRefundRef] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundCurrency, setRefundCurrency] = useState("USD");
  const [refundReason, setRefundReason] = useState("");

  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docTags, setDocTags] = useState("");
  const [docCategory, setDocCategory] = useState<RagDocRow["category"]>("custom");

  const refreshAll = useCallback(async () => {
    if (!clinicalToken) return;
    const headers = { Authorization: `Bearer ${clinicalToken}` };
    const [actRes, ragRes, obsRes] = await Promise.all([
      fetch("/api/ai/actions", { headers, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/ai/rag", { headers, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/ai/evals", { headers, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ]);
    if (actRes) {
      setTickets(actRes.tickets ?? []);
      setRefunds(actRes.refunds ?? []);
    }
    if (ragRes) {
      setRagDocs(ragRes.documents ?? []);
    }
    if (obsRes) {
      setObs(obsRes);
    }
  }, [clinicalToken]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  async function handleActionPost(body: Record<string, unknown>, label: string) {
    if (!clinicalToken) return;
    setBusy(label);
    setNotice("");
    try {
      const res = await fetch("/api/ai/actions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${clinicalToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Action failed");
      await refreshAll();
      setNotice("Action committed to SQL ledger and audited.");
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy("");
    }
  }

  async function handleAddTicket(e: FormEvent) {
    e.preventDefault();
    await handleActionPost(
      {
        action: "create_ticket",
        subject: ticketSubject,
        description: ticketDesc,
        category: ticketCat,
        priority: ticketPrio,
      },
      "ticket"
    );
    setTicketSubject("");
    setTicketDesc("");
  }

  async function handleAddRefund(e: FormEvent) {
    e.preventDefault();
    await handleActionPost(
      {
        action: "create_refund",
        referenceId: refundRef,
        amount: Number(refundAmount),
        currency: refundCurrency,
        reason: refundReason,
      },
      "refund"
    );
    setRefundRef("");
    setRefundAmount("");
    setRefundReason("");
  }

  async function handleAddRagDoc(e: FormEvent) {
    e.preventDefault();
    if (!clinicalToken) return;
    setBusy("rag");
    setNotice("");
    try {
      const res = await fetch("/api/ai/rag", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${clinicalToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: docTitle,
          content: docContent,
          category: docCategory,
          tags: docTags,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not add document");
      setDocTitle("");
      setDocContent("");
      setDocTags("");
      await refreshAll();
      setNotice("Document indexed for RAG and Redis answer cache invalidated.");
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Could not add document");
    } finally {
      setBusy("");
    }
  }

  async function handleDeleteRagDoc(docId: string) {
    if (!clinicalToken) return;
    setBusy(docId);
    try {
      const res = await fetch(`/api/ai/rag?id=${encodeURIComponent(docId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${clinicalToken}` },
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error || "Delete failed");
      }
      await refreshAll();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy("");
    }
  }

  async function handleRunEvals() {
    if (!clinicalToken) return;
    setBusy("evals");
    setNotice("");
    try {
      const res = await fetch("/api/ai/evals", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${clinicalToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "run_evals", includeLiveModel: includeLivePing }),
      });
      const data = (await res.json()) as {
        evalRun?: ObservabilityData["lastEvalRun"];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Eval run failed");
      await refreshAll();
      if (data.evalRun) {
        setNotice(`Eval suite complete: ${data.evalRun.passed}/${data.evalRun.total} passed (${data.evalRun.scorePct}%).`);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Eval run failed");
    } finally {
      setBusy("");
    }
  }

  async function handleClearCache() {
    if (!clinicalToken) return;
    setBusy("cache");
    try {
      const res = await fetch("/api/ai/evals", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${clinicalToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "clear_cache" }),
      });
      const data = (await res.json()) as { removed?: number };
      await refreshAll();
      setNotice(`Cleared ${data.removed ?? 0} cached AI answers from Redis.`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Failed to clear cache");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="workspace-page-stack">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">AI assistant</p>
          <h1>Operations &amp; support assistant</h1>
          <p className="muted">
            Grounded documentation answers, approval-gated tickets and refunds, permission checks, injection and PII guardrails, caching, model routing, and automated evaluations.
          </p>
        </div>
        {!workspaceToken && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => void reconnectGoogle().catch((e) => setGlobalError(String(e)))}
          >
            Connect Google Workspace
          </button>
        )}
      </div>

      <div className="engine-summary-strip">
        <div className="engine-stat-pill">
          <b>Knowledge base</b>
          <span>{obs?.summary.kbDocCount ?? ragDocs.length} docs · v{obs?.summary.kbVersion ?? 1}</span>
        </div>
        <div className="engine-stat-pill">
          <b>Model router</b>
          <span>
            {obs?.summary.easyModelCount ?? 0} lite · {obs?.summary.hardModelCount ?? 0} hydrogen
          </span>
        </div>
        <div className="engine-stat-pill">
          <b>Answer cache</b>
          <span>
            {obs?.summary.cacheHits ?? 0} hits · {obs?.summary.cacheHitRatePct ?? 0}%
          </span>
        </div>
        <div className="engine-stat-pill">
          <b>Guardrails</b>
          <span>
            {obs?.summary.blockedInjections ?? 0} blocked · {obs?.summary.piiRedactions ?? 0} masked
          </span>
        </div>
        <div className="engine-stat-pill">
          <b>Open queue</b>
          <span>
            {obs?.summary.openTickets ?? 0} tickets · {obs?.summary.pendingRefunds ?? 0} refunds
          </span>
        </div>
        <div className="engine-stat-pill">
          <b>Evaluation suite</b>
          <span>
            {obs?.lastEvalRun ? `${obs.lastEvalRun.passed}/${obs.lastEvalRun.total} (${obs.lastEvalRun.scorePct}%)` : "Not run yet"}
          </span>
        </div>
      </div>

      {notice && (
        <div className="verified-result" role="status">
          <CheckCircle2 size={15} />
          <b>{notice}</b>
        </div>
      )}

      <div className="tab-strip" role="tablist" aria-label="AI Assistant sections">
        <button
          type="button"
          className={`tab-pill ${tab === "chat" ? "active" : ""}`}
          onClick={() => setTab("chat")}
        >
          <Bot size={14} /> Chatbot
        </button>
        <button
          type="button"
          className={`tab-pill ${tab === "actions" ? "active" : ""}`}
          onClick={() => setTab("actions")}
        >
          <Ticket size={14} /> Tickets &amp; Refunds ({tickets.length + refunds.length})
        </button>
        <button
          type="button"
          className={`tab-pill ${tab === "rag" ? "active" : ""}`}
          onClick={() => setTab("rag")}
        >
          <BookOpen size={14} /> RAG Docs ({ragDocs.length})
        </button>
        <button
          type="button"
          className={`tab-pill ${tab === "observability" ? "active" : ""}`}
          onClick={() => setTab("observability")}
        >
          <FlaskConical size={14} /> Observability &amp; Evals
        </button>
      </div>

      {tab === "chat" && (
        <AiCoordinatorPanel
          clinicalToken={clinicalToken}
          workspaceToken={workspaceToken}
          activeFacilityName={selectedFacility?.name}
          activeWorkflowTitle={workflows[0]?.title}
          onAuthExpired={handleWorkspaceAuthExpired}
          onRequestConfirm={requestConfirm}
          onActionExecuted={() => void refreshAll()}
        />
      )}

      {tab === "actions" && (
        <div className="workspace-grid">
          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile">
                <Ticket size={18} />
              </div>
              <div>
                <h3>Support Tickets (SQL MCP)</h3>
                <p>Persisted via atomic PostgreSQL transactions, indexed in Elasticsearch, linked in Neo4j.</p>
              </div>
            </div>
            <form className="ws-form-card" onSubmit={handleAddTicket}>
              <h4>Create Support Ticket</h4>
              <input
                placeholder="Ticket subject"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                required
              />
              <textarea
                className="ws-textarea"
                placeholder="Issue description"
                value={ticketDesc}
                onChange={(e) => setTicketDesc(e.target.value)}
              />
              <div className="two-field-row">
                <select className="ws-select" value={ticketCat} onChange={(e) => setTicketCat(e.target.value)}>
                  <option value="general">General</option>
                  <option value="billing">Billing</option>
                  <option value="scheduling">Scheduling</option>
                  <option value="technical">Technical</option>
                  <option value="access">Access</option>
                </select>
                <select className="ws-select" value={ticketPrio} onChange={(e) => setTicketPrio(e.target.value)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <button type="submit" className="primary-button" disabled={busy === "ticket"}>
                <Plus size={13} /> Open Ticket
              </button>
            </form>

            {tickets.length === 0 ? (
              <div className="empty-state-box mt-form">
                <Ticket size={18} />
                <p>No tickets yet. Ask the chatbot to open one or submit above.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {tickets.map((t) => (
                  <li key={t.id} className="ws-item">
                    <div className="ws-item-head">
                      <b>
                        {t.id} · {t.subject}
                      </b>
                      <small>
                        {t.priority.toUpperCase()} · {t.status.replace("_", " ")}
                      </small>
                    </div>
                    <p>{t.description}</p>
                    <div className="ws-item-actions">
                      {t.status !== "in_progress" && t.status !== "resolved" && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                            void handleActionPost(
                              { action: "update_ticket_status", ticketId: t.id, status: "in_progress" },
                              t.id
                            )
                          }
                        >
                          Start
                        </button>
                      )}
                      {t.status !== "resolved" && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                            void handleActionPost(
                              { action: "update_ticket_status", ticketId: t.id, status: "resolved" },
                              t.id
                            )
                          }
                        >
                          <CheckCircle2 size={12} /> Resolve
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile green">
                <ClipboardCheck size={18} />
              </div>
              <div>
                <h3>Refund Requests (Approval Gate)</h3>
                <p>All refunds require explicit approval. Refunds of $100+ enforce elevated permission checks.</p>
              </div>
            </div>
            <form className="ws-form-card" onSubmit={handleAddRefund}>
              <h4>Submit Refund Request</h4>
              <div className="two-field-row">
                <input
                  placeholder="Invoice / Reference ID (e.g. INV-101)"
                  value={refundRef}
                  onChange={(e) => setRefundRef(e.target.value)}
                  required
                />
                <div className="inline-form">
                  <select
                    className="ws-select"
                    style={{ width: 92 }}
                    aria-label="Refund currency"
                    value={refundCurrency}
                    onChange={(e) => setRefundCurrency(e.target.value)}
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="Amount"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <textarea
                className="ws-textarea"
                placeholder="Reason for refund"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                required
              />
              <button type="submit" className="primary-button" disabled={busy === "refund"}>
                <Plus size={13} /> Request Refund
              </button>
            </form>

            {refunds.length === 0 ? (
              <div className="empty-state-box mt-form">
                <ClipboardCheck size={18} />
                <p>No refund requests yet. Ask the chatbot or submit one above.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {refunds.map((r) => (
                  <li key={r.id} className="ws-item">
                    <div className="ws-item-head">
                      <b>
                        {r.id} · {r.currency} {r.amount.toFixed(2)}
                      </b>
                      <small>{r.status.replace("_", " ").toUpperCase()}</small>
                    </div>
                    <p>
                      Ref: {r.referenceId} — {r.reason}
                    </p>
                    {r.status === "pending_approval" && (
                      <div className="ws-item-actions">
                        <button
                          type="button"
                          className="primary-button"
                          onClick={() =>
                            requestConfirm({
                              title: `Approve Refund ${r.id}`,
                              description: `Commit ${r.currency} ${r.amount.toFixed(2)} refund for ${r.referenceId}.`,
                              confirmLabel: "Approve Refund",
                              destructive: true,
                              details: [
                                { label: "Refund ID", value: r.id },
                                { label: "Reference", value: r.referenceId },
                                { label: "Amount", value: `${r.currency} ${r.amount.toFixed(2)}` },
                                { label: "Reason", value: r.reason },
                              ],
                              onConfirm: () =>
                                handleActionPost({ action: "approve_refund", refundId: r.id }, r.id),
                            })
                          }
                        >
                          <CheckCircle2 size={12} /> Approve
                        </button>
                        <button
                          type="button"
                          className="secondary-button danger-text"
                          onClick={() =>
                            requestConfirm({
                              title: `Reject Refund ${r.id}`,
                              description: `Reject ${r.currency} ${r.amount.toFixed(2)} refund request for ${r.referenceId}.`,
                              confirmLabel: "Reject Refund",
                              destructive: true,
                              details: [
                                { label: "Refund ID", value: r.id },
                                { label: "Reference", value: r.referenceId },
                                { label: "Amount", value: `${r.currency} ${r.amount.toFixed(2)}` },
                                { label: "Reason", value: r.reason },
                              ],
                              onConfirm: () =>
                                handleActionPost({ action: "reject_refund", refundId: r.id }, r.id),
                            })
                          }
                        >
                          <XCircle size={12} /> Reject
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>
      )}

      {tab === "rag" && (
        <div className="workspace-grid">
          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile violet">
                <BookOpen size={18} />
              </div>
              <div>
                <h3>Add Grounding Document</h3>
                <p>Uploaded documents are indexed for RAG citations and automatically invalidate stale Redis cache answers.</p>
              </div>
            </div>
            <form className="ws-form-card" onSubmit={handleAddRagDoc}>
              <input
                placeholder="Document title"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                required
              />
              <div className="two-field-row">
                <select
                  className="ws-select"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as RagDocRow["category"])}
                >
                  <option value="custom">Custom SOP</option>
                  <option value="policy">Policy</option>
                  <option value="billing">Billing</option>
                  <option value="sop">Operations SOP</option>
                  <option value="security">Security</option>
                </select>
                <input
                  placeholder="Tags (comma-separated)"
                  value={docTags}
                  onChange={(e) => setDocTags(e.target.value)}
                />
              </div>
              <textarea
                className="ws-textarea"
                style={{ minHeight: 130 }}
                placeholder="Paste verified policy text that the AI must cite (no unverified assumptions)…"
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                required
              />
              <button type="submit" className="primary-button" disabled={busy === "rag"}>
                <Plus size={13} /> Index Document for RAG
              </button>
            </form>
          </article>

          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile">
                <BookOpen size={18} />
              </div>
              <div>
                <h3>Indexed Knowledge Base ({ragDocs.length})</h3>
                <p>The chatbot retrieves and cites these documents before answering policy or operational questions.</p>
              </div>
            </div>
            <ul className="ws-list rag-doc-list">
              {ragDocs.map((doc) => (
                <li key={doc.id} className="ws-item">
                  <div className="ws-item-head">
                    <b>{doc.title}</b>
                    <small>
                      {doc.builtIn ? "VERIFIED POLICY" : "CUSTOM"} · {doc.id}
                    </small>
                  </div>
                  <p>{doc.content.slice(0, 260)}{doc.content.length > 260 ? "…" : ""}</p>
                  {!doc.builtIn && (
                    <div className="ws-item-actions">
                      <button
                        type="button"
                        className="text-button danger-text"
                        disabled={busy === doc.id}
                        onClick={() => void handleDeleteRagDoc(doc.id)}
                      >
                        <Trash2 size={12} /> Remove doc
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </article>
        </div>
      )}

      {tab === "observability" && (
        <div className="workspace-page-stack">
          <div className="workspace-grid">
            <article className="panel">
              <div className="panel-heading workspace-hub-header">
                <div className="workspace-hub-title">
                  <div className="icon-tile violet">
                    <FlaskConical size={18} />
                  </div>
                  <div>
                    <h3>Pre-Deploy Evaluation Suite</h3>
                    <p>Tests all 8 layers: System Prompt, RAG grounding, MCP gates, RBAC, Guardrails, Cache, Router.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy === "evals"}
                  onClick={() => void handleRunEvals()}
                >
                  <RefreshCw size={13} /> {busy === "evals" ? "Testing…" : "Run Evals"}
                </button>
              </div>

              <div className="eval-controls-row">
                <label className="cache-toggle">
                  <input
                    type="checkbox"
                    checked={includeLivePing}
                    onChange={(e) => setIncludeLivePing(e.target.checked)}
                  />
                  <span>Include live Gemini model smoke test (gemini-3.5-flash-lite)</span>
                </label>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy === "cache"}
                  onClick={() => void handleClearCache()}
                >
                  <Zap size={12} /> Clear Redis AI Cache
                </button>
              </div>

              {!obs?.lastEvalRun ? (
                <div className="empty-state-box mt-form">
                  <FlaskConical size={18} />
                  <p>Run the evaluation suite to validate all 8 layers before deploying changes.</p>
                </div>
              ) : (
                <ul className="ws-list">
                  {obs.lastEvalRun.results.map((r) => (
                    <li key={r.id} className={`ws-item eval-row ${r.passed ? "pass" : "fail"}`}>
                      <div className="ws-item-head">
                        <b>
                          {r.passed ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                          {r.layer} — {r.name}
                        </b>
                        <small>{r.latencyMs}ms</small>
                      </div>
                      <p>{r.detail}</p>
                    </li>
                  ))}
                </ul>
              )}
            </article>

            <article className="panel">
              <div className="panel-heading">
                <div className="icon-tile green">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h3>MCP Tool Catalog &amp; Permissions</h3>
                  <p>Every tool enforces Bearer scope checks and human-approval gating on writes.</p>
                </div>
              </div>
              <ul className="ws-list">
                {(obs?.mcpTools ?? []).map((t) => (
                  <li key={t.name} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>{t.name}</b>
                      <small>
                        {t.requiredScope}
                        {t.approvalRequired ? " · APPROVAL" : ""}
                      </small>
                    </div>
                    <p>{t.description}</p>
                  </li>
                ))}
              </ul>
            </article>
          </div>

          <article className="panel">
            <div className="panel-heading workspace-hub-header">
              <div className="workspace-hub-title">
                <div className="icon-tile">
                  <Activity size={18} />
                </div>
                <div>
                  <h3>Live Request Traces (Observability + Cassandra)</h3>
                  <p>
                    Avg latency: {obs?.summary.avgLatencyMs ?? 0}ms · Total requests: {obs?.summary.totalRequests ?? 0}
                  </p>
                </div>
              </div>
              <button type="button" className="secondary-button" onClick={() => void refreshAll()}>
                <RefreshCw size={12} /> Refresh
              </button>
            </div>
            {!obs?.traces?.length ? (
              <div className="empty-state-box">
                <Cpu size={18} />
                <p>No chatbot traces recorded yet. Send a message in the Chatbot tab to inspect live traces.</p>
              </div>
            ) : (
              <div className="sheet-preview-table-wrap">
                <table className="sheet-preview-table trace-table">
                  <thead>
                    <tr>
                      <th>Trace</th>
                      <th>Tier / Model</th>
                      <th>Latency</th>
                      <th>Cache</th>
                      <th>Guardrail</th>
                      <th>RAG</th>
                      <th>Prompt Preview</th>
                    </tr>
                  </thead>
                  <tbody>
                    {obs.traces.map((tr) => (
                      <tr key={tr.traceId}>
                        <td>{tr.traceId}</td>
                        <td>
                          {tr.tier} · {tr.model}
                        </td>
                        <td>{tr.latencyMs}ms</td>
                        <td>{tr.cacheHit ? "HIT" : "MISS"}</td>
                        <td>
                          {tr.guardrailVerdict}
                          {tr.piiRedactedCount > 0 ? ` (${tr.piiRedactedCount})` : ""}
                        </td>
                        <td>{tr.ragDocIds.join(", ") || "—"}</td>
                        <td>{tr.promptPreview}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
