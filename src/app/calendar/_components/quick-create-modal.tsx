"use client";

import { useState } from "react";
import { CalendarPlus, Handshake, ListTodo, Users, X } from "lucide-react";
import {
  CalendarEvent,
  CalendarLead,
  CalendarMember,
  CalendarProject,
  dateKey,
} from "./calendar-types";

type TabKind = "meeting" | "task" | "followup";

export function QuickCreateModal({
  open,
  initialDateKey,
  initialTab = "meeting",
  editingMeeting,
  projects,
  leads,
  members,
  onClose,
  onSaved,
}: {
  open: boolean;
  initialDateKey: string;
  initialTab?: TabKind;
  editingMeeting?: CalendarEvent | null;
  projects: CalendarProject[];
  leads: CalendarLead[];
  members: CalendarMember[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const isEditingMeeting = Boolean(editingMeeting?.eventId);

  const [tab, setTab] = useState<TabKind>(
    isEditingMeeting ? "meeting" : initialTab
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Meeting state
  const defaultStartTime = editingMeeting?.startDate
    ? new Date(editingMeeting.startDate).toISOString().slice(11, 16)
    : "10:00";
  const defaultEndTime = editingMeeting?.dueDate
    ? new Date(editingMeeting.dueDate).toISOString().slice(11, 16)
    : "11:00";
  const defaultMeetingDate = editingMeeting?.startDate
    ? dateKey(new Date(editingMeeting.startDate))
    : initialDateKey;

  const [meetingTitle, setMeetingTitle] = useState(
    editingMeeting?.title || ""
  );
  const [meetingDate, setMeetingDate] = useState(defaultMeetingDate);
  const [meetingStartTime, setMeetingStartTime] = useState(defaultStartTime);
  const [meetingEndTime, setMeetingEndTime] = useState(defaultEndTime);
  const [meetingKind, setMeetingKind] = useState(
    editingMeeting?.kind || "Meeting"
  );
  const [meetingOwnerId, setMeetingOwnerId] = useState(
    editingMeeting?.assigneeId || ""
  );
  const [meetingProjectId, setMeetingProjectId] = useState(
    editingMeeting?.projectId || ""
  );
  const [meetingDealId, setMeetingDealId] = useState(
    editingMeeting?.dealId || ""
  );
  const [meetingNotes, setMeetingNotes] = useState(
    editingMeeting?.notes || ""
  );

  // Task state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskProjectId, setTaskProjectId] = useState(projects[0]?._id || "");
  const [taskListId, setTaskListId] = useState(
    projects[0]?.lists?.[0]?._id || ""
  );
  const [taskStartDate, setTaskStartDate] = useState("");
  const [taskDueDate, setTaskDueDate] = useState(initialDateKey);
  const [taskPriority, setTaskPriority] = useState("Normal");
  const [taskAssigneeId, setTaskAssigneeId] = useState("");

  // Follow-up state
  const activeLeads = leads.filter((l) => !["Won", "Lost"].includes(l.stage));
  const [followupLeadId, setFollowupLeadId] = useState(
    activeLeads[0]?._id || leads[0]?._id || ""
  );
  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDescription, setFollowupDescription] = useState("");
  const [followupDueDate, setFollowupDueDate] = useState(initialDateKey);
  const [followupAssigneeId, setFollowupAssigneeId] = useState(
    activeLeads[0]?.assignedTo?._id || ""
  );

  if (!open) return null;

  const selectedProject =
    projects.find((p) => p._id === taskProjectId) || null;
  const availableLists = selectedProject?.lists || [];

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      if (tab === "meeting") {
        if (!meetingTitle.trim()) {
          throw new Error("Meeting title is required.");
        }
        if (!meetingDate) {
          throw new Error("Meeting date is required.");
        }
        const startAt = new Date(
          `${meetingDate}T${meetingStartTime || "09:00"}:00`
        );
        const endAt = new Date(
          `${meetingDate}T${meetingEndTime || "10:00"}:00`
        );
        if (endAt < startAt) {
          throw new Error("End time must follow start time.");
        }

        const payload = {
          title: meetingTitle.trim(),
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          kind: meetingKind,
          ownerId: meetingOwnerId || null,
          projectId: meetingProjectId || null,
          dealId: meetingDealId || null,
          notes: meetingNotes.trim(),
        };

        const url = isEditingMeeting
          ? `/api/calendar/${editingMeeting!.eventId}`
          : "/api/calendar";
        const method = isEditingMeeting ? "PATCH" : "POST";

        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not save meeting");

        await onSaved(
          isEditingMeeting ? "Meeting updated" : "Meeting scheduled"
        );
        onClose();
        return;
      }

      if (tab === "task") {
        if (!taskTitle.trim()) {
          throw new Error("Task title is required.");
        }
        if (!taskProjectId || !taskListId) {
          throw new Error("Select a project and list.");
        }
        if (taskStartDate && taskDueDate && taskDueDate < taskStartDate) {
          throw new Error("Due date must be on or after start date.");
        }

        const res = await fetch(`/api/projects/${taskProjectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "addTask",
            listId: taskListId,
            title: taskTitle.trim(),
            priority: taskPriority,
            assigneeId: taskAssigneeId || undefined,
            startDate: taskStartDate || undefined,
            dueDate: taskDueDate || undefined,
          }),
        });
        const updatedProject = await res.json();
        if (!res.ok) {
          throw new Error(updatedProject.error || "Could not create task");
        }

        await onSaved("Project task added to schedule");
        onClose();
        return;
      }

      // CRM follow-up
      if (!followupLeadId) {
        throw new Error("Select a deal/lead for this follow-up.");
      }
      if (!followupTitle.trim()) {
        throw new Error("Follow-up action title is required.");
      }
      if (!followupDueDate) {
        throw new Error("Follow-up due date is required.");
      }

      const res = await fetch(`/api/leads/${followupLeadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nextAction: {
            title: followupTitle.trim(),
            description: followupDescription.trim(),
            assignedTo: followupAssigneeId || "",
            dueDate: followupDueDate,
            status: "Pending",
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not schedule CRM follow-up");
      }

      await onSaved("CRM follow-up scheduled");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save item");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteMeeting() {
    if (!editingMeeting?.eventId) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`/api/calendar/${editingMeeting.eventId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not delete meeting");
      await onSaved("Meeting removed");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={isEditingMeeting ? "Edit meeting" : "Quick create event"}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <CalendarPlus size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {isEditingMeeting ? "Edit meeting" : "Schedule on calendar"}
              </h2>
              <p className="text-xs text-slate-400">
                {isEditingMeeting
                  ? "Update meeting details or reschedule"
                  : `Selected date: ${initialDateKey}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X size={16} />
          </button>
        </div>

        {!isEditingMeeting && (
          <div className="grid grid-cols-3 gap-1 border-b border-slate-100 bg-slate-50 p-2">
            <button
              type="button"
              onClick={() => {
                setTab("meeting");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                tab === "meeting"
                  ? "bg-white text-amber-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Users size={13} />
              Team meeting
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("task");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                tab === "task"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <ListTodo size={13} />
              Project task
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("followup");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                tab === "followup"
                  ? "bg-white text-emerald-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Handshake size={13} />
              CRM follow-up
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          {tab === "meeting" && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Meeting title
                </label>
                <input
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  placeholder="e.g., Weekly pipeline review"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Date
                  </label>
                  <input
                    type="date"
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Start time
                  </label>
                  <input
                    type="time"
                    value={meetingStartTime}
                    onChange={(e) => setMeetingStartTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    End time
                  </label>
                  <input
                    type="time"
                    value={meetingEndTime}
                    onChange={(e) => setMeetingEndTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Type
                  </label>
                  <select
                    value={meetingKind}
                    onChange={(e) => setMeetingKind(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    {["Meeting", "Client Call", "Demo", "Review", "Standup"].map(
                      (k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Owner
                  </label>
                  <select
                    value={meetingOwnerId}
                    onChange={(e) => setMeetingOwnerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    <option value="">Current user</option>
                    {members.map((m) => (
                      <option key={m._id} value={m._id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Project (optional)
                  </label>
                  <select
                    value={meetingProjectId}
                    onChange={(e) => setMeetingProjectId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Deal (optional)
                  </label>
                  <select
                    value={meetingDealId}
                    onChange={(e) => setMeetingDealId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    <option value="">None</option>
                    {leads.map((l) => (
                      <option key={l._id} value={l._id}>
                        {l.leadId} · {l.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={meetingNotes}
                  onChange={(e) => setMeetingNotes(e.target.value)}
                  placeholder="Agenda, attendees, or call link"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                />
              </div>
            </>
          )}

          {tab === "task" && (
            <>
              {!projects.length ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-800">
                  No active projects available. Create a project first to add
                  tasks.
                </p>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Task title
                    </label>
                    <input
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="e.g., Finalize architecture proposal"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Project
                      </label>
                      <select
                        value={taskProjectId}
                        onChange={(e) => {
                          const nextPid = e.target.value;
                          setTaskProjectId(nextPid);
                          const nextProj = projects.find(
                            (p) => p._id === nextPid
                          );
                          setTaskListId(nextProj?.lists?.[0]?._id || "");
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      >
                        {projects.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        List
                      </label>
                      <select
                        value={taskListId}
                        onChange={(e) => setTaskListId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      >
                        {availableLists.map((l) => (
                          <option key={l._id} value={l._id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Start date (optional, creates span)
                      </label>
                      <input
                        type="date"
                        value={taskStartDate}
                        onChange={(e) => setTaskStartDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Due date
                      </label>
                      <input
                        type="date"
                        value={taskDueDate}
                        onChange={(e) => setTaskDueDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Priority
                      </label>
                      <select
                        value={taskPriority}
                        onChange={(e) => setTaskPriority(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      >
                        {["Urgent", "High", "Normal", "Low"].map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Assignee
                      </label>
                      <select
                        value={taskAssigneeId}
                        onChange={(e) => setTaskAssigneeId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {tab === "followup" && (
            <>
              {!leads.length ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-800">
                  No deals/leads found yet.
                </p>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Deal / Lead
                    </label>
                    <select
                      value={followupLeadId}
                      onChange={(e) => {
                        setFollowupLeadId(e.target.value);
                        const found = leads.find(
                          (l) => l._id === e.target.value
                        );
                        if (found?.assignedTo?._id) {
                          setFollowupAssigneeId(found.assignedTo._id);
                        }
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                    >
                      {leads.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.leadId} · {l.title}
                          {l.companyName ? ` (${l.companyName})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Next action title
                    </label>
                    <input
                      value={followupTitle}
                      onChange={(e) => setFollowupTitle(e.target.value)}
                      placeholder="e.g., Send revised pricing proposal"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Due date
                      </label>
                      <input
                        type="date"
                        value={followupDueDate}
                        onChange={(e) => setFollowupDueDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Assigned to
                      </label>
                      <select
                        value={followupAssigneeId}
                        onChange={(e) => setFollowupAssigneeId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Notes (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={followupDescription}
                      onChange={(e) => setFollowupDescription(e.target.value)}
                      placeholder="Context for this follow-up"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                    />
                  </div>
                </>
              )}
            </>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
            {isEditingMeeting ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleDeleteMeeting}
                className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              >
                Delete meeting
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                Persists directly to workspace data
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  submitting ||
                  (tab === "task" && (!projects.length || !taskListId)) ||
                  (tab === "followup" && !leads.length)
                }
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting
                  ? "Saving…"
                  : isEditingMeeting
                    ? "Save changes"
                    : tab === "meeting"
                      ? "Schedule meeting"
                      : tab === "task"
                        ? "Create task"
                        : "Save follow-up"}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
