"use client";

import { useState } from "react";
import { ListTodo, X } from "lucide-react";

export type ProjectOption = {
  _id: string;
  name: string;
  lists: Array<{
    _id: string;
    name: string;
    tasks: Array<{ _id: string; code: string; title: string }>;
  }>;
};

export type TeamMember = {
  _id: string;
  name: string;
  role?: string;
};

export function HighlightToTaskModal({
  open,
  docId,
  docTitle,
  initialTitle,
  excerpt,
  initialProjectId,
  initialListId,
  projects,
  members,
  onClose,
  onCreated,
}: {
  open: boolean;
  docId: string;
  docTitle: string;
  initialTitle: string;
  excerpt: string;
  initialProjectId: string;
  initialListId: string;
  projects: ProjectOption[];
  members: TeamMember[];
  onClose: () => void;
  onCreated: (result: {
    projectId: string;
    listId: string;
    taskId: string;
    taskCode: string;
    title: string;
    excerpt: string;
    appendReference: boolean;
  }) => Promise<void>;
}) {
  const defaultProjectId =
    initialProjectId && projects.some((p) => p._id === initialProjectId)
      ? initialProjectId
      : projects[0]?._id || "";
  const defaultProject = projects.find((p) => p._id === defaultProjectId);
  const defaultListId =
    initialListId &&
    defaultProject?.lists.some((l) => l._id === initialListId)
      ? initialListId
      : defaultProject?.lists[0]?._id || "";

  const [title, setTitle] = useState(initialTitle);
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [listId, setListId] = useState(defaultListId);
  const [priority, setPriority] = useState("Normal");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [appendReference, setAppendReference] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const selectedProject = projects.find((p) => p._id === projectId) || null;
  const availableLists = selectedProject?.lists || [];

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setError("Task title is required.");
      return;
    }
    if (!projectId || !listId) {
      setError("Select a project and list for this task.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const description = [
        `Source document: ${docTitle} (/docs?docId=${docId})`,
        excerpt.trim() ? `\nExcerpt:\n> ${excerpt.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "addTask",
          listId,
          title: title.trim(),
          priority,
          assigneeId: assigneeId || undefined,
          dueDate: dueDate || undefined,
          description,
          sourceDocId: docId,
        }),
      });
      const updatedProject = await res.json();
      if (!res.ok) {
        throw new Error(updatedProject.error || "Could not create project task");
      }

      const targetList = (updatedProject.lists || []).find(
        (l: { _id: string }) => String(l._id) === listId
      );
      const tasks = targetList?.tasks || [];
      const createdTask =
        [...tasks]
          .reverse()
          .find((t: { title: string }) => t.title === title.trim()) ||
        tasks[tasks.length - 1];

      await onCreated({
        projectId,
        listId,
        taskId: String(createdTask?._id || ""),
        taskCode: String(createdTask?.code || ""),
        title: title.trim(),
        excerpt: excerpt.trim(),
        appendReference,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create task");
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
        aria-label="Convert selection to project task"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <ListTodo size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Create task from document
              </h2>
              <p className="text-xs text-slate-400">
                Keeps a bidirectional link to “{docTitle}”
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          {!projects.length ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-800">
              No active projects found. Create a project first in the Projects
              workspace before converting highlights into tasks.
            </p>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Task title
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter task title"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-400"
                />
              </div>

              {excerpt.trim() && (
                <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Source excerpt
                  </p>
                  <p className="mt-1 line-clamp-3 text-xs text-slate-600">
                    {excerpt}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Project
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => {
                      const nextPid = e.target.value;
                      setProjectId(nextPid);
                      const nextProject = projects.find(
                        (p) => p._id === nextPid
                      );
                      setListId(nextProject?.lists[0]?._id || "");
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    {projects.map((project) => (
                      <option key={project._id} value={project._id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    List
                  </label>
                  <select
                    value={listId}
                    onChange={(e) => setListId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    {availableLists.map((list) => (
                      <option key={list._id} value={list._id}>
                        {list.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    {["Urgent", "High", "Normal", "Low"].map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Assignee
                  </label>
                  <select
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    <option value="">Unassigned</option>
                    {members.map((member) => (
                      <option key={member._id} value={member._id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Due date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={appendReference}
                  onChange={(e) => setAppendReference(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                Annotate this document with a reference link to the new task
              </label>
            </>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !projects.length || !listId}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? "Creating task…" : "Create task"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
