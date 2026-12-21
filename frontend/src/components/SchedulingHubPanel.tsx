"use client";

import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  Bot,
  CalendarClock,
  CheckSquare,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Navigation,
  Pin as PinIcon,
  Plus,
  RefreshCw,
  Send,
  Sheet,
  Trash2,
  Video,
  Wrench,
} from "lucide-react";
import { safeExternalUrl } from "@/lib/safeUrl";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { SelectedFacility } from "./CareNetworkMapPanel";
import { useMediCard } from "./MediCardProvider";
import { dispatchGmpQuotaIfApplicable } from "./QuotaBanner";

interface CalendarAttendee {
  email: string;
  responseStatus: string;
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
  attendees?: CalendarAttendee[];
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
  webViewLink?: string;
}

interface ProposedWorkspaceAction {
  actionType:
    | "send_email"
    | "create_calendar_event"
    | "create_task"
    | "create_doc"
    | "append_doc"
    | "create_sheet"
    | "append_sheet_row"
    | "create_meet_space";
  summary: string;
  payload: Record<string, unknown>;
}

interface MapsPolyline {
  setMap: (m: unknown) => void;
  setOptions: (opts: Record<string, unknown>) => void;
}

function FacilityRoutePreviewInner({ facility }: { facility: SelectedFacility }) {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const placesLib = useMapsLibrary("places");

  const [originQuery, setOriginQuery] = useState("San Francisco City Hall");
  const [routeStats, setRouteStats] = useState<{ distanceKm: string; durationMins: number } | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [routeError, setRouteError] = useState("");
  const polylinesRef = useRef<MapsPolyline[]>([]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  const calculateTravel = useCallback(async () => {
    if (!routesLib || !placesLib || !map) return;
    setCalculating(true);
    setRouteError("");
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    try {
      const { Place } = placesLib as unknown as {
        Place: {
          searchByText: (req: {
            textQuery: string;
            fields: string[];
            maxResultCount: number;
          }) => Promise<{ places?: Array<{ location?: { lat: () => number; lng: () => number } | null }> }>;
        };
      };

      const { Route } = routesLib as unknown as {
        Route: {
          computeRoutes: (req: {
            origin: { lat: number; lng: number };
            destination: { lat: number; lng: number };
            travelMode: string;
            fields: string[];
          }) => Promise<{
            routes?: Array<{
              distanceMeters?: number;
              durationMillis?: number;
              viewport?: unknown;
              createPolylines: () => MapsPolyline[];
            }>;
          }>;
        };
      };

      let originPt = { lat: 37.7793, lng: -122.4193 };
      if (originQuery.trim()) {
        const originRes = await Place.searchByText({
          textQuery: originQuery.trim(),
          fields: ["location"],
          maxResultCount: 1,
        });
        const loc = originRes.places?.[0]?.location;
        if (loc) {
          originPt = { lat: loc.lat(), lng: loc.lng() };
        }
      }

      const { routes } = await Route.computeRoutes({
        origin: originPt,
        destination: facility.location,
        travelMode: "DRIVING",
        fields: ["path", "distanceMeters", "durationMillis", "viewport"],
      });

      const primary = routes?.[0];
      if (!primary) {
        setRouteError("No driving route returned for that origin.");
        return;
      }

      const lines = primary.createPolylines();
      lines.forEach((line) => {
        line.setOptions({ strokeColor: "#5ac7ff", strokeWeight: 5 });
        line.setMap(map);
      });
      polylinesRef.current = lines;

      if (primary.viewport) {
        (map as unknown as { fitBounds?: (b: unknown) => void }).fitBounds?.(primary.viewport);
      }

      setRouteStats({
        distanceKm: ((primary.distanceMeters ?? 0) / 1000).toFixed(1),
        durationMins: Math.max(1, Math.round((primary.durationMillis ?? 0) / 60000)),
      });
    } catch (err: unknown) {
      dispatchGmpQuotaIfApplicable(err);
      setRouteError("Unable to compute travel buffer.");
    } finally {
      setCalculating(false);
    }
  }, [routesLib, placesLib, map, originQuery, facility.location]);

  return (
    <div className="schedule-map-preview">
      <div className="inline-form">
        <input
          placeholder="Departure area or clinic address…"
          value={originQuery}
          onChange={(e) => setOriginQuery(e.target.value)}
        />
        <button
          type="button"
          className="secondary-button"
          onClick={() => void calculateTravel()}
          disabled={calculating || !routesLib || !placesLib}
        >
          <Navigation size={13} />
          {calculating ? "Estimating…" : "Estimate travel"}
        </button>
      </div>
      {routeError && <small className="danger-text">{routeError}</small>}
      {routeStats && (
        <div className="selected-facility-pill">
          <span>
            Travel buffer to {facility.name}: <b>{routeStats.distanceKm} km</b> · approx.{" "}
            <b>{routeStats.durationMins} min</b> drive
          </span>
        </div>
      )}
      <div className="schedule-mini-map">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
          defaultCenter={facility.location}
          defaultZoom={12}
          gestureHandling="cooperative"
          style={{ width: "100%", height: "210px" }}
        >
          <AdvancedMarker position={facility.location} title={facility.name}>
            <Pin background="#10b981" borderColor="#d1fae5" glyphColor="#052e16" />
          </AdvancedMarker>
        </GoogleMap>
      </div>
    </div>
  );
}

export function SchedulingHubPanel() {
  const {
    mapsApiKey,
    workspaceToken,
    workflows,
    selectedFacility,
    setSelectedFacility,
    activeRoute,
    workspaceFetch,
    requestConfirm,
    pinLink,
    reconnectGoogle,
    handleWorkspaceAuthExpired,
    setGlobalError,
  } = useMediCard();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [taskLists, setTaskLists] = useState<TaskList[]>([]);
  const [activeTaskListId, setActiveTaskListId] = useState("@default");
  const [tasks, setTasks] = useState<GoogleTask[]>([]);
  const [sheetFiles, setSheetFiles] = useState<DriveFileItem[]>([]);
  const [createdSpaces, setCreatedSpaces] = useState<
    Array<{ name: string; meetingUri: string; meetingCode: string }>
  >([]);

  // Coordinated scheduler composer state
  const [title, setTitle] = useState("");
  const [startLocal, setStartLocal] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [durationMins, setDurationMins] = useState("30");
  const [location, setLocation] = useState("");
  const [linkedWorkflowId, setLinkedWorkflowId] = useState("");
  const [attendeesInput, setAttendeesInput] = useState("");
  const [notes, setNotes] = useState("");

  // Multi-integration checkboxes
  const [includeMeet, setIncludeMeet] = useState(true);
  const [createPrepTask, setCreatePrepTask] = useState(true);
  const [prepTaskTitle, setPrepTaskTitle] = useState("");
  const [sendEmailNotice, setSendEmailNotice] = useState(false);
  const [emailRecipient, setEmailRecipient] = useState("");
  const [logToSheet, setLogToSheet] = useState(false);
  const [selectedSheetId, setSelectedSheetId] = useState("");
  const [createBriefDoc, setCreateBriefDoc] = useState(false);

  // Quick Task add
  const [quickTaskTitle, setQuickTaskTitle] = useState("");
  const [quickTaskNotes, setQuickTaskNotes] = useState("");

  // Reschedule inline state
  const [rescheduleTarget, setRescheduleTarget] = useState<CalendarEvent | null>(null);
  const [rescheduleStart, setRescheduleStart] = useState("");

  // AI Scheduling Assistant quick bar
  const [aiQuery, setAiQuery] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiReply, setAiReply] = useState("");
  const [aiToolsUsed, setAiToolsUsed] = useState<Array<{ name: string; status: string }>>([]);
  const [aiProposals, setAiProposals] = useState<ProposedWorkspaceAction[]>([]);
  const [aiExecuted, setAiExecuted] = useState<number[]>([]);

  const [executionLog, setExecutionLog] = useState<string[]>([]);
  const lastFacilityIdRef = useRef<string | null>(null);
  const lastRouteKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (selectedFacility) {
      if (lastFacilityIdRef.current !== selectedFacility.id) {
        lastFacilityIdRef.current = selectedFacility.id;
        setLocation(`${selectedFacility.name}, ${selectedFacility.address}`);
        setTitle((prev) => (prev.trim() ? prev : `Care coordination: ${selectedFacility.name}`));
      }
    } else {
      lastFacilityIdRef.current = null;
    }
  }, [selectedFacility]);

  useEffect(() => {
    if (activeRoute) {
      const routeKey = `${activeRoute.priority}:${activeRoute.route}`;
      if (lastRouteKeyRef.current !== routeKey) {
        lastRouteKeyRef.current = routeKey;
        setTitle((prev) => (prev.trim() ? prev : `${activeRoute.priority.toUpperCase()} review follow-up`));
      }
    } else {
      lastRouteKeyRef.current = null;
    }
  }, [activeRoute]);

  const loadSchedulingData = useCallback(async () => {
    if (!workspaceToken) return;
    setLoading(true);
    setError("");
    try {
      const qs = activeTaskListId ? `?taskListId=${encodeURIComponent(activeTaskListId)}` : "";
      const [calRes, taskRes, sheetRes] = await Promise.all([
        workspaceFetch<{ events: CalendarEvent[] }>("/api/workspace/calendar?maxResults=25"),
        workspaceFetch<{ taskLists: TaskList[]; activeListId: string; tasks: GoogleTask[] }>(
          `/api/workspace/tasks${qs}`
        ),
        workspaceFetch<{ files: DriveFileItem[] }>("/api/workspace/sheets"),
      ]);
      setEvents(calRes.events ?? []);
      setTaskLists(taskRes.taskLists ?? []);
      setActiveTaskListId(taskRes.activeListId || "@default");
      setTasks(taskRes.tasks ?? []);
      const sheets = sheetRes.files ?? [];
      setSheetFiles(sheets);
      if (sheets[0]?.id && !selectedSheetId) {
        setSelectedSheetId(sheets[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load scheduling data.");
    } finally {
      setLoading(false);
    }
  }, [workspaceToken, activeTaskListId, selectedSheetId, workspaceFetch]);

  useEffect(() => {
    if (workspaceToken) {
      void loadSchedulingData();
    }
  }, [workspaceToken, loadSchedulingData]);

  function handleScheduleSubmit(event: FormEvent) {
    event.preventDefault();
    const start = new Date(startLocal);
    if (Number.isNaN(start.getTime())) {
      setError("Please select a valid date and start time.");
      return;
    }
    const mins = Math.max(15, Number.parseInt(durationMins, 10) || 30);
    const end = new Date(start.getTime() + mins * 60000);
    const attendeeList = attendeesInput
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

    const effectiveEmailTo = emailRecipient.trim() || attendeeList[0] || "";
    const linkedWf = workflows.find((w) => w.id === linkedWorkflowId);
    const summaryTitle = title.trim();
    const resolvedTaskTitle = prepTaskTitle.trim() || `Prep: ${summaryTitle}`;

    const details: Array<{ label: string; value: string }> = [
      { label: "Calendar Event", value: `${summaryTitle} (${start.toLocaleString()}, ${mins}m)` },
      { label: "Location", value: location.trim() || "Remote / Unspecified" },
      { label: "Google Meet", value: includeMeet ? "Auto-generate Meet link" : "Disabled" },
    ];
    if (attendeeList.length > 0) {
      details.push({ label: "Invitees", value: attendeeList.join(", ") });
    }
    if (linkedWf) {
      details.push({ label: "Care Workflow", value: `${linkedWf.title} (${linkedWf.priority})` });
    }
    if (createPrepTask) {
      details.push({ label: "Google Task", value: resolvedTaskTitle });
    }
    if (sendEmailNotice && effectiveEmailTo) {
      details.push({ label: "Gmail Notice", value: `Send confirmation to ${effectiveEmailTo}` });
    }
    if (logToSheet && selectedSheetId) {
      const sheetName = sheetFiles.find((s) => s.id === selectedSheetId)?.name || selectedSheetId;
      details.push({ label: "Google Sheet", value: `Append schedule row to "${sheetName}"` });
    }
    if (createBriefDoc) {
      details.push({ label: "Google Doc", value: `Create brief "Brief: ${summaryTitle}"` });
    }

    requestConfirm({
      title: "Confirm Coordinated Schedule",
      description:
        "Review all connected Workspace actions that will execute together for this scheduled session.",
      confirmLabel: "Schedule & Sync All",
      details,
      onConfirm: async () => {
        const log: string[] = [];
        const descLines = [
          notes.trim(),
          linkedWf ? `MediCard Workflow: ${linkedWf.title} [${linkedWf.priority}]` : "",
          activeRoute ? `Routing Queue: ${activeRoute.route}` : "",
        ].filter(Boolean);

        // 1. Create Calendar Event (+ optional Meet link)
        const calCreated = await workspaceFetch<{
          event: { id: string; summary: string; htmlLink: string; hangoutLink: string; start: string };
        }>("/api/workspace/calendar", {
          method: "POST",
          body: JSON.stringify({
            summary: summaryTitle,
            description: descLines.join("\n"),
            location: location.trim(),
            startIso: start.toISOString(),
            endIso: end.toISOString(),
            createMeetLink: includeMeet,
            attendees: attendeeList,
          }),
        });
        log.push(`Calendar event scheduled (${start.toLocaleString()})`);

        if (calCreated.event?.id) {
          await pinLink({
            kind: calCreated.event.hangoutLink ? "meet" : "calendar",
            title: calCreated.event.summary,
            externalId: calCreated.event.id,
            externalUrl:
              calCreated.event.hangoutLink || calCreated.event.htmlLink || "https://calendar.google.com",
            workflowId: linkedWf?.id,
          });
        }

        // 2. Create Google Task if checked
        if (createPrepTask) {
          await workspaceFetch("/api/workspace/tasks", {
            method: "POST",
            body: JSON.stringify({
              taskListId: activeTaskListId,
              title: resolvedTaskTitle,
              notes: `Scheduled session: ${summaryTitle}\nLocation: ${location.trim() || "TBD"}`,
              dueIso: start.toISOString(),
            }),
          });
          log.push(`Google Task created: "${resolvedTaskTitle}"`);
        }

        // 3. Create Google Doc brief if checked
        let briefUrl = "";
        if (createBriefDoc) {
          const docContent = [
            `MediCard Scheduled Care Coordination Brief`,
            `Title: ${summaryTitle}`,
            `When: ${start.toLocaleString()} (${mins} mins)`,
            `Location: ${location.trim() || "Remote"}`,
            calCreated.event?.hangoutLink ? `Google Meet: ${calCreated.event.hangoutLink}` : "",
            linkedWf ? `Linked Care Workflow: ${linkedWf.title} (${linkedWf.priority})` : "",
            notes.trim() ? `\nCoordination Notes:\n${notes.trim()}` : "",
          ]
            .filter(Boolean)
            .join("\n");

          const docCreated = await workspaceFetch<{ documentId: string; webViewLink: string }>(
            "/api/workspace/docs",
            {
              method: "POST",
              body: JSON.stringify({
                action: "create",
                title: `Brief: ${summaryTitle}`,
                content: docContent,
              }),
            }
          );
          briefUrl = docCreated.webViewLink || "";
          log.push(`Google Doc created: "Brief: ${summaryTitle}"`);
          if (docCreated.documentId) {
            await pinLink({
              kind: "doc",
              title: `Brief: ${summaryTitle}`,
              externalId: docCreated.documentId,
              externalUrl: briefUrl || `https://docs.google.com/document/d/${docCreated.documentId}/edit`,
              workflowId: linkedWf?.id,
            });
          }
        }

        // 4. Append row to Google Sheet if checked
        if (logToSheet && selectedSheetId) {
          await workspaceFetch("/api/workspace/sheets", {
            method: "POST",
            body: JSON.stringify({
              action: "append",
              spreadsheetId: selectedSheetId,
              values: [
                start.toISOString(),
                summaryTitle,
                linkedWf?.priority || activeRoute?.priority || "routine",
                location.trim() || "Remote",
                calCreated.event?.hangoutLink || calCreated.event?.htmlLink || "Scheduled",
              ],
            }),
          });
          log.push("Appended schedule entry to Google Sheet");
        }

        // 5. Send Gmail coordination summary if checked
        if (sendEmailNotice && effectiveEmailTo) {
          const emailLines = [
            `Care coordination session scheduled via MediCard:`,
            ``,
            `Session: ${summaryTitle}`,
            `Time: ${start.toLocaleString()} (${mins} minutes)`,
            `Location: ${location.trim() || "Remote"}`,
            calCreated.event?.hangoutLink ? `Google Meet: ${calCreated.event.hangoutLink}` : "",
            briefUrl ? `Briefing Doc: ${briefUrl}` : "",
            notes.trim() ? `Notes: ${notes.trim()}` : "",
          ].filter((l) => l !== undefined);

          await workspaceFetch("/api/workspace/gmail", {
            method: "POST",
            body: JSON.stringify({
              to: effectiveEmailTo,
              subject: `Scheduled: ${summaryTitle}`,
              body: emailLines.join("\n"),
            }),
          });
          log.push(`Sent Gmail coordination notice to ${effectiveEmailTo}`);
        }

        setExecutionLog(log);
        setTitle("");
        setNotes("");
        setPrepTaskTitle("");
        await loadSchedulingData();
      },
    });
  }

  function handleRescheduleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!rescheduleTarget || !rescheduleStart) return;
    const newStart = new Date(rescheduleStart);
    if (Number.isNaN(newStart.getTime())) return;
    const oldStart = rescheduleTarget.start ? new Date(rescheduleTarget.start) : null;
    const oldEnd = rescheduleTarget.end ? new Date(rescheduleTarget.end) : null;
    const durMs =
      oldStart && oldEnd && !Number.isNaN(oldStart.getTime()) && !Number.isNaN(oldEnd.getTime())
        ? Math.max(15 * 60000, oldEnd.getTime() - oldStart.getTime())
        : 30 * 60000;
    const newEnd = new Date(newStart.getTime() + durMs);

    const target = rescheduleTarget;
    requestConfirm({
      title: "Reschedule Calendar Event",
      description: `Move "${target.summary}" to the updated time on Google Calendar.`,
      confirmLabel: "Reschedule",
      details: [
        { label: "Event", value: target.summary },
        { label: "New Start", value: newStart.toLocaleString() },
        { label: "New End", value: newEnd.toLocaleString() },
      ],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/calendar", {
          method: "PATCH",
          body: JSON.stringify({
            eventId: target.id,
            startIso: newStart.toISOString(),
            endIso: newEnd.toISOString(),
          }),
        });
        setRescheduleTarget(null);
        await loadSchedulingData();
      },
    });
  }

  function handleDeleteEvent(ev: CalendarEvent) {
    requestConfirm({
      title: "Cancel Calendar Event",
      description: "Permanently delete this event from your primary Google Calendar.",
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
        await loadSchedulingData();
      },
    });
  }

  function handleCreateQuickTask(event: FormEvent) {
    event.preventDefault();
    if (!quickTaskTitle.trim()) return;
    requestConfirm({
      title: "Add Scheduling Task",
      description: "Create a new follow-up task in Google Tasks.",
      confirmLabel: "Create task",
      details: [
        { label: "Task", value: quickTaskTitle.trim() },
        { label: "Notes", value: quickTaskNotes.trim() || "None" },
      ],
      onConfirm: async () => {
        await workspaceFetch("/api/workspace/tasks", {
          method: "POST",
          body: JSON.stringify({
            taskListId: activeTaskListId,
            title: quickTaskTitle.trim(),
            notes: quickTaskNotes.trim(),
          }),
        });
        setQuickTaskTitle("");
        setQuickTaskNotes("");
        await loadSchedulingData();
      },
    });
  }

  function handleToggleTask(task: GoogleTask) {
    const nextStatus = task.status === "completed" ? "needsAction" : "completed";
    requestConfirm({
      title: nextStatus === "completed" ? "Complete Task" : "Reopen Task",
      description: `Mark "${task.title}" as ${nextStatus === "completed" ? "completed" : "open"} in Google Tasks.`,
      confirmLabel: "Update",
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
        await loadSchedulingData();
      },
    });
  }

  function handleDeleteTask(task: GoogleTask) {
    requestConfirm({
      title: "Delete Task",
      description: "Remove this item from Google Tasks.",
      confirmLabel: "Delete",
      destructive: true,
      details: [{ label: "Task", value: task.title }],
      onConfirm: async () => {
        await workspaceFetch(
          `/api/workspace/tasks?taskListId=${encodeURIComponent(activeTaskListId)}&taskId=${encodeURIComponent(task.id)}`,
          { method: "DELETE" }
        );
        await loadSchedulingData();
      },
    });
  }

  function handleInstantMeet() {
    requestConfirm({
      title: "Create Instant Meet Space",
      description: "Provision a live Google Meet room for an immediate clinician huddle.",
      confirmLabel: "Create Meet",
      details: [{ label: "Provider", value: "Google Meet v2 Spaces API" }],
      onConfirm: async () => {
        const res = await workspaceFetch<{
          space: { name: string; meetingUri: string; meetingCode: string };
        }>("/api/workspace/meet", { method: "POST" });
        if (res.space?.meetingUri) {
          setCreatedSpaces((prev) => [res.space, ...prev]);
          await pinLink({
            kind: "meet",
            title: `Instant Meet ${res.space.meetingCode || ""}`.trim(),
            externalId: res.space.name,
            externalUrl: res.space.meetingUri,
          });
        }
      },
    });
  }

  async function submitAiSchedulePrompt(promptText: string) {
    const clean = promptText.trim();
    if (!clean || aiBusy || !workspaceToken) return;
    setAiBusy(true);
    setError("");
    setAiQuery(clean);
    try {
      const data = await workspaceFetch<{
        reply?: string;
        toolsUsed?: Array<{ name: string; status: string }>;
        pendingActions?: ProposedWorkspaceAction[];
        workspaceAuthExpired?: boolean;
      }>("/api/ai/assistant", {
        method: "POST",
        body: JSON.stringify({
          message: clean,
          context: {
            page: "scheduling",
            selectedFacility: selectedFacility?.name || null,
            activeWorkflow: workflows[0]?.title || null,
          },
        }),
      });
      if (data.workspaceAuthExpired) handleWorkspaceAuthExpired();
      setAiReply(data.reply || "");
      setAiToolsUsed(data.toolsUsed ?? []);
      setAiProposals(data.pendingActions ?? []);
      setAiExecuted([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI scheduling assistant failed.");
    } finally {
      setAiBusy(false);
    }
  }

  function runAiScheduleAssistant(e: FormEvent) {
    e.preventDefault();
    void submitAiSchedulePrompt(aiQuery);
  }

  function handleCreateTrackerSheet() {
    requestConfirm({
      title: "Create Schedule Tracker Sheet",
      description: "Create a new Google Sheets schedule log in Google Drive and select it for logging.",
      confirmLabel: "Create Sheet",
      details: [
        { label: "Title", value: "MediCard Schedule Tracker" },
        { label: "Columns", value: "Timestamp, Session, Priority, Facility, Link" },
      ],
      onConfirm: async () => {
        const created = await workspaceFetch<{
          spreadsheetId: string;
          title: string;
          spreadsheetUrl: string;
        }>("/api/workspace/sheets", {
          method: "POST",
          body: JSON.stringify({
            action: "create",
            title: "MediCard Schedule Tracker",
            headers: ["Timestamp", "Session", "Priority", "Facility", "Link"],
          }),
        });
        if (created.spreadsheetId) {
          setSelectedSheetId(created.spreadsheetId);
          await pinLink({
            kind: "sheet",
            title: created.title || "MediCard Schedule Tracker",
            externalId: created.spreadsheetId,
            externalUrl:
              created.spreadsheetUrl ||
              `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
          });
        }
        await loadSchedulingData();
      },
    });
  }

  function confirmAiProposal(idx: number, action: ProposedWorkspaceAction) {
    let endpoint = "/api/workspace/calendar";
    let body: Record<string, unknown> = action.payload;
    if (action.actionType === "send_email") endpoint = "/api/workspace/gmail";
    else if (action.actionType === "create_task") endpoint = "/api/workspace/tasks";
    else if (action.actionType === "create_doc" || action.actionType === "append_doc")
      endpoint = "/api/workspace/docs";
    else if (action.actionType === "create_sheet" || action.actionType === "append_sheet_row")
      endpoint = "/api/workspace/sheets";
    else if (action.actionType === "create_meet_space") {
      endpoint = "/api/workspace/meet";
      body = {};
    }

    requestConfirm({
      title: `Confirm AI Proposal: ${action.actionType.replaceAll("_", " ")}`,
      description: action.summary,
      confirmLabel: "Approve & Execute",
      details: Object.entries(action.payload)
        .filter(([, v]) => v !== undefined && v !== "")
        .slice(0, 5)
        .map(([k, v]) => ({ label: k, value: String(v).slice(0, 180) })),
      onConfirm: async () => {
        await workspaceFetch(endpoint, { method: "POST", body: JSON.stringify(body) });
        setAiExecuted((prev) => [...prev, idx]);
        await loadSchedulingData();
      },
    });
  }

  if (!workspaceToken) {
    return (
      <article className="panel full-span-panel">
        <div className="panel-heading">
          <div className="icon-tile">
            <CalendarClock size={18} />
          </div>
          <div>
            <h3>Connect Google Workspace for Scheduling</h3>
            <p>
              Sign in with Google to synchronize Google Calendar, Meet video rooms, Google Tasks, Gmail notifications, Sheets schedule logs, and Docs briefings.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="primary-button"
          onClick={() => void reconnectGoogle().catch((err) => setGlobalError(String(err)))}
        >
          Connect Google Account
        </button>
      </article>
    );
  }

  return (
    <div className="scheduling-page-grid">
      {/* Left/Primary column: Coordinated Multi-Integration Scheduler */}
      <article className="panel">
        <div className="panel-heading">
          <div className="icon-tile green">
            <CalendarClock size={18} />
          </div>
          <div>
            <h3>Coordinated Care Scheduler</h3>
            <p>
              Schedule a session in Google Calendar while linking Care Workflows, Google Maps facility travel time, Google Meet, Tasks, Gmail, Sheets, and Docs.
            </p>
          </div>
        </div>

        {executionLog.length > 0 && (
          <div className="verified-result" role="status">
            <CheckSquare size={16} />
            <span>
              <b>Coordinated schedule synced</b>
              <small>{executionLog.join(" · ")}</small>
            </span>
          </div>
        )}

        <form className="ws-form-card" onSubmit={handleScheduleSubmit}>
          <label className="field-label" htmlFor="sched-title">
            Session / appointment title
          </label>
          <input
            id="sched-title"
            required
            placeholder="e.g., Post-triage care coordination huddle"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="two-field-row">
            <div>
              <label className="field-label" htmlFor="sched-start">
                Date &amp; start time
              </label>
              <input
                id="sched-start"
                type="datetime-local"
                required
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="sched-duration">
                Duration (minutes)
              </label>
              <input
                id="sched-duration"
                type="number"
                min={15}
                max={240}
                value={durationMins}
                onChange={(e) => setDurationMins(e.target.value)}
              />
            </div>
          </div>

          <label className="field-label" htmlFor="sched-workflow">
            Link saved Care Workflow (Firestore)
          </label>
          <select
            id="sched-workflow"
            className="ws-select"
            value={linkedWorkflowId}
            onChange={(e) => {
              const wfId = e.target.value;
              setLinkedWorkflowId(wfId);
              const wf = workflows.find((w) => w.id === wfId);
              if (wf) {
                if (!title.trim()) setTitle(wf.title);
                if (wf.facilityName && !location.trim()) {
                  setLocation(
                    wf.facilityAddress ? `${wf.facilityName}, ${wf.facilityAddress}` : wf.facilityName
                  );
                }
              }
            }}
          >
            <option value="">None (standalone scheduled event)</option>
            {workflows.map((wf) => (
              <option key={wf.id} value={wf.id}>
                {wf.title} ({wf.priority} · {wf.status})
              </option>
            ))}
          </select>

          <label className="field-label" htmlFor="sched-location">
            Location or Care Network facility
          </label>
          <div className="inline-form">
            <input
              id="sched-location"
              placeholder="Clinic address or remote"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <Link href="/care-network" className="secondary-button">
              <MapPin size={13} /> Pick on Map
            </Link>
          </div>

          {selectedFacility && (
            <div className="selected-facility-pill">
              <span>
                <MapPin size={12} /> Attached: {selectedFacility.name}
              </span>
              <button
                type="button"
                className="text-button"
                onClick={() => setSelectedFacility(null)}
              >
                Clear
              </button>
            </div>
          )}

          {selectedFacility && mapsApiKey && (
            <APIProvider apiKey={mapsApiKey}>
              <FacilityRoutePreviewInner facility={selectedFacility} />
            </APIProvider>
          )}

          <label className="field-label" htmlFor="sched-attendees">
            Calendar invitees (comma-separated emails, optional)
          </label>
          <input
            id="sched-attendees"
            placeholder="coordinator@clinic.org, specialist@hospital.org"
            value={attendeesInput}
            onChange={(e) => setAttendeesInput(e.target.value)}
          />

          <label className="field-label" htmlFor="sched-notes">
            Agenda / operational notes (no patient PII)
          </label>
          <textarea
            id="sched-notes"
            className="ws-textarea"
            placeholder="Preparation details, triage queue reference…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="integration-toggles">
            <p className="eyebrow">Connected workspace automations</p>

            <label className="check-row">
              <input
                type="checkbox"
                checked={includeMeet}
                onChange={(e) => setIncludeMeet(e.target.checked)}
              />
              <span>
                <b>Attach Google Meet video room</b>
                <small>Generates a live Google Meet conference link inside the Calendar event.</small>
              </span>
            </label>

            <label className="check-row">
              <input
                type="checkbox"
                checked={createPrepTask}
                onChange={(e) => setCreatePrepTask(e.target.checked)}
              />
              <span>
                <b>Create linked Google Task reminder</b>
                <small>Adds a due-dated prep item to your active Google Tasks list.</small>
              </span>
            </label>
            {createPrepTask && (
              <input
                placeholder={`Prep task title (defaults to "Prep: ${title || "session"}")`}
                value={prepTaskTitle}
                onChange={(e) => setPrepTaskTitle(e.target.value)}
              />
            )}

            <label className="check-row">
              <input
                type="checkbox"
                checked={sendEmailNotice}
                onChange={(e) => setSendEmailNotice(e.target.checked)}
              />
              <span>
                <b>Send Gmail confirmation summary</b>
                <small>Emails the scheduled time, facility, and Meet link via Gmail.</small>
              </span>
            </label>
            {sendEmailNotice && (
              <input
                type="email"
                placeholder="Recipient email (defaults to first invitee)"
                value={emailRecipient}
                onChange={(e) => setEmailRecipient(e.target.value)}
              />
            )}

            <label className="check-row">
              <input
                type="checkbox"
                checked={logToSheet}
                onChange={(e) => setLogToSheet(e.target.checked)}
              />
              <span>
                <b>Log session to Google Sheets tracker</b>
                <small>Appends timestamp, title, priority, location, and link to a Drive Sheet.</small>
              </span>
            </label>
            {logToSheet && (
              <div className="inline-form">
                <select
                  className="ws-select"
                  value={selectedSheetId}
                  onChange={(e) => setSelectedSheetId(e.target.value)}
                >
                  {sheetFiles.length === 0 ? (
                    <option value="">No spreadsheets found in Drive</option>
                  ) : (
                    sheetFiles.map((sf) => (
                      <option key={sf.id} value={sf.id}>
                        {sf.name || "Untitled Sheet"}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleCreateTrackerSheet}
                >
                  <Plus size={13} /> New Tracker Sheet
                </button>
              </div>
            )}

            <label className="check-row">
              <input
                type="checkbox"
                checked={createBriefDoc}
                onChange={(e) => setCreateBriefDoc(e.target.checked)}
              />
              <span>
                <b>Generate pre-visit Google Doc brief</b>
                <small>Creates a structured briefing doc in Google Drive and pins it.</small>
              </span>
            </label>
          </div>

          <button type="submit" className="primary-button route-button">
            <CalendarClock size={14} /> Review &amp; Schedule All
          </button>
        </form>
      </article>

      {/* Right column: Live Agenda + Tasks + Meet + AI Scheduling Assistant */}
      <div className="scheduling-side-stack">
        <article className="panel">
          <div className="panel-heading workspace-hub-header">
            <div className="workspace-hub-title">
              <div className="icon-tile">
                <CalendarClock size={18} />
              </div>
              <div>
                <h3>Upcoming Calendar Schedule</h3>
                <p>Live primary Google Calendar events with Meet links, rescheduling, and pinning.</p>
              </div>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void loadSchedulingData()}
              disabled={loading}
            >
              <RefreshCw size={13} /> Refresh
            </button>
          </div>

          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}

          {rescheduleTarget && (
            <form className="ws-form-card mt-form" onSubmit={handleRescheduleSubmit}>
              <div className="ws-item-head">
                <b>Reschedule: {rescheduleTarget.summary}</b>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setRescheduleTarget(null)}
                >
                  Cancel
                </button>
              </div>
              <div className="inline-form">
                <input
                  type="datetime-local"
                  required
                  value={rescheduleStart}
                  onChange={(e) => setRescheduleStart(e.target.value)}
                />
                <button type="submit" className="primary-button">
                  Confirm new time
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="skeleton-stack" aria-busy="true">
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line short" />
            </div>
          ) : events.length === 0 ? (
            <div className="empty-state-box">
              <CalendarClock size={18} />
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
                  {ev.location && (
                    <p>
                      <MapPin size={11} style={{ display: "inline", marginRight: 4 }} />
                      {ev.location}
                    </p>
                  )}
                  {ev.attendees && ev.attendees.length > 0 && (
                    <p>
                      Invitees: {ev.attendees.map((a) => a.email).join(", ")}
                    </p>
                  )}
                  <div className="ws-item-actions">
                    {safeExternalUrl(ev.hangoutLink) && (
                      <a
                        href={safeExternalUrl(ev.hangoutLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="primary-button"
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
                        <ExternalLink size={12} /> Calendar
                      </a>
                    )}
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setRescheduleTarget(ev);
                        const base = ev.start ? new Date(ev.start) : new Date();
                        const pad = (n: number) => String(n).padStart(2, "0");
                        setRescheduleStart(
                          `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}T${pad(base.getHours())}:${pad(base.getMinutes())}`
                        );
                      }}
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        void pinLink({
                          kind: "calendar",
                          title: ev.summary,
                          externalId: ev.id,
                          externalUrl: ev.htmlLink || "https://calendar.google.com",
                        })
                      }
                    >
                      <PinIcon size={12} /> Pin
                    </button>
                    <button
                      type="button"
                      className="text-button danger-text"
                      onClick={() => handleDeleteEvent(ev)}
                    >
                      <Trash2 size={12} /> Cancel
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* Instant Google Meet + Google Tasks panel */}
        <article className="panel">
          <div className="panel-heading workspace-hub-header">
            <div className="workspace-hub-title">
              <div className="icon-tile violet">
                <Video size={18} />
              </div>
              <div>
                <h3>Instant Google Meet &amp; Follow-Up Tasks</h3>
                <p>Launch ad-hoc Meet rooms and track due scheduling checklists in Google Tasks.</p>
              </div>
            </div>
            <button type="button" className="primary-button" onClick={handleInstantMeet}>
              <Video size={13} /> New Meet Room
            </button>
          </div>

          {createdSpaces.length > 0 && (
            <ul className="ws-list">
              {createdSpaces.map((sp) => (
                <li key={sp.name} className="ws-item compact">
                  <div className="ws-item-head">
                    <b>Meet: {sp.meetingCode || sp.name}</b>
                    {safeExternalUrl(sp.meetingUri) && (
                      <a
                        href={safeExternalUrl(sp.meetingUri)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="primary-button"
                      >
                        <ExternalLink size={12} /> Join Now
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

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

          <form className="inline-form" onSubmit={handleCreateQuickTask}>
            <input
              placeholder="Add follow-up scheduling task…"
              value={quickTaskTitle}
              onChange={(e) => setQuickTaskTitle(e.target.value)}
            />
            <input
              placeholder="Notes (optional)"
              value={quickTaskNotes}
              onChange={(e) => setQuickTaskNotes(e.target.value)}
            />
            <button type="submit" className="secondary-button" disabled={!quickTaskTitle.trim()}>
              <CheckSquare size={13} /> Add
            </button>
          </form>

          {tasks.length === 0 ? (
            <div className="empty-state-box mt-form">
              <CheckSquare size={16} />
              <p>No tasks in this Google Tasks list.</p>
            </div>
          ) : (
            <ul className="ws-list">
              {tasks.map((task) => (
                <li key={task.id} className="ws-item compact">
                  <div className="ws-item-head">
                    <b className={task.status === "completed" ? "line-through opacity-60" : ""}>
                      {task.title}
                    </b>
                    <small>
                      {task.due ? `Due ${new Date(task.due).toLocaleDateString()}` : task.status}
                    </small>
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
                      className="text-button danger-text"
                      onClick={() => handleDeleteTask(task)}
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* AI Scheduling Coordinator Quick Box */}
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile violet">
              <Bot size={18} />
            </div>
            <div>
              <h3>AI Scheduling Assistant</h3>
              <p>
                Ask Gemini to inspect Calendar, Tasks, and Gmail and propose scheduled sessions, tasks, Docs, or Sheet updates.
              </p>
            </div>
          </div>

          <div className="chip-row">
            {[
              "Check my Calendar and Tasks, then propose a 30-minute clinic sync with Meet tomorrow.",
              "Draft a care coordination follow-up task based on my upcoming schedule.",
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                className="filter-chip"
                disabled={aiBusy}
                onClick={() => void submitAiSchedulePrompt(chip)}
              >
                {chip}
              </button>
            ))}
          </div>

          <form className="inline-form" onSubmit={runAiScheduleAssistant}>
            <input
              placeholder="e.g., Check my calendar tomorrow and propose a 30m clinic sync with Meet"
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              disabled={aiBusy}
            />
            <button type="submit" className="primary-button" disabled={aiBusy || !aiQuery.trim()}>
              <Send size={13} /> {aiBusy ? "Checking…" : "Ask AI"}
            </button>
          </form>

          {aiReply && (
            <div className="ai-turn assistant mt-form">
              <div className="ai-turn-role">AI Scheduling Coordinator</div>
              <div className="ai-turn-text">{aiReply}</div>
              {aiToolsUsed.length > 0 && (
                <div className="tool-trace-row">
                  {aiToolsUsed.map((tool, tIdx) => (
                    <span key={`${tool.name}-${tIdx}`} className={`tool-pill ${tool.status}`}>
                      <Wrench size={11} />
                      {tool.name}
                    </span>
                  ))}
                </div>
              )}
              {aiProposals.length > 0 && (
                <div className="proposal-list">
                  {aiProposals.map((act, idx) => (
                    <div key={idx} className="proposal-card">
                      <div className="proposal-meta">
                        <div>
                          <b>{act.actionType.replaceAll("_", " ")}</b>
                          <small>{act.summary}</small>
                        </div>
                      </div>
                      {aiExecuted.includes(idx) ? (
                        <span className="executed-badge">Executed</span>
                      ) : (
                        <button
                          type="button"
                          className="primary-button"
                          onClick={() => confirmAiProposal(idx, act)}
                        >
                          Review &amp; Confirm
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="panel-foot">
            <Mail size={12} /> <Sheet size={12} /> <FileText size={12} /> Need full inbox, Sheets, or Docs editing?{" "}
            <Link href="/workspace" className="text-button">
              Open Workspace Hub
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
