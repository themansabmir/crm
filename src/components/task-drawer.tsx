"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  MessageCircle,
  X,
} from "lucide-react";

type Member = { _id: string; name: string };
type Task = {
  _id: string;
  code: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  priority: string;
  assigneeId?: string;
  startDate?: string;
  dueDate?: string;
  estHours?: number;
  actualHours?: number;
  progress?: number;
  parentId?: string;
  dependsOn?: string[];
  createdAt?: string;
  comments?: Array<{
    _id: string;
    body: string;
    authorId?: { name: string };
    createdAt: string;
  }>;
  activity?: Array<{
    _id: string;
    action: string;
    before?: string;
    after?: string;
    actorId?: { name: string };
    createdAt: string;
  }>;
};

type ProjectTask = {
  _id: string;
  code: string;
  title: string;
  status: string;
  type: string;
};

const fieldClass =
  "w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";

export function TaskDrawer({
  projectId,
  listId,
  taskId,
  members,
  tasks,
  onClose,
  onChanged,
}: {
  projectId: string;
  listId: string;
  taskId: string;
  members: Member[];
  tasks: ProjectTask[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [showDeps, setShowDeps] = useState(false);
  const [bottomTab, setBottomTab] = useState<"comments" | "activity">(
    "comments"
  );

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks/${taskId}`);
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not load task");
      }
      setTask(result.task);
      setError("");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  }, [projectId, taskId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/projects/${projectId}/tasks/${taskId}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load task");
        return result;
      })
      .then((result) => {
        if (!active) return;
        setTask(result.task);
        setShowDeps(Boolean(result.task?.dependsOn?.length));
        setError("");
      })
      .catch((reason) => {
        if (!active) return;
        setError((reason as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, taskId]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task) return;
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.entries());
    const dependencies = showDeps
      ? form.getAll("dependsOn").map(String).filter(Boolean)
      : task.dependsOn || [];

    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateTask",
          listId,
          taskId,
          ...data,
          parentId: String(data.parentId || ""),
          progress: Number(data.progress || 0),
          estHours: Number(data.estHours || 0),
          actualHours: Number(data.actualHours || 0),
          dependsOn: dependencies,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save task");
      onChanged();
      await load();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function addComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!comment.trim()) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "addComment",
          listId,
          taskId,
          body: comment,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add comment");
      setComment("");
      onChanged();
      await load();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const parentCandidates = tasks.filter(
    (item) => item._id !== taskId && item.type !== "subtask"
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/30"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        className="flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              {task?.code || "…"}
            </span>
            {task?.type && (
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  task.type === "epic"
                    ? "bg-violet-100 text-violet-700"
                    : task.type === "subtask"
                      ? "bg-sky-50 text-sky-700"
                      : "bg-indigo-50 text-indigo-700"
                }`}
              >
                {task.type}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task details"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={16} />
          </button>
        </header>

        {error && (
          <p
            role="alert"
            className="border-b border-rose-100 bg-rose-50 px-5 py-2 text-xs text-rose-700"
          >
            {error}
          </p>
        )}

        {loading || !task ? (
          <div className="flex-1 space-y-3 p-5">
            <div className="h-7 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-32 animate-pulse rounded-lg bg-slate-50" />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <form onSubmit={save} className="space-y-4 p-5">
              <input
                name="title"
                required
                defaultValue={task.title}
                placeholder="Task summary"
                className="w-full border-0 p-0 text-lg font-semibold tracking-tight text-slate-900 outline-none focus:ring-0"
              />

              <textarea
                name="description"
                defaultValue={task.description || ""}
                rows={3}
                placeholder="Add description or acceptance criteria…"
                className={`${fieldClass} resize-y leading-5`}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-[11px] font-medium text-slate-500">
                  Type
                  <select
                    name="type"
                    defaultValue={task.type}
                    className={`${fieldClass} mt-1`}
                  >
                    <option value="epic">Epic</option>
                    <option value="task">Task</option>
                    <option value="subtask">Subtask</option>
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Parent (Epic)
                  <select
                    name="parentId"
                    defaultValue={task.parentId ? String(task.parentId) : ""}
                    className={`${fieldClass} mt-1`}
                  >
                    <option value="">None</option>
                    {parentCandidates.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.type === "epic" ? "⚡ " : ""}
                        {item.code} · {item.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Status
                  <select
                    name="status"
                    defaultValue={task.status}
                    className={`${fieldClass} mt-1`}
                  >
                    {["To Do", "In Progress", "Review", "Blocked", "Done"].map(
                      (value) => (
                        <option key={value}>{value}</option>
                      )
                    )}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Priority
                  <select
                    name="priority"
                    defaultValue={task.priority}
                    className={`${fieldClass} mt-1`}
                  >
                    {["Urgent", "High", "Normal", "Low"].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Assignee
                  <select
                    name="assigneeId"
                    defaultValue={task.assigneeId || ""}
                    className={`${fieldClass} mt-1`}
                  >
                    <option value="">Unassigned</option>
                    {members.map((member) => (
                      <option key={member._id} value={member._id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Progress %
                  <input
                    name="progress"
                    type="number"
                    min="0"
                    max="100"
                    defaultValue={task.progress || 0}
                    className={`${fieldClass} mt-1`}
                  />
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Start date
                  <input
                    name="startDate"
                    type="date"
                    defaultValue={task.startDate?.slice(0, 10) || ""}
                    className={`${fieldClass} mt-1`}
                  />
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Due date
                  <input
                    name="dueDate"
                    type="date"
                    defaultValue={task.dueDate?.slice(0, 10) || ""}
                    className={`${fieldClass} mt-1`}
                  />
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Est. hours
                  <input
                    name="estHours"
                    type="number"
                    min="0"
                    step="0.25"
                    defaultValue={task.estHours || 0}
                    className={`${fieldClass} mt-1`}
                  />
                </label>

                <label className="text-[11px] font-medium text-slate-500">
                  Actual hours
                  <input
                    name="actualHours"
                    type="number"
                    min="0"
                    step="0.25"
                    defaultValue={task.actualHours || 0}
                    className={`${fieldClass} mt-1`}
                  />
                </label>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setShowDeps((v) => !v)}
                  className="flex w-full items-center justify-between text-[11px] font-medium text-slate-600"
                >
                  <span>
                    Dependencies ({task.dependsOn?.length || 0})
                  </span>
                  {showDeps ? (
                    <ChevronDown size={13} />
                  ) : (
                    <ChevronRight size={13} />
                  )}
                </button>
                {showDeps && (
                  <div className="mt-2">
                    <select
                      name="dependsOn"
                      multiple
                      defaultValue={(task.dependsOn || []).map(String)}
                      className={`${fieldClass} h-24`}
                    >
                      {tasks
                        .filter((item) => item._id !== task._id)
                        .map((item) => (
                          <option key={item._id} value={item._id}>
                            {item.code} · {item.title} ({item.status})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Check size={13} />
                  {saving ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>

            {/* Compact Comments / Activity Tabs */}
            <div className="border-t border-slate-100 px-5 py-4">
              <div className="flex items-center gap-4 border-b border-slate-100 pb-2 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setBottomTab("comments")}
                  className={`inline-flex items-center gap-1.5 pb-1 ${
                    bottomTab === "comments"
                      ? "border-b-2 border-indigo-600 text-indigo-700"
                      : "text-slate-500"
                  }`}
                >
                  <MessageCircle size={13} />
                  Comments ({task.comments?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab("activity")}
                  className={`inline-flex items-center gap-1.5 pb-1 ${
                    bottomTab === "activity"
                      ? "border-b-2 border-indigo-600 text-indigo-700"
                      : "text-slate-500"
                  }`}
                >
                  <Activity size={13} />
                  Activity ({task.activity?.length || 0})
                </button>
              </div>

              {bottomTab === "comments" ? (
                <div className="mt-3 space-y-2.5">
                  {task.comments?.map((item) => (
                    <article
                      key={item._id}
                      className="rounded-lg bg-slate-50 p-2.5"
                    >
                      <div className="flex justify-between gap-2 text-[10px]">
                        <span className="font-semibold text-slate-700">
                          {item.authorId?.name || "Team member"}
                        </span>
                        <time className="text-slate-400">
                          {new Date(item.createdAt).toLocaleString("en-IN")}
                        </time>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">
                        {item.body}
                      </p>
                    </article>
                  ))}
                  {!task.comments?.length && (
                    <p className="text-xs text-slate-400">No comments yet.</p>
                  )}
                  <form onSubmit={addComment} className="space-y-2 pt-1">
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={2}
                      placeholder="Write a comment…"
                      className={fieldClass}
                    />
                    <button
                      type="submit"
                      disabled={saving || !comment.trim()}
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Add comment
                    </button>
                  </form>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {task.activity
                    ?.slice()
                    .reverse()
                    .map((item) => (
                      <div
                        key={item._id}
                        className="border-l-2 border-slate-200 py-0.5 pl-3"
                      >
                        <p className="text-[11px] font-medium text-slate-700">
                          {item.actorId?.name || "Team member"} {item.action}
                        </p>
                        {(item.before || item.after) && (
                          <p className="break-words text-[10px] text-slate-400">
                            {item.before || "—"} → {item.after || "—"}
                          </p>
                        )}
                        <time className="text-[10px] text-slate-400">
                          {new Date(item.createdAt).toLocaleString("en-IN")}
                        </time>
                      </div>
                    ))}
                  {!task.activity?.length && (
                    <p className="text-xs text-slate-400">No activity yet.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {task && (
          <footer className="flex items-center gap-4 border-t border-slate-100 px-5 py-2.5 text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={11} />
              Created{" "}
              {task.createdAt
                ? new Date(task.createdAt).toLocaleDateString("en-IN")
                : "—"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock3 size={11} />
              Auto-logged to project
            </span>
          </footer>
        )}
      </section>
    </div>
  );
}
