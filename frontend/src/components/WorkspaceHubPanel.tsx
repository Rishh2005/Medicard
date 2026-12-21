"use client";

import {
  Calendar,
  CheckSquare,
  ExternalLink,
  FileText,
  Mail,
  Pin,
  RefreshCw,
  Send,
  Sheet,
  Trash2,
  Video,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ConfirmActionRequest } from "./ConfirmActionModal";
import { safeExternalUrl } from "@/lib/safeUrl";

type TabId = "gmail" | "calendar" | "tasks" | "meet" | "sheets" | "docs";

interface GmailMessage {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  unread: boolean;
}

interface CalendarEvent {
  id: string;
  summary: string;
  description: string;
  location: string;
  htmlLink: string;
  hangoutLink: string;
  start: string;
  end: string;
}

interface TaskList {
  id: string;
  title: string;
}

interface GoogleTask {
  id: string;
  title: string;
  notes: string;
  status: "needsAction" | "completed";
  due: string;
  webViewLink: string;
}

interface DriveFileItem {
  id?: string;
  name?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

interface LoadedSpreadsheet {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: string[];
  activeSheet: string;
  values: string[][];
}

interface LoadedDocument {
  documentId: string;
  title: string;
  text: string;
  webViewLink: string;
}

export function WorkspaceHubPanel({
  workspaceToken,
  onAuthExpired,
  onRequestConfirm,
  onPinLink,
  selectedFacilityLabel,
}: {
  workspaceToken: string;
  onAuthExpired: () => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
  onPinLink: (link: {
    kind: "doc" | "sheet" | "calendar" | "meet" | "task" | "gmail";
    title: string;
    externalId: string;
    externalUrl: string;
  }) => Promise<void>;
  selectedFacilityLabel?: string;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("gmail");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [authError, setAuthError] = useState(false);

  // Gmail state
  const [gmailQuery, setGmailQuery] = useState("");
  const [messages, setMessages] = useState<GmailMessage[]>([]);
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");

  // Calendar state
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [eventTitle, setEventTitle] = useState("");
  const [eventStart, setEventStart] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [eventDurationMins, setEventDurationMins] = useState("30");
  const [eventLocation, setEventLocation] = useState("");
  const [eventIncludeMeet, setEventIncludeMeet] = useState(true);

  // Tasks state
  const [taskLists, setTaskLists] = useState<TaskList[]>([]);
  const [activeTaskListId, setActiveTaskListId] = useState("@default");
  const [tasks, setTasks] = useState<GoogleTask[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskNotes, setNewTaskNotes] = useState("");

  // Meet state
  const [createdSpaces, setCreatedSpaces] = useState<
    Array<{ name: string; meetingUri: string; meetingCode: string }>
  >([]);

  // Sheets state
  const [sheetFiles, setSheetFiles] = useState<DriveFileItem[]>([]);
  const [loadedSheet, setLoadedSheet] = useState<LoadedSpreadsheet | null>(null);
  const [newSheetTitle, setNewSheetTitle] = useState("");
  const [appendRowText, setAppendRowText] = useState("");

  // Docs state
  const [docFiles, setDocFiles] = useState<DriveFileItem[]>([]);
  const [loadedDoc, setLoadedDoc] = useState<LoadedDocument | null>(null);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocContent, setNewDocContent] = useState("");
  const [appendDocText, setAppendDocText] = useState("");

  const lastFacilityLabelRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (selectedFacilityLabel) {
      if (lastFacilityLabelRef.current !== selectedFacilityLabel) {
        lastFacilityLabelRef.current = selectedFacilityLabel;
        setEventLocation(selectedFacilityLabel);
      }
    } else {
      lastFacilityLabelRef.current = undefined;
    }
  }, [selectedFacilityLabel]);

  const workspaceFetch = useCallback(
    async <T,>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${workspaceToken}`);
      if (init.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      const res = await fetch(url, { ...init, headers, cache: "no-store" });
      if (res.status === 401) {
        setAuthError(true);
        throw new Error("Google Workspace session expired. Please sign in again.");
      }
      const data = (await res.json()) as T & { detail?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.detail || data.error || `Request failed (${res.status})`);
      }
      setAuthError(false);
      return data;
    },
    [workspaceToken]
  );

  const loadActiveTab = useCallback(
    async (tab = activeTab) => {
      if (!workspaceToken) return;
      setLoading(true);
      setError("");
      try {
        if (tab === "gmail") {
          const qs = gmailQuery.trim() ? `?q=${encodeURIComponent(gmailQuery.trim())}` : "";
          const data = await workspaceFetch<{ messages: GmailMessage[] }>(`/api/workspace/gmail${qs}`);
          setMessages(data.messages ?? []);
        } else if (tab === "calendar") {
          const data = await workspaceFetch<{ events: CalendarEvent[] }>("/api/workspace/calendar");
          setEvents(data.events ?? []);
        } else if (tab === "tasks") {
          const qs = activeTaskListId ? `?taskListId=${encodeURIComponent(activeTaskListId)}` : "";
          const data = await workspaceFetch<{
            taskLists: TaskList[];
            activeListId: string;
            tasks: GoogleTask[];
          }>(`/api/workspace/tasks${qs}`);
          setTaskLists(data.taskLists ?? []);
          setActiveTaskListId(data.activeListId || "@default");
          setTasks(data.tasks ?? []);
        } else if (tab === "sheets") {
          const data = await workspaceFetch<{ files: DriveFileItem[] }>("/api/workspace/sheets");
          setSheetFiles(data.files ?? []);
        } else if (tab === "docs") {
          const data = await workspaceFetch<{ files: DriveFileItem[] }>("/api/workspace/docs");
          setDocFiles(data.files ?? []);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load Workspace data.");
      } finally {
        setLoading(false);
      }
    },
    [activeTab, workspaceToken, gmailQuery, activeTaskListId, workspaceFetch]
  );

  useEffect(() => {
    if (activeTab !== "meet") {
      void loadActiveTab(activeTab);
    }
  }, [activeTab, loadActiveTab]);

  function handleSendEmail(event: FormEvent) {
    event.preventDefault();
    onRequestConfirm({
      title: "Send Gmail message",
      description: "Review recipient and content before sending email from your Google account.",
      confirmLabel: "Send email",
      details: [
        { label: "To", value: emailTo.trim() },
        { label: "Subject", value: emailSubject.trim() },
        { label: "Message", value: emailBody.trim().slice(0, 240) },
      ],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/gmail", {
          method: "POST",
          body: JSON.stringify({ to: emailTo, subject: emailSubject, body: emailBody }),
        });
        setEmailTo("");
        setEmailSubject("");
        setEmailBody("");
        await loadActiveTab("gmail");
      },
    });
  }

  function handleCreateEvent(event: FormEvent) {
    event.preventDefault();
    const start = new Date(eventStart);
    const mins = Math.max(15, Number.parseInt(eventDurationMins, 10) || 30);
    const end = new Date(start.getTime() + mins * 60000);
    onRequestConfirm({
      title: "Schedule Calendar event",
      description: "Create this event on your primary Google Calendar.",
      confirmLabel: "Create event",
      details: [
        { label: "Title", value: eventTitle.trim() },
        { label: "Start", value: start.toLocaleString() },
        { label: "Location", value: eventLocation.trim() || "None" },
        { label: "Google Meet", value: eventIncludeMeet ? "Attach Meet link" : "No" },
      ],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/calendar", {
          method: "POST",
          body: JSON.stringify({
            summary: eventTitle,
            startIso: start.toISOString(),
            endIso: end.toISOString(),
            location: eventLocation,
            createMeetLink: eventIncludeMeet,
          }),
        });
        setEventTitle("");
        await loadActiveTab("calendar");
      },
    });
  }

  function handleDeleteEvent(ev: CalendarEvent) {
    onRequestConfirm({
      title: "Delete Calendar event",
      description: "Permanently remove this event from your primary Google Calendar.",
      confirmLabel: "Delete event",
      destructive: true,
      details: [
        { label: "Event", value: ev.summary },
        { label: "Starts", value: ev.start ? new Date(ev.start).toLocaleString() : "Unknown" },
      ],
      onConfirm: async () => {
        await workspaceFetch(`/api/workspace/calendar?eventId=${encodeURIComponent(ev.id)}`, {
          method: "DELETE",
        });
        await loadActiveTab("calendar");
      },
    });
  }

  function handleCreateTask(event: FormEvent) {
    event.preventDefault();
    onRequestConfirm({
      title: "Create Google Task",
      description: "Add this follow-up item to your Google Tasks list.",
      confirmLabel: "Create task",
      details: [
        { label: "Title", value: newTaskTitle.trim() },
        { label: "Notes", value: newTaskNotes.trim() || "None" },
      ],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/tasks", {
          method: "POST",
          body: JSON.stringify({
            taskListId: activeTaskListId,
            title: newTaskTitle,
            notes: newTaskNotes,
          }),
        });
        setNewTaskTitle("");
        setNewTaskNotes("");
        await loadActiveTab("tasks");
      },
    });
  }

  function handleToggleTask(task: GoogleTask) {
    const nextStatus = task.status === "completed" ? "needsAction" : "completed";
    onRequestConfirm({
      title: nextStatus === "completed" ? "Mark task complete" : "Reopen Google Task",
      description: `Update task status in Google Tasks to '${nextStatus}'.`,
      confirmLabel: "Update task",
      details: [{ label: "Task", value: task.title }],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/tasks", {
          method: "PATCH",
          body: JSON.stringify({
            taskListId: activeTaskListId,
            taskId: task.id,
            status: nextStatus,
          }),
        });
        await loadActiveTab("tasks");
      },
    });
  }

  function handleDeleteTask(task: GoogleTask) {
    onRequestConfirm({
      title: "Delete Google Task",
      description: "Permanently remove this task from Google Tasks.",
      confirmLabel: "Delete task",
      destructive: true,
      details: [{ label: "Task", value: task.title }],
      onConfirm: async () => {
        await workspaceFetch(
          `/api/workspace/tasks?taskListId=${encodeURIComponent(activeTaskListId)}&taskId=${encodeURIComponent(task.id)}`,
          { method: "DELETE" }
        );
        await loadActiveTab("tasks");
      },
    });
  }

  function handleCreateMeet() {
    onRequestConfirm({
      title: "Create Google Meet space",
      description: "Provision a new instant Google Meet room under your Google account.",
      confirmLabel: "Create Meet room",
      details: [{ label: "Provider", value: "Google Meet v2 Spaces API" }],
      onConfirm: async () => {
        const res = await workspaceFetch<{
          space: { name: string; meetingUri: string; meetingCode: string };
        }>("/api/workspace/meet", { method: "POST" });
        if (res.space?.meetingUri) {
          setCreatedSpaces((prev) => [res.space, ...prev]);
        }
      },
    });
  }

  async function openSpreadsheet(spreadsheetId: string, sheetTitle?: string) {
    setLoading(true);
    setError("");
    try {
      const qs = sheetTitle
        ? `?spreadsheetId=${encodeURIComponent(spreadsheetId)}&sheet=${encodeURIComponent(sheetTitle)}`
        : `?spreadsheetId=${encodeURIComponent(spreadsheetId)}`;
      const res = await workspaceFetch<{ spreadsheet: LoadedSpreadsheet }>(`/api/workspace/sheets${qs}`);
      setLoadedSheet(res.spreadsheet);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load spreadsheet.");
    } finally {
      setLoading(false);
    }
  }

  function handleCreateSheet(event: FormEvent) {
    event.preventDefault();
    onRequestConfirm({
      title: "Create Google Sheet",
      description: "Create a new MediCard care coordination spreadsheet in Google Drive.",
      confirmLabel: "Create sheet",
      details: [{ label: "Title", value: newSheetTitle.trim() }],
      onConfirm: async () => {
        const created = await workspaceFetch<{
          spreadsheetId: string;
          title: string;
          spreadsheetUrl: string;
        }>("/api/workspace/sheets", {
          method: "POST",
          body: JSON.stringify({ action: "create", title: newSheetTitle }),
        });
        setNewSheetTitle("");
        await loadActiveTab("sheets");
        if (created.spreadsheetId) {
          await openSpreadsheet(created.spreadsheetId);
        }
      },
    });
  }

  function handleAppendSheetRow(event: FormEvent) {
    event.preventDefault();
    if (!loadedSheet) return;
    const cells = appendRowText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (cells.length === 0) return;

    onRequestConfirm({
      title: "Append row to Google Sheet",
      description: `Append a new row to tab '${loadedSheet.activeSheet}' in '${loadedSheet.title}'.`,
      confirmLabel: "Append row",
      details: [
        { label: "Spreadsheet", value: loadedSheet.title },
        { label: "Tab", value: loadedSheet.activeSheet },
        { label: "Row values", value: cells.join(" | ") },
      ],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/sheets", {
          method: "POST",
          body: JSON.stringify({
            action: "append",
            spreadsheetId: loadedSheet.spreadsheetId,
            sheetTitle: loadedSheet.activeSheet,
            values: cells,
          }),
        });
        setAppendRowText("");
        await openSpreadsheet(loadedSheet.spreadsheetId, loadedSheet.activeSheet);
      },
    });
  }

  async function openDoc(documentId: string) {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceFetch<{ document: LoadedDocument }>(
        `/api/workspace/docs?documentId=${encodeURIComponent(documentId)}`
      );
      setLoadedDoc(res.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load document.");
    } finally {
      setLoading(false);
    }
  }

  function handleCreateDoc(event: FormEvent) {
    event.preventDefault();
    onRequestConfirm({
      title: "Create Google Doc",
      description: "Create a new Google Doc in your Google Drive.",
      confirmLabel: "Create doc",
      details: [
        { label: "Title", value: newDocTitle.trim() },
        { label: "Initial content", value: newDocContent.trim().slice(0, 180) || "Blank" },
      ],
      onConfirm: async () => {
        const created = await workspaceFetch<{ documentId: string }>(
          "/api/workspace/docs",
          {
            method: "POST",
            body: JSON.stringify({
              action: "create",
              title: newDocTitle,
              content: newDocContent,
            }),
          }
        );
        setNewDocTitle("");
        setNewDocContent("");
        await loadActiveTab("docs");
        if (created.documentId) {
          await openDoc(created.documentId);
        }
      },
    });
  }

  function handleAppendDoc(event: FormEvent) {
    event.preventDefault();
    if (!loadedDoc || !appendDocText.trim()) return;
    onRequestConfirm({
      title: "Append text to Google Doc",
      description: `Append coordination note to '${loadedDoc.title}'.`,
      confirmLabel: "Append text",
      details: [
        { label: "Document", value: loadedDoc.title },
        { label: "Text", value: appendDocText.trim().slice(0, 220) },
      ],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/docs", {
          method: "POST",
          body: JSON.stringify({
            action: "append",
            documentId: loadedDoc.documentId,
            content: appendDocText,
          }),
        });
        setAppendDocText("");
        await openDoc(loadedDoc.documentId);
      },
    });
  }

  const tabs: Array<{ id: TabId; label: string; icon: JSX.Element }> = [
    { id: "gmail", label: "Gmail", icon: <Mail size={14} /> },
    { id: "calendar", label: "Calendar", icon: <Calendar size={14} /> },
    { id: "tasks", label: "Tasks", icon: <CheckSquare size={14} /> },
    { id: "meet", label: "Meet", icon: <Video size={14} /> },
    { id: "sheets", label: "Sheets", icon: <Sheet size={14} /> },
    { id: "docs", label: "Docs", icon: <FileText size={14} /> },
  ];

  return (
    <article className="panel full-span-panel" id="workspace-hub">
      <div className="panel-heading workspace-hub-header">
        <div className="workspace-hub-title">
          <div className="icon-tile">
            <Mail size={18} />
          </div>
          <div>
            <h3>Google Workspace Hub</h3>
            <p>
              Live Gmail, Calendar, Tasks, Meet, Sheets, and Docs connected to your signed-in account. All writes require confirmation.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadActiveTab(activeTab)}
          disabled={loading}
        >
          <RefreshCw size={13} />
          Refresh
        </button>
      </div>

      <div className="tab-strip" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab-pill ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="error-banner workspace-error" role="alert">
          <span>{error}</span>
          {authError ? (
            <button type="button" className="secondary-button" onClick={onAuthExpired}>
              Re-authenticate Google
            </button>
          ) : (
            <button
              type="button"
              className="secondary-button"
              onClick={() => void loadActiveTab(activeTab)}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {loading && (
        <div className="skeleton-stack" aria-busy="true">
          <div className="skeleton-line" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      )}

      {!loading && activeTab === "gmail" && (
        <div className="workspace-two-col">
          <div>
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void loadActiveTab("gmail");
              }}
            >
              <input
                placeholder="Filter Gmail (e.g., from:clinic or referral)"
                value={gmailQuery}
                onChange={(e) => setGmailQuery(e.target.value)}
              />
              <button type="submit" className="secondary-button">
                Search
              </button>
            </form>
            {messages.length === 0 ? (
              <div className="empty-state-box">
                <Mail size={16} />
                <p>No matching messages found in Gmail.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {messages.map((msg) => (
                  <li key={msg.id} className="ws-item">
                    <div className="ws-item-head">
                      <b>{msg.subject}</b>
                      <small>{msg.from}</small>
                    </div>
                    <p>{msg.snippet}</p>
                    <div className="ws-item-actions">
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          void onPinLink({
                            kind: "gmail",
                            title: msg.subject,
                            externalId: msg.id,
                            externalUrl: `https://mail.google.com/mail/u/0/#inbox/${msg.id}`,
                          })
                        }
                      >
                        <Pin size={12} /> Pin
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form className="ws-form-card" onSubmit={handleSendEmail}>
            <h4>Compose &amp; Send Email</h4>
            <label className="field-label" htmlFor="gmail-to">
              Recipient
            </label>
            <input
              id="gmail-to"
              type="email"
              required
              placeholder="colleague@clinic.org"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
            />
            <label className="field-label" htmlFor="gmail-subject">
              Subject
            </label>
            <input
              id="gmail-subject"
              required
              placeholder="Care coordination follow-up"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
            />
            <label className="field-label" htmlFor="gmail-body">
              Message body
            </label>
            <textarea
              id="gmail-body"
              className="ws-textarea"
              required
              placeholder="Write administrative coordination note (avoid raw patient PII)…"
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
            />
            <button type="submit" className="primary-button route-button">
              <Send size={14} /> Review &amp; Send
            </button>
          </form>
        </div>
      )}

      {!loading && activeTab === "calendar" && (
        <div className="workspace-two-col">
          <div>
            {events.length === 0 ? (
              <div className="empty-state-box">
                <Calendar size={16} />
                <p>No upcoming events on your primary Google Calendar.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {events.map((ev) => (
                  <li key={ev.id} className="ws-item">
                    <div className="ws-item-head">
                      <b>{ev.summary}</b>
                      <small>{ev.start ? new Date(ev.start).toLocaleString() : "All day"}</small>
                    </div>
                    {ev.location && <p>{ev.location}</p>}
                    <div className="ws-item-actions">
                      {safeExternalUrl(ev.hangoutLink) && (
                        <a
                          href={safeExternalUrl(ev.hangoutLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="secondary-button"
                        >
                          <Video size={12} /> Join Meet
                        </a>
                      )}
                      {safeExternalUrl(ev.htmlLink) && (
                        <a
                          href={safeExternalUrl(ev.htmlLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-button"
                        >
                          <ExternalLink size={12} /> Open
                        </a>
                      )}
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          void onPinLink({
                            kind: "calendar",
                            title: ev.summary,
                            externalId: ev.id,
                            externalUrl: ev.htmlLink || "https://calendar.google.com",
                          })
                        }
                      >
                        <Pin size={12} /> Pin
                      </button>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => handleDeleteEvent(ev)}
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form className="ws-form-card" onSubmit={handleCreateEvent}>
            <h4>Schedule Care Review Event</h4>
            <label className="field-label" htmlFor="cal-title">
              Event title
            </label>
            <input
              id="cal-title"
              required
              placeholder="Care team sync"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
            />
            <label className="field-label" htmlFor="cal-start">
              Start time
            </label>
            <input
              id="cal-start"
              type="datetime-local"
              required
              value={eventStart}
              onChange={(e) => setEventStart(e.target.value)}
            />
            <label className="field-label" htmlFor="cal-duration">
              Duration (minutes)
            </label>
            <input
              id="cal-duration"
              type="number"
              min={15}
              max={240}
              value={eventDurationMins}
              onChange={(e) => setEventDurationMins(e.target.value)}
            />
            <label className="field-label" htmlFor="cal-location">
              Location (optional)
            </label>
            <input
              id="cal-location"
              placeholder="Clinic or conference link"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
            />
            <label className="check-row">
              <input
                type="checkbox"
                checked={eventIncludeMeet}
                onChange={(e) => setEventIncludeMeet(e.target.checked)}
              />
              <span>
                <b>Attach Google Meet video conference</b>
                <small>Creates a live Meet room on this event.</small>
              </span>
            </label>
            <button type="submit" className="primary-button route-button">
              <Calendar size={14} /> Review &amp; Schedule
            </button>
          </form>
        </div>
      )}

      {!loading && activeTab === "tasks" && (
        <div className="workspace-two-col">
          <div>
            {taskLists.length > 0 && (
              <div className="chip-row">
                {taskLists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    className={`filter-chip ${activeTaskListId === list.id ? "active" : ""}`}
                    onClick={() => setActiveTaskListId(list.id)}
                  >
                    {list.title}
                  </button>
                ))}
              </div>
            )}
            {tasks.length === 0 ? (
              <div className="empty-state-box">
                <CheckSquare size={16} />
                <p>No tasks found in this Google Tasks list.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {tasks.map((task) => (
                  <li key={task.id} className="ws-item">
                    <div className="ws-item-head">
                      <b className={task.status === "completed" ? "line-through opacity-60" : ""}>
                        {task.title}
                      </b>
                      <small>{task.status === "completed" ? "Completed" : "Open"}</small>
                    </div>
                    {task.notes && <p>{task.notes}</p>}
                    <div className="ws-item-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleToggleTask(task)}
                      >
                        {task.status === "completed" ? "Reopen" : "Complete"}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          void onPinLink({
                            kind: "task",
                            title: task.title,
                            externalId: task.id,
                            externalUrl: task.webViewLink || "https://tasks.google.com/",
                          })
                        }
                      >
                        <Pin size={12} /> Pin
                      </button>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => handleDeleteTask(task)}
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form className="ws-form-card" onSubmit={handleCreateTask}>
            <h4>Add Follow-Up Task</h4>
            <label className="field-label" htmlFor="task-title">
              Task title
            </label>
            <input
              id="task-title"
              required
              placeholder="Verify specialist referral packet"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
            />
            <label className="field-label" htmlFor="task-notes">
              Notes (optional)
            </label>
            <textarea
              id="task-notes"
              className="ws-textarea"
              placeholder="Operational reminder without patient PII…"
              value={newTaskNotes}
              onChange={(e) => setNewTaskNotes(e.target.value)}
            />
            <button type="submit" className="primary-button route-button">
              <CheckSquare size={14} /> Review &amp; Create Task
            </button>
          </form>
        </div>
      )}

      {!loading && activeTab === "meet" && (
        <div className="workspace-two-col">
          <div className="ws-form-card">
            <h4>Instant Google Meet Space</h4>
            <p className="muted">
              Create an on-demand Google Meet video conference room for clinician review or care team huddle.
            </p>
            <button type="button" className="primary-button route-button" onClick={handleCreateMeet}>
              <Video size={14} /> Create Meet Room
            </button>
          </div>
          <div>
            {createdSpaces.length === 0 ? (
              <div className="empty-state-box">
                <Video size={16} />
                <p>No Meet spaces created in this session yet.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {createdSpaces.map((sp) => (
                  <li key={sp.name} className="ws-item">
                    <div className="ws-item-head">
                      <b>Meet Code: {sp.meetingCode || sp.name}</b>
                      <small>{sp.meetingUri}</small>
                    </div>
                    <div className="ws-item-actions">
                      {safeExternalUrl(sp.meetingUri) && (
                        <a
                          href={safeExternalUrl(sp.meetingUri)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="primary-button"
                        >
                          <ExternalLink size={12} /> Join Meet
                        </a>
                      )}
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() =>
                          void onPinLink({
                            kind: "meet",
                            title: `Meet ${sp.meetingCode || "Room"}`,
                            externalId: sp.name,
                            externalUrl: sp.meetingUri,
                          })
                        }
                      >
                        <Pin size={12} /> Pin Room
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {!loading && activeTab === "sheets" && (
        <div className="workspace-two-col">
          <div>
            {sheetFiles.length === 0 ? (
              <div className="empty-state-box">
                <Sheet size={16} />
                <p>No Google Sheets found in Drive.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {sheetFiles.map((file) => (
                  <li key={file.id} className="ws-item">
                    <div className="ws-item-head">
                      <b>{file.name || "Untitled Sheet"}</b>
                      <small>
                        {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : ""}
                      </small>
                    </div>
                    <div className="ws-item-actions">
                      {file.id && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void openSpreadsheet(file.id!)}
                        >
                          Inspect tabs &amp; rows
                        </button>
                      )}
                      {file.id && file.webViewLink && (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            void onPinLink({
                              kind: "sheet",
                              title: file.name || "Spreadsheet",
                              externalId: file.id!,
                              externalUrl: file.webViewLink!,
                            })
                          }
                        >
                          <Pin size={12} /> Pin
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form className="ws-form-card mt-form" onSubmit={handleCreateSheet}>
              <h4>Create Care Tracker Sheet</h4>
              <div className="inline-form">
                <input
                  required
                  placeholder="Sheet title (e.g., MediCard Queue Log)"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                />
                <button type="submit" className="primary-button">
                  Create
                </button>
              </div>
            </form>
          </div>

          <div className="ws-form-card">
            {!loadedSheet ? (
              <div className="empty-state-box">
                <Sheet size={16} />
                <p>Select a spreadsheet to read its tabs dynamically and append operational rows.</p>
              </div>
            ) : (
              <div>
                <div className="ws-item-head">
                  <b>{loadedSheet.title}</b>
                  {safeExternalUrl(loadedSheet.spreadsheetUrl) && (
                    <a
                      href={safeExternalUrl(loadedSheet.spreadsheetUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-button"
                    >
                      <ExternalLink size={12} /> Open in Sheets
                    </a>
                  )}
                </div>
                <div className="chip-row">
                  {loadedSheet.sheets.map((tabName) => (
                    <button
                      key={tabName}
                      type="button"
                      className={`filter-chip ${loadedSheet.activeSheet === tabName ? "active" : ""}`}
                      onClick={() => void openSpreadsheet(loadedSheet.spreadsheetId, tabName)}
                    >
                      {tabName}
                    </button>
                  ))}
                </div>
                <div className="sheet-preview-table-wrap">
                  <table className="sheet-preview-table">
                    <tbody>
                      {loadedSheet.values.slice(0, 8).map((row, idx) => (
                        <tr key={idx}>
                          {row.map((cell, cellIdx) => (
                            <td key={cellIdx}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {loadedSheet.values.length === 0 && <p className="muted">This tab is currently empty.</p>}
                </div>
                <form className="mt-form" onSubmit={handleAppendSheetRow}>
                  <label className="field-label" htmlFor="append-sheet-row">
                    Append row (comma-separated cells)
                  </label>
                  <div className="inline-form">
                    <input
                      id="append-sheet-row"
                      placeholder="2026-12-15, Urgent Queue, Bay Clinic, Reviewed"
                      value={appendRowText}
                      onChange={(e) => setAppendRowText(e.target.value)}
                    />
                    <button type="submit" className="primary-button">
                      Append
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && activeTab === "docs" && (
        <div className="workspace-two-col">
          <div>
            {docFiles.length === 0 ? (
              <div className="empty-state-box">
                <FileText size={16} />
                <p>No Google Docs found in Drive.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {docFiles.map((file) => (
                  <li key={file.id} className="ws-item">
                    <div className="ws-item-head">
                      <b>{file.name || "Untitled Document"}</b>
                      <small>
                        {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : ""}
                      </small>
                    </div>
                    <div className="ws-item-actions">
                      {file.id && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void openDoc(file.id!)}
                        >
                          Read doc
                        </button>
                      )}
                      {file.id && file.webViewLink && (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            void onPinLink({
                              kind: "doc",
                              title: file.name || "Document",
                              externalId: file.id!,
                              externalUrl: file.webViewLink!,
                            })
                          }
                        >
                          <Pin size={12} /> Pin
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form className="ws-form-card mt-form" onSubmit={handleCreateDoc}>
              <h4>Create Coordination Google Doc</h4>
              <label className="field-label" htmlFor="new-doc-title">
                Title
              </label>
              <input
                id="new-doc-title"
                required
                placeholder="Care Coordination Summary"
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
              />
              <label className="field-label" htmlFor="new-doc-content">
                Initial content
              </label>
              <textarea
                id="new-doc-content"
                className="ws-textarea"
                placeholder="Enter summary notes…"
                value={newDocContent}
                onChange={(e) => setNewDocContent(e.target.value)}
              />
              <button type="submit" className="primary-button route-button">
                Review &amp; Create Doc
              </button>
            </form>
          </div>

          <div className="ws-form-card">
            {!loadedDoc ? (
              <div className="empty-state-box">
                <FileText size={16} />
                <p>Select a Google Doc to view its text and append updates.</p>
              </div>
            ) : (
              <div>
                <div className="ws-item-head">
                  <b>{loadedDoc.title}</b>
                  {safeExternalUrl(loadedDoc.webViewLink) && (
                    <a
                      href={safeExternalUrl(loadedDoc.webViewLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-button"
                    >
                      <ExternalLink size={12} /> Open in Docs
                    </a>
                  )}
                </div>
                <pre className="doc-preview-box">{loadedDoc.text || "(Empty document)"}</pre>
                <form className="mt-form" onSubmit={handleAppendDoc}>
                  <label className="field-label" htmlFor="append-doc-note">
                    Append paragraph
                  </label>
                  <textarea
                    id="append-doc-note"
                    className="ws-textarea"
                    placeholder="Add clinician coordination update…"
                    value={appendDocText}
                    onChange={(e) => setAppendDocText(e.target.value)}
                  />
                  <button type="submit" className="primary-button route-button">
                    Review &amp; Append
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
