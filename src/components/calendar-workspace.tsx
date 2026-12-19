"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Filter,
  GripVertical,
  ListTodo,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  CalendarEvent,
  CalendarLead,
  CalendarMember,
  CalendarModule,
  CalendarProject,
  addDaysToKey,
  dateKey,
  dayNames,
  diffDaysKeys,
  isoToDateKey,
  parseDateKey,
  sameDay,
  shiftIsoPreservingTime,
  startWeek,
} from "@/app/calendar/_components/calendar-types";
import { QuickCreateModal } from "@/app/calendar/_components/quick-create-modal";

type View = "Month" | "Week" | "Day";
type SpanRole = "single" | "milestone" | "start" | "middle" | "end";

type DayEntry = {
  event: CalendarEvent;
  spanRole: SpanRole;
  cellDateKey: string;
};

type DragPayload = {
  eventId: string;
  originDateKey: string;
};

export function CalendarWorkspace({
  initialProjectId = "",
}: {
  initialProjectId?: string;
}) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [projects, setProjects] = useState<CalendarProject[]>([]);
  const [leads, setLeads] = useState<CalendarLead[]>([]);
  const [members, setMembers] = useState<CalendarMember[]>([]);

  const [active, setActive] = useState(() => new Date());
  const [view, setView] = useState<View>("Month");

  // Layer toggles
  const [showTasks, setShowTasks] = useState(true);
  const [showFollowups, setShowFollowups] = useState(true);
  const [showMeetings, setShowMeetings] = useState(true);
  const [showDeals, setShowDeals] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<"" | CalendarModule>("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [dealFilter, setDealFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Feedback & modal state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{
    text: string;
    tone: "success" | "error";
  } | null>(null);
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const [modalState, setModalState] = useState<{
    open: boolean;
    dateKey: string;
    tab: "meeting" | "task" | "followup";
    editingMeeting: CalendarEvent | null;
  }>({
    open: false,
    dateKey: dateKey(new Date()),
    tab: "meeting",
    editingMeeting: null,
  });

  const notify = useCallback(
    (text: string, tone: "success" | "error" = "success") => {
      setToast({ text, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/calendar");
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not load calendar");
      }
      setEvents(result);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSupportData = useCallback(async () => {
    const [projRes, leadsRes, teamRes] = await Promise.allSettled([
      fetch("/api/projects"),
      fetch("/api/leads"),
      fetch("/api/team"),
    ]);

    if (projRes.status === "fulfilled" && projRes.value.ok) {
      setProjects(await projRes.value.json());
    }
    if (leadsRes.status === "fulfilled" && leadsRes.value.ok) {
      setLeads(await leadsRes.value.json());
    }
    if (teamRes.status === "fulfilled" && teamRes.value.ok) {
      setMembers(await teamRes.value.json());
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const timer = window.setTimeout(() => {
      if (!mounted) return;
      void load();
      void loadSupportData();
    }, 0);
    return () => {
      mounted = false;
      window.clearTimeout(timer);
    };
  }, [load, loadSupportData]);

  const visibleEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((event) => {
      if (event.type === "task" && !showTasks) return false;
      if (event.type === "followup" && !showFollowups) return false;
      if (event.type === "meeting" && !showMeetings) return false;
      if (event.type === "deal" && !showDeals) return false;

      if (moduleFilter && event.module !== moduleFilter) return false;
      if (assigneeFilter && event.assigneeId !== assigneeFilter) return false;
      if (projectFilter && event.projectId !== projectFilter) return false;
      if (dealFilter && event.dealId !== dealFilter) return false;

      const eventStartKey = isoToDateKey(event.startDate || event.date);
      const eventEndKey = isoToDateKey(event.dueDate || event.date);

      if (dateFrom && eventEndKey < dateFrom) return false;
      if (dateTo && eventStartKey > dateTo) return false;

      if (q) {
        const haystack = [
          event.title,
          event.sourceName,
          event.detail,
          event.assigneeName || "",
          event.projectName || "",
          event.dealTitle || "",
          event.taskCode || "",
          event.leadCode || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    events,
    showTasks,
    showFollowups,
    showMeetings,
    showDeals,
    moduleFilter,
    assigneeFilter,
    projectFilter,
    dealFilter,
    dateFrom,
    dateTo,
    search,
  ]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, DayEntry[]>();

    const pushEntry = (key: string, entry: DayEntry) => {
      const existing = map.get(key) || [];
      existing.push(entry);
      map.set(key, existing);
    };

    for (const event of visibleEvents) {
      if (event.type === "task" && event.startDate && event.dueDate) {
        const startK = isoToDateKey(event.startDate);
        const endK = isoToDateKey(event.dueDate);
        if (endK > startK) {
          const totalDays = Math.min(diffDaysKeys(startK, endK), 90);
          for (let offset = 0; offset <= totalDays; offset++) {
            const cur = addDaysToKey(startK, offset);
            const spanRole: SpanRole =
              offset === 0
                ? "start"
                : offset === totalDays
                  ? "end"
                  : "middle";
            pushEntry(cur, { event, spanRole, cellDateKey: cur });
          }
          continue;
        }
      }

      const key = isoToDateKey(event.date);
      const spanRole: SpanRole = event.isMilestone ? "milestone" : "single";
      pushEntry(key, { event, spanRole, cellDateKey: key });
    }

    return map;
  }, [visibleEvents]);

  const assigneeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) map.set(m._id, m.name);
    for (const e of events) {
      if (e.assigneeId && e.assigneeName && !map.has(e.assigneeId)) {
        map.set(e.assigneeId, e.assigneeName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [members, events]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) map.set(p._id, p.name);
    for (const e of events) {
      if (e.projectId && e.projectName && !map.has(e.projectId)) {
        map.set(e.projectId, e.projectName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [projects, events]);

  const dealOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of leads) map.set(l._id, `${l.leadId} · ${l.title}`);
    for (const e of events) {
      if (e.dealId && e.dealTitle && !map.has(e.dealId)) {
        map.set(e.dealId, e.dealTitle);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [leads, events]);

  const hasActiveFilters = Boolean(
    search ||
      moduleFilter ||
      assigneeFilter ||
      projectFilter ||
      dealFilter ||
      dateFrom ||
      dateTo
  );

  function resetFilters() {
    setSearch("");
    setModuleFilter("");
    setAssigneeFilter("");
    setProjectFilter("");
    setDealFilter("");
    setDateFrom("");
    setDateTo("");
  }

  async function rescheduleEvent(
    event: CalendarEvent,
    originDateKey: string,
    targetDateKey: string
  ) {
    if (!targetDateKey || originDateKey === targetDateKey) return;

    const snapshot = events;
    const deltaDays = diffDaysKeys(originDateKey, targetDateKey);

    // Build optimistic update
    const nextStartKey = event.startDate
      ? addDaysToKey(isoToDateKey(event.startDate), deltaDays)
      : null;
    const nextDueKey = event.dueDate
      ? addDaysToKey(isoToDateKey(event.dueDate), deltaDays)
      : null;

    setEvents((prev) =>
      prev.map((item) => {
        if (item.id !== event.id) return item;
        if (item.type === "task") {
          const newStartIso = nextStartKey
            ? parseDateKey(nextStartKey).toISOString()
            : null;
          const newDueIso = nextDueKey
            ? parseDateKey(nextDueKey).toISOString()
            : null;
          return {
            ...item,
            startDate: newStartIso,
            dueDate: newDueIso,
            date: newDueIso || newStartIso || item.date,
          };
        }
        if (item.type === "meeting" && item.startDate) {
          const shiftedStart = shiftIsoPreservingTime(
            item.startDate,
            targetDateKey
          );
          const durationMs = item.dueDate
            ? Math.max(
                0,
                new Date(item.dueDate).getTime() -
                  new Date(item.startDate).getTime()
              )
            : 0;
          const shiftedEnd = new Date(
            new Date(shiftedStart).getTime() + durationMs
          ).toISOString();
          return {
            ...item,
            date: shiftedStart,
            startDate: shiftedStart,
            dueDate: shiftedEnd,
          };
        }
        const targetIso = parseDateKey(targetDateKey).toISOString();
        return {
          ...item,
          date: targetIso,
          dueDate: targetIso,
        };
      })
    );

    try {
      if (event.type === "task") {
        if (!event.projectId || !event.listId || !event.taskId) {
          throw new Error("Missing project/task identifiers for rescheduling.");
        }
        const body: Record<string, unknown> = {
          action: "updateTask",
          listId: event.listId,
          taskId: event.taskId,
        };
        if (nextStartKey) body.startDate = nextStartKey;
        if (nextDueKey) body.dueDate = nextDueKey;

        const res = await fetch(`/api/projects/${event.projectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not reschedule task");
      } else if (event.type === "followup") {
        if (!event.dealId) {
          throw new Error("Missing deal identifier for follow-up.");
        }
        const res = await fetch(`/api/leads/${event.dealId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nextAction: {
              title: event.nextAction?.title || event.title,
              description: event.nextAction?.description || "",
              assignedTo: event.nextAction?.assignedTo || "",
              dueDate: targetDateKey,
              status: "Pending",
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not reschedule follow-up");
        }
      } else if (event.type === "deal") {
        if (!event.dealId) {
          throw new Error("Missing deal identifier.");
        }
        const res = await fetch(`/api/leads/${event.dealId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedCloseDate: targetDateKey,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not reschedule expected close");
        }
      } else if (event.type === "meeting") {
        if (!event.eventId || !event.startDate) {
          throw new Error("Missing meeting identifier.");
        }
        const shiftedStart = shiftIsoPreservingTime(
          event.startDate,
          targetDateKey
        );
        const durationMs = event.dueDate
          ? Math.max(
              0,
              new Date(event.dueDate).getTime() -
                new Date(event.startDate).getTime()
            )
          : 0;
        const shiftedEnd = new Date(
          new Date(shiftedStart).getTime() + durationMs
        ).toISOString();

        const res = await fetch(`/api/calendar/${event.eventId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            startAt: shiftedStart,
            endAt: shiftedEnd,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not reschedule meeting");
        }
      }

      notify(`Moved “${event.title}” to ${targetDateKey}`, "success");
      setError("");
      await load();
    } catch (err) {
      // Rollback optimistic update on failure
      setEvents(snapshot);
      const msg =
        err instanceof Error ? err.message : "Could not reschedule item";
      setError(msg);
      notify(msg, "error");
    }
  }

  function move(amount: number) {
    const next = new Date(active);
    if (view === "Month") next.setMonth(next.getMonth() + amount);
    else next.setDate(next.getDate() + amount * (view === "Week" ? 7 : 1));
    setActive(next);
  }

  const title =
    view === "Month"
      ? active.toLocaleDateString("en-IN", { month: "long", year: "numeric" })
      : view === "Week"
        ? `${startWeek(active).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          })} - ${new Date(
            startWeek(active).getTime() + 6 * 86400000
          ).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}`
        : active.toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          });

  const gridDates = useMemo(() => {
    if (view === "Day") {
      return [
        new Date(active.getFullYear(), active.getMonth(), active.getDate()),
      ];
    }
    const first =
      view === "Month"
        ? new Date(active.getFullYear(), active.getMonth(), 1)
        : startWeek(active);
    const start = view === "Month" ? startWeek(first) : first;
    const count = view === "Month" ? 42 : 7;
    return Array.from(
      { length: count },
      (_, i) =>
        new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    );
  }, [active, view]);

  const upcomingEvents = useMemo(() => {
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    return visibleEvents
      .filter((item) => {
        const relevantEnd = new Date(item.dueDate || item.date).getTime();
        return relevantEnd >= todayStart;
      })
      .slice(0, 7);
  }, [visibleEvents]);

  const countText = `${visibleEvents.length} ${
    visibleEvents.length === 1 ? "item" : "items"
  } matching filters`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[.14em] text-indigo-600">
            Workspace schedule
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Calendar
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Tasks, CRM follow-ups, deal closes, and team meetings. Drag items
            to reschedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setModalState({
                open: true,
                dateKey: dateKey(active),
                tab: "meeting",
                editingMeeting: null,
              })
            }
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus size={14} />
            Quick add
          </button>
          <button
            type="button"
            onClick={() => {
              void load();
              notify("Calendar refreshed", "success");
            }}
            aria-label="Refresh calendar"
            className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-500 hover:bg-slate-50"
          >
            <RotateCcw size={15} />
          </button>
          <div className="flex rounded-lg border border-slate-200 bg-white p-1">
            {(["Month", "Week", "Day"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setView(item)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  view === item
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Filter size={13} />
            Filters
          </span>

          <label className="relative min-w-[180px] flex-1 sm:max-w-xs">
            <Search
              size={14}
              className="absolute left-2.5 top-2.5 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, project, deal, assignee"
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-indigo-400"
            />
          </label>

          <select
            aria-label="Filter by module"
            value={moduleFilter}
            onChange={(e) =>
              setModuleFilter(e.target.value as "" | CalendarModule)
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="">All modules</option>
            <option value="Projects">Projects</option>
            <option value="CRM">CRM</option>
            <option value="Meetings">Meetings</option>
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="">All assignees</option>
            {assigneeOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="">All projects</option>
            {projectOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by deal"
            value={dealFilter}
            onChange={(e) => setDealFilter(e.target.value)}
            className="max-w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="">All deals</option>
            {dealOptions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
            />
            <span>to</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <X size={12} />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Main Grid + Sidebar */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 md:px-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label="Previous"
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
              >
                <ArrowLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label="Next"
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
              >
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => setActive(new Date())}
                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Today
              </button>
              <h3 className="ml-1 text-sm font-semibold text-slate-800">
                {title}
              </h3>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span>◆ Milestone</span>
              <span>↔ Multi-day span</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between border-b border-rose-100 bg-rose-50 px-5 py-3 text-xs text-rose-700"
            >
              <span className="flex items-center gap-2">
                <AlertCircle size={14} />
                {error}
              </span>
              <button
                type="button"
                onClick={() => setError("")}
                className="font-medium underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {view !== "Day" && (
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
              {dayNames.map((name) => (
                <div
                  key={name}
                  className="px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400 md:px-3 md:text-[11px]"
                >
                  {name}
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex min-h-[380px] items-center justify-center text-sm text-slate-400">
              Loading workspace schedule…
            </div>
          ) : view === "Day" ? (
            <div className="min-h-[420px] p-4 md:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <Clock3 size={14} />
                  Schedule for{" "}
                  {active.toLocaleDateString("en-IN", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setModalState({
                      open: true,
                      dateKey: dateKey(active),
                      tab: "meeting",
                      editingMeeting: null,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                >
                  <Plus size={13} />
                  Add item on this day
                </button>
              </div>
              <DayEvents
                date={active}
                entries={entriesByDate.get(dateKey(active)) || []}
                onReschedule={(entry, nextDate) =>
                  void rescheduleEvent(entry.event, entry.cellDateKey, nextDate)
                }
                onEditMeeting={(ev) =>
                  setModalState({
                    open: true,
                    dateKey: dateKey(active),
                    tab: "meeting",
                    editingMeeting: ev,
                  })
                }
              />
            </div>
          ) : (
            <div
              className={`grid grid-cols-7 ${
                view === "Week" ? "min-h-[480px]" : ""
              }`}
            >
              {gridDates.map((day) => {
                const key = dateKey(day);
                const dayEntries = entriesByDate.get(key) || [];
                const outside =
                  view === "Month" && day.getMonth() !== active.getMonth();
                const isDropTarget = dragOverKey === key;
                const maxChips = view === "Week" ? 6 : 3;

                return (
                  <div
                    key={key}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (dragOverKey !== key) setDragOverKey(key);
                    }}
                    onDragLeave={() => {
                      if (dragOverKey === key) setDragOverKey(null);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragOverKey(null);
                      if (!dragPayload) return;
                      const dragged = events.find(
                        (e) => e.id === dragPayload.eventId
                      );
                      setDragPayload(null);
                      if (dragged) {
                        void rescheduleEvent(
                          dragged,
                          dragPayload.originDateKey,
                          key
                        );
                      }
                    }}
                    onClick={() => {
                      setActive(day);
                      if (view === "Month") setView("Day");
                    }}
                    className={`group relative min-h-[104px] cursor-pointer border-b border-r border-slate-100 p-1.5 text-left transition md:min-h-[124px] md:p-2 ${
                      view === "Week" ? "min-h-[280px]" : ""
                    } ${
                      isDropTarget
                        ? "bg-indigo-50 ring-2 ring-inset ring-indigo-300"
                        : outside
                          ? "bg-slate-50/60 hover:bg-indigo-50/30"
                          : "bg-white hover:bg-indigo-50/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                          sameDay(day, new Date())
                            ? "bg-indigo-600 font-semibold text-white"
                            : outside
                              ? "text-slate-300"
                              : "text-slate-700"
                        }`}
                      >
                        {day.getDate()}
                      </span>
                      <button
                        type="button"
                        aria-label={`Quick add on ${key}`}
                        title={`Add item on ${key}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActive(day);
                          setModalState({
                            open: true,
                            dateKey: key,
                            tab: "meeting",
                            editingMeeting: null,
                          });
                        }}
                        className="rounded p-0.5 text-slate-400 opacity-0 transition hover:bg-indigo-100 hover:text-indigo-700 group-hover:opacity-100"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    <div className="mt-1 space-y-1">
                      {dayEntries.slice(0, maxChips).map((entry) => (
                        <EventChip
                          key={`${entry.event.id}-${key}`}
                          entry={entry}
                          onDragStart={() =>
                            setDragPayload({
                              eventId: entry.event.id,
                              originDateKey: entry.cellDateKey,
                            })
                          }
                          onDragEnd={() => {
                            setDragPayload(null);
                            setDragOverKey(null);
                          }}
                          onEditMeeting={(ev) =>
                            setModalState({
                              open: true,
                              dateKey: key,
                              tab: "meeting",
                              editingMeeting: ev,
                            })
                          }
                        />
                      ))}
                      {dayEntries.length > maxChips && (
                        <p className="pl-1 text-[9px] font-medium text-slate-400">
                          +{dayEntries.length - maxChips} more
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Sidebar */}
        <aside className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-800">
              Schedule layers
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Toggle layers independently.
            </p>
            <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={showTasks}
                onChange={(e) => setShowTasks(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              <span className="flex-1 text-xs font-medium text-slate-700">
                Project tasks
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
            </label>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={showFollowups}
                onChange={(e) => setShowFollowups(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span className="flex-1 text-xs font-medium text-slate-700">
                CRM follow-ups
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </label>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={showMeetings}
                onChange={(e) => setShowMeetings(e.target.checked)}
                className="h-4 w-4 accent-amber-600"
              />
              <span className="flex-1 text-xs font-medium text-slate-700">
                Meetings
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            </label>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={showDeals}
                onChange={(e) => setShowDeals(e.target.checked)}
                className="h-4 w-4 accent-sky-600"
              />
              <span className="flex-1 text-xs font-medium text-slate-700">
                Expected deal closes
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
            </label>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <CalendarDays size={16} className="text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-800">
                Coming up
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-400">{countText}</p>
            <div className="mt-4 space-y-1">
              {upcomingEvents.map((event) => (
                <div
                  key={event.id}
                  className="flex gap-3 rounded-lg p-2 hover:bg-slate-50"
                >
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                      event.type === "task"
                        ? "bg-indigo-500"
                        : event.type === "meeting"
                          ? "bg-amber-500"
                          : event.type === "deal"
                            ? "bg-sky-500"
                            : "bg-emerald-500"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    {event.type === "meeting" ? (
                      <button
                        type="button"
                        onClick={() =>
                          setModalState({
                            open: true,
                            dateKey: isoToDateKey(event.date),
                            tab: "meeting",
                            editingMeeting: event,
                          })
                        }
                        className="block w-full truncate text-left text-xs font-medium text-slate-700 hover:text-indigo-600"
                      >
                        {event.title}
                      </button>
                    ) : (
                      <Link
                        href={event.href}
                        className="block truncate text-xs font-medium text-slate-700 hover:text-indigo-600"
                      >
                        {event.isMilestone ? "◆ " : ""}
                        {event.title}
                      </Link>
                    )}
                    <p className="mt-0.5 truncate text-[10px] text-slate-400">
                      {event.isSpan && event.startDate && event.dueDate
                        ? `${new Date(event.startDate).toLocaleDateString(
                            "en-IN",
                            { day: "numeric", month: "short" }
                          )} – ${new Date(event.dueDate).toLocaleDateString(
                            "en-IN",
                            { day: "numeric", month: "short" }
                          )}`
                        : new Date(event.date).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                          })}{" "}
                      · {event.sourceName}
                    </p>
                  </div>
                </div>
              ))}
              {!upcomingEvents.length && (
                <div className="rounded-lg bg-slate-50 px-3 py-5 text-center">
                  <ListTodo size={18} className="mx-auto text-slate-300" />
                  <p className="mt-2 text-xs text-slate-500">
                    Nothing scheduled
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Use Quick add or hover a day cell to schedule an item.
                  </p>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {modalState.open && (
        <QuickCreateModal
          open={modalState.open}
          initialDateKey={modalState.dateKey}
          initialTab={modalState.tab}
          editingMeeting={modalState.editingMeeting}
          projects={projects}
          leads={leads}
          members={members}
          onClose={() =>
            setModalState((prev) => ({
              ...prev,
              open: false,
              editingMeeting: null,
            }))
          }
          onSaved={async (message) => {
            notify(message, "success");
            await load();
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg px-4 py-3 text-xs font-medium text-white shadow-lg ${
            toast.tone === "error" ? "bg-rose-600" : "bg-slate-900"
          }`}
        >
          {toast.tone === "error" ? (
            <AlertCircle size={14} />
          ) : (
            <CheckCircle2 size={14} className="text-emerald-400" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 text-white/75 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

function EventChip({
  entry,
  onDragStart,
  onDragEnd,
  onEditMeeting,
}: {
  entry: DayEntry;
  onDragStart: () => void;
  onDragEnd: () => void;
  onEditMeeting: (event: CalendarEvent) => void;
}) {
  const { event, spanRole } = entry;

  const tone =
    event.type === "task"
      ? "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
      : event.type === "meeting"
        ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
        : event.type === "deal"
          ? "bg-sky-50 text-sky-700 hover:bg-sky-100"
          : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100";

  const spanClass =
    spanRole === "start"
      ? "rounded-l rounded-r-none border-l-2 border-indigo-600"
      : spanRole === "middle"
        ? "rounded-none border-l border-indigo-200 opacity-85"
        : spanRole === "end"
          ? "rounded-r rounded-l-none border-r-2 border-indigo-600"
          : "rounded";

  const label =
    spanRole === "milestone"
      ? `◆ ${event.title}`
      : spanRole === "start"
        ? `${event.title} →`
        : spanRole === "middle"
          ? `··· ${event.title}`
          : spanRole === "end"
            ? `${event.title} ◆`
            : event.title;

  if (event.type === "meeting") {
    return (
      <button
        type="button"
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", event.id);
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        onClick={(e) => {
          e.stopPropagation();
          onEditMeeting(event);
        }}
        title={`${event.title} · ${event.sourceName} (drag to reschedule)`}
        className={`flex w-full items-center gap-1 truncate px-1.5 py-1 text-left text-[10px] font-medium ${tone} ${spanClass}`}
      >
        <span className="truncate">{label}</span>
      </button>
    );
  }

  return (
    <Link
      href={event.href}
      draggable
      onDragStart={(e) => {
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", event.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={(e) => e.stopPropagation()}
      title={`${event.title} · ${event.sourceName}${
        event.assigneeName ? ` · ${event.assigneeName}` : ""
      } (drag to reschedule)`}
      className={`block truncate px-1.5 py-1 text-[10px] font-medium ${tone} ${spanClass}`}
    >
      {label}
    </Link>
  );
}

function DayEvents({
  date,
  entries,
  onReschedule,
  onEditMeeting,
}: {
  date: Date;
  entries: DayEntry[];
  onReschedule: (entry: DayEntry, nextDateKey: string) => void;
  onEditMeeting: (event: CalendarEvent) => void;
}) {
  if (!entries.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 py-16 text-center">
        <Check size={22} className="mx-auto text-emerald-500" />
        <p className="mt-3 text-sm font-medium text-slate-700">
          No items scheduled
        </p>
        <p className="mt-1 text-xs text-slate-400">
          {date.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          })}{" "}
          is clear.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {entries.map((entry) => {
        const { event, spanRole, cellDateKey } = entry;
        return (
          <div
            key={`${event.id}-${cellDateKey}`}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 p-3.5 transition hover:border-indigo-100 hover:bg-indigo-50/20"
          >
            <GripVertical size={14} className="shrink-0 text-slate-300" />
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                event.type === "task"
                  ? "bg-indigo-500"
                  : event.type === "meeting"
                    ? "bg-amber-500"
                    : event.type === "deal"
                      ? "bg-sky-500"
                      : "bg-emerald-500"
              }`}
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {event.type === "meeting" ? (
                  <button
                    type="button"
                    onClick={() => onEditMeeting(event)}
                    className="text-left text-sm font-medium text-slate-800 hover:text-indigo-600"
                  >
                    {event.title}
                  </button>
                ) : (
                  <Link
                    href={event.href}
                    className="text-sm font-medium text-slate-800 hover:text-indigo-600"
                  >
                    {event.isMilestone ? "◆ " : ""}
                    {event.title}
                  </Link>
                )}
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  {event.kind || event.type}
                </span>
                {spanRole !== "single" && spanRole !== "milestone" && (
                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                    Span ({spanRole})
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs text-slate-500">
                {event.sourceName}
                {event.assigneeName ? ` · ${event.assigneeName}` : ""}
              </p>
              {event.detail && (
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {event.detail}
                  {event.isSpan && event.startDate && event.dueDate
                    ? ` · ${new Date(event.startDate).toLocaleDateString(
                        "en-IN",
                        { day: "numeric", month: "short" }
                      )} – ${new Date(event.dueDate).toLocaleDateString(
                        "en-IN",
                        { day: "numeric", month: "short" }
                      )}`
                    : ""}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {event.type === "meeting" && (
                <button
                  type="button"
                  onClick={() => onEditMeeting(event)}
                  title="Edit meeting"
                  className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-indigo-600"
                >
                  <Pencil size={13} />
                </button>
              )}
              <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span>Move:</span>
                <input
                  type="date"
                  aria-label={`Reschedule ${event.title}`}
                  value={cellDateKey}
                  onChange={(e) => {
                    if (e.target.value) {
                      onReschedule(entry, e.target.value);
                    }
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 outline-none focus:border-indigo-400"
                />
              </label>
            </div>
          </div>
        );
      })}
    </div>
  );
}
