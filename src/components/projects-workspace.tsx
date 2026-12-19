"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Columns3,
  ExternalLink,
  FileText,
  FolderKanban,
  GanttChartSquare,
  Layers,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import { TaskDrawer } from "@/components/task-drawer";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type Task = {
  _id: string;
  code: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  assigneeId?: string;
  parentId?: string;
  dependsOn?: string[];
  startDate?: string;
  dueDate?: string;
  estHours?: number;
  actualHours?: number;
  progress?: number;
  type: "epic" | "task" | "subtask" | string;
};

type ProjectList = {
  _id: string;
  name: string;
  tasks: Task[];
};

type Project = {
  _id: string;
  name: string;
  description?: string;
  ownerId?: string;
  memberIds?: string[];
  status?: string;
  lists: ProjectList[];
};

type Member = { _id: string; name: string; role?: string };
type WorkspaceView = "Table" | "Epics" | "Gantt" | "List" | "Kanban";

type EnrichedTask = Task & {
  projectId: string;
  projectName: string;
  listId: string;
  listName: string;
};

const statuses = ["To Do", "In Progress", "Review", "Blocked", "Done"];
const priorities = ["Urgent", "High", "Normal", "Low"];
const statusTone: Record<string, string> = {
  "To Do": "bg-slate-400",
  "In Progress": "bg-sky-500",
  Review: "bg-violet-500",
  Blocked: "bg-rose-500",
  Done: "bg-emerald-500",
};
const viewTabs: Array<{
  id: WorkspaceView;
  label: string;
  icon: typeof Table2;
}> = [
  { id: "Table", label: "List", icon: List },
  { id: "Kanban", label: "Board", icon: Columns3 },
  { id: "Epics", label: "Epics", icon: FolderKanban },
  { id: "Gantt", label: "Gantt", icon: GanttChartSquare },
];

async function request(url: string, method = "GET", data?: object) {
  const response = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed");
  return result;
}

function parseView(raw?: string): WorkspaceView {
  if (raw === "List") return "Table";
  if (
    raw === "Table" ||
    raw === "Epics" ||
    raw === "Gantt" ||
    raw === "Kanban"
  ) {
    return raw;
  }
  return "Table";
}

function getEpicProgress(epic: Task, allProjectTasks: Task[]) {
  const children = allProjectTasks.filter(
    (t) => String(t.parentId || "") === String(epic._id)
  );
  if (!children.length) {
    const pct = epic.status === "Done" ? 100 : epic.progress || 0;
    return { doneCount: epic.status === "Done" ? 1 : 0, total: 0, pct };
  }
  const doneCount = children.filter((c) => c.status === "Done").length;
  const pct = Math.round((doneCount / children.length) * 100);
  return { doneCount, total: children.length, pct };
}

export function ProjectsWorkspace({
  userId,
  userRole = "Member",
  initialProjectId = "",
  initialScope = "project",
  initialView = "",
}: {
  userId: string;
  userRole?: string;
  initialProjectId?: string;
  initialScope?: "project" | "all";
  initialView?: string;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<Member[]>([]);
  const [scope, setScope] = useState<"project" | "all">(initialScope);
  const [selected, setSelected] = useState(initialProjectId);
  const [view, setView] = useState<WorkspaceView>(() =>
    parseView(initialView)
  );

  const syncUrl = useCallback(
    (next: { scope?: "project" | "all"; projectId?: string; view?: WorkspaceView }) => {
      const nextScope = next.scope ?? scope;
      const nextProject = next.projectId ?? selected;
      const nextView = next.view ?? view;
      const params = new URLSearchParams();
      if (nextScope === "all") {
        params.set("scope", "all");
      } else if (nextProject) {
        params.set("projectId", nextProject);
      }
      params.set("view", nextView);
      router.replace(`/projects?${params.toString()}`, { scroll: false });
    },
    [router, scope, selected, view]
  );

  const [activeTask, setActiveTask] = useState<{
    projectId: string;
    listId: string;
    taskId: string;
  } | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterProjectId, setFilterProjectId] = useState("");
  const [filterEpicId, setFilterEpicId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [columns, setColumns] = useState<string[]>([
    "type",
    "parent",
    "status",
    "priority",
    "assignee",
    "startDate",
    "dueDate",
  ]);
  const [sort, setSort] = useState<
    Array<{ key: string; direction: "asc" | "desc" }>
  >([]);
  const [loadedViewScope, setLoadedViewScope] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [accessOpen, setAccessOpen] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  // Inline creation state (no window.prompt!)

  const [creatingProjectInline, setCreatingProjectInline] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [creatingListInline, setCreatingListInline] = useState(false);
  const [newListTitle, setNewListTitle] = useState("");

  const load = useCallback(async () => {
    try {
      const [data, team] = await Promise.all([
        request("/api/projects"),
        request("/api/team"),
      ]);
      setProjects(data);
      setUsers(team);
      setSelected((current) => {
        if (
          current &&
          data.some((p: Project) => p._id === current)
        ) {
          return current;
        }
        return data[0]?._id || "";
      });
    } catch (error) {
      setMessage((error as Error).message);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  // Load saved view config only when in single-project mode without explicit ?view=
  useEffect(() => {
    if (scope !== "project" || !selected) return;
    let current = true;
    const timer = window.setTimeout(() => {
      if (!current) return;
      setLoadedViewScope("");
      request(
        `/api/view-configs?scopeType=project&scopeId=${encodeURIComponent(selected)}`
      )
        .then((config) => {
          if (!current) return;
          if (!initialView && config.activeView) {
            setView(parseView(config.activeView));
          }
          if (config.filters?.search) setSearch(String(config.filters.search));
          if (Array.isArray(config.columns) && config.columns.length) {
            setColumns(config.columns);
          }
          if (Array.isArray(config.sort)) setSort(config.sort);
          setLoadedViewScope(selected);
        })
        .catch(() => {
          if (current) setLoadedViewScope(selected);
        });
    }, 0);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [selected, scope, userId, initialView]);

  useEffect(() => {
    if (scope !== "project" || !selected || loadedViewScope !== selected) {
      return;
    }
    const timer = window.setTimeout(() => {
      void request("/api/view-configs", "PUT", {
        scopeType: "project",
        scopeId: selected,
        activeView: view,
        filters: { search },
        sort,
        columns,
      }).catch(() => {});
    }, 300);
    return () => window.clearTimeout(timer);
  }, [scope, selected, loadedViewScope, view, search, sort, columns]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const project = projects.find((item) => item._id === selected) || null;
  const activeProjects = useMemo(() => {
    if (scope === "all") {
      return filterProjectId
        ? projects.filter((p) => p._id === filterProjectId)
        : projects;
    }
    return project ? [project] : [];
  }, [scope, projects, project, filterProjectId]);

  const allEnrichedTasks = useMemo<EnrichedTask[]>(() => {
    return activeProjects.flatMap((proj) =>
      (proj.lists || []).flatMap((list) =>
        (list.tasks || []).map((task) => ({
          ...task,
          projectId: proj._id,
          projectName: proj.name,
          listId: list._id,
          listName: list.name,
        }))
      )
    );
  }, [activeProjects]);

  const epicsByProject = useMemo(() => {
    const map = new Map<string, EnrichedTask[]>();
    for (const proj of projects) {
      const epics = (proj.lists || []).flatMap((list) =>
        (list.tasks || [])
          .filter((t) => t.type === "epic")
          .map((t) => ({
            ...t,
            projectId: proj._id,
            projectName: proj.name,
            listId: list._id,
            listName: list.name,
          }))
      );
      map.set(proj._id, epics);
    }
    return map;
  }, [projects]);

  const allVisibleEpics = useMemo(() => {
    return activeProjects.flatMap(
      (proj) => epicsByProject.get(proj._id) || []
    );
  }, [activeProjects, epicsByProject]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEnrichedTasks
      .filter((task) => {
        if (filterStatus && task.status !== filterStatus) return false;
        if (
          filterEpicId &&
          task._id !== filterEpicId &&
          String(task.parentId || "") !== filterEpicId
        ) {
          return false;
        }
        if (q) {
          const hay = `${task.title} ${task.code} ${task.status} ${task.projectName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        for (const rule of sort) {
          const left = String(
            (a as unknown as Record<string, unknown>)[rule.key] || ""
          );
          const right = String(
            (b as unknown as Record<string, unknown>)[rule.key] || ""
          );
          const compared = left.localeCompare(right, undefined, {
            numeric: true,
          });
          if (compared) return rule.direction === "asc" ? compared : -compared;
        }
        return 0;
      });
  }, [allEnrichedTasks, filterStatus, filterEpicId, search, sort]);

  async function mutate(id: string, data: object, successMsg?: string) {
    setBusy(true);
    try {
      await request(`/api/projects/${id}`, "PATCH", data);
      await load();
      window.dispatchEvent(new Event("elq:workspace-refresh"));
      if (successMsg) setMessage(successMsg);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createProject(name: string) {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const created = await request("/api/projects", "POST", {
        name: name.trim(),
      });
      setNewProjectTitle("");
      setCreatingProjectInline(false);
      setScope("project");
      setSelected(created._id);
      await load();
      window.dispatchEvent(new Event("elq:workspace-refresh"));
      setMessage(`Project “${created.name}” created`);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addWorkItem(opts: {
    title: string;
    type?: "task" | "epic";
    parentId?: string;
    projectId?: string;
    listId?: string;
    status?: string;
  }) {
    const title = opts.title.trim();
    if (!title) return;

    const targetProjId =
      opts.projectId ||
      (scope === "all" ? projects[0]?._id : project?._id);
    const targetProj = projects.find((p) => p._id === targetProjId);
    if (!targetProj) {
      setMessage("Create or select a project first.");
      return;
    }
    let targetListId =
      opts.listId ||
      targetProj.lists[0]?._id;
    if (!targetListId) {
      const updated = await request(`/api/projects/${targetProj._id}`, "PATCH", {
        action: "addList",
        name: "List",
      });
      targetListId = updated.lists?.[updated.lists.length - 1]?._id;
    }
    if (!targetListId) {
      setMessage("Could not add a list to this project.");
      return;
    }

    const kind = opts.type || "task";
    await mutate(
      targetProj._id,
      {
        action: "addTask",
        listId: targetListId,
        title,
        type: kind,
        parentId: kind === "epic" ? undefined : opts.parentId || undefined,
        status: opts.status || "To Do",
      },
      kind === "epic" ? "Epic created" : "Task added"
    );
  }

  async function handleQuickAddForEpic(
    targetProjectId: string,
    targetListId: string,
    epicId: string,
    title: string
  ) {
    if (!title.trim()) return;
    await mutate(
      targetProjectId,
      {
        action: "addTask",
        listId: targetListId,
        title: title.trim(),
        type: "task",
        parentId: epicId,
      },
      "Task added to epic"
    );
  }

  function toggleColumn(key: string) {
    setColumns((current) =>
      current.includes(key)
        ? current.filter((c) => c !== key)
        : [...current, key]
    );
  }

  function exportTasks(format: "csv" | "json") {
    const rows = filteredTasks.map((task) => ({
      project: task.projectName,
      list: task.listName,
      code: task.code,
      type: task.type,
      title: task.title,
      parentEpic:
        (epicsByProject.get(task.projectId) || []).find(
          (e) => e._id === String(task.parentId || "")
        )?.title || "",
      status: task.status,
      priority: task.priority,
      assignee: users.find((u) => u._id === task.assigneeId)?.name || "",
      startDate: task.startDate || "",
      dueDate: task.dueDate || "",
      estimatedHours: task.estHours || 0,
      actualHours: task.actualHours || 0,
    }));
    const data =
      format === "json"
        ? JSON.stringify(rows, null, 2)
        : [
            Object.keys(
              rows[0] || {
                project: "",
                list: "",
                code: "",
                type: "",
                title: "",
                parentEpic: "",
                status: "",
                priority: "",
                assignee: "",
                startDate: "",
                dueDate: "",
                estimatedHours: "",
                actualHours: "",
              }
            ).join(","),
            ...rows.map((row) =>
              Object.values(row)
                .map((value) => {
                  const text = String(value);
                  return `"${(/^[=+@-]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
                })
                .join(",")
            ),
          ].join("\n");
    const blob = new Blob([data], {
      type: format === "json" ? "application/json" : "text/csv",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${scope === "all" ? "all-projects" : project?.name || "tasks"}.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  // Unified stats
  const totalEpics = allEnrichedTasks.filter((t) => t.type === "epic").length;
  const nonEpicTasks = allEnrichedTasks.filter((t) => t.type !== "epic");
  const doneCount = nonEpicTasks.filter((t) => t.status === "Done").length;
  const openCount = nonEpicTasks.length - doneCount;
  const overallPct = nonEpicTasks.length
    ? Math.round((doneCount / nonEpicTasks.length) * 100)
    : 0;

  const defaultAddProjectId =
    scope === "all" ? projects[0]?._id || "" : project?._id || "";

  const activeDrawerProject = activeTask
    ? projects.find((p) => p._id === activeTask.projectId)
    : null;

  return (
    <div className="space-y-4">
      {/* Top Project / Scope Header Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                scope === "all"
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Layers size={13} />
              All Projects
            </button>

            <select
              aria-label="Select project"
              value={scope === "project" ? selected : ""}
              onChange={(e) => {
                if (!e.target.value) {
                  setScope("all");
                } else {
                  setScope("project");
                  setSelected(e.target.value);
                  setFilterProjectId("");
                  setFilterEpicId("");
                }
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
            >
              <option value="">Switch to single project…</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  Project: {p.name}
                </option>
              ))}
            </select>

            {creatingProjectInline ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void createProject(newProjectTitle);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  autoFocus
                  value={newProjectTitle}
                  onChange={(e) => setNewProjectTitle(e.target.value)}
                  placeholder="Project name…"
                  className="rounded-lg border border-indigo-300 px-2.5 py-1 text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingProjectInline(false)}
                  className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setCreatingProjectInline(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600"
              >
                <Plus size={13} />
                New project
              </button>
            )}
          </div>

          {scope === "project" && project && (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/docs?projectId=${project._id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <FileText size={13} />
                Project Docs
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSelectedMembers((project.memberIds || []).map(String));
                  setAccessOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Users size={13} /> Access
              </button>
              {creatingListInline ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newListTitle.trim()) return;
                    void mutate(
                      project._id,
                      { action: "addList", name: newListTitle.trim() },
                      "List added"
                    );
                    setNewListTitle("");
                    setCreatingListInline(false);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    autoFocus
                    value={newListTitle}
                    onChange={(e) => setNewListTitle(e.target.value)}
                    placeholder="List name"
                    className="w-28 rounded-md border border-indigo-300 px-2 py-1 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-indigo-600 px-2 py-1 text-xs text-white"
                  >
                    Add
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingListInline(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <Plus size={13} />
                  Add list
                </button>
              )}
              <button
                type="button"
                aria-label="Rename project"
                title="Rename project"
                onClick={() => {
                  setRenameDraft(project.name);
                  setRenameOpen(true);
                }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
              >
                <MoreHorizontal size={14} />
              </button>
              <button
                type="button"
                aria-label={project.status === "Archived" ? "Restore project" : "Archive project"}
                title={project.status === "Archived" ? "Restore project" : "Archive project"}
                onClick={() => {
                  if (project.status === "Archived") {
                    void mutate(project._id, { action: "restore" }, "Project restored");
                    return;
                  }
                  setConfirmState({
                    title: "Archive project?",
                    description: `Archive ${project.name}? A Super Admin can restore it later.`,
                    confirmLabel: "Archive project",
                    onConfirm: () => {
                      setConfirmState(null);
                      void mutate(project._id, { action: "archive" }, "Project archived");
                    },
                  });
                }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
              >
                <Archive size={14} />
              </button>
              {userRole === "Super Admin" && (
                <button
                  type="button"
                  aria-label="Delete project"
                  title="Delete project permanently"
                  onClick={() => setConfirmState({
                    title: "Delete project permanently?",
                    description: `This permanently removes ${project.name}, its tasks, epics, and project documents. Only a Super Admin can do this.`,
                    confirmLabel: "Delete project",
                    onConfirm: async () => {
                      setBusy(true);
                      try {
                        await request(`/api/projects/${project._id}`, "DELETE");
                        setConfirmState(null);
                        setSelected("");
                        await load();
                        window.dispatchEvent(new Event("elq:workspace-refresh"));
                        setMessage("Project deleted");
                      } catch (error) {
                        setMessage((error as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    },
                  })}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Title + Unified Metrics + View Tabs */}
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {scope === "all"
                ? "All Projects · Epics & Tasks"
                : project?.name || "Projects"}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>{activeProjects.length} projects</span>
              <span>·</span>
              <span>{totalEpics} epics</span>
              <span>·</span>
              <span>{openCount} open</span>
              <span>·</span>
              <span className="font-medium text-emerald-600">
                {doneCount} done ({overallPct}%)
              </span>
              <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 sm:block">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${overallPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-1">
              {viewTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    view === tab.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <tab.icon size={13} />
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search & Filter Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <label className="relative min-w-[180px] flex-1 sm:max-w-xs">
            <Search
              size={13}
              className="absolute left-2.5 top-2.5 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, codes, epics…"
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-indigo-400"
            />
          </label>

          {scope === "all" && (
            <select
              aria-label="Filter by project"
              value={filterProjectId}
              onChange={(e) => {
                setFilterProjectId(e.target.value);
                setFilterEpicId("");
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by epic"
            value={filterEpicId}
            onChange={(e) => setFilterEpicId(e.target.value)}
            className="max-w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="">All epics</option>
            {allVisibleEpics.map((epic) => (
              <option key={epic._id} value={epic._id}>
                ⚡ {epic.title}
                {scope === "all" ? ` (${epic.projectName})` : ""}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {view === "Table" && (
            <div className="ml-auto flex items-center gap-1.5">
              <details className="relative">
                <summary className="cursor-pointer list-none rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50">
                  Columns
                </summary>
                <div className="absolute right-0 z-20 mt-1 w-40 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                  {[
                    ["type", "Type"],
                    ["parent", "Parent (Epic)"],
                    ["status", "Status"],
                    ["priority", "Priority"],
                    ["assignee", "Assignee"],
                    ["startDate", "Start date"],
                    ["dueDate", "Due date"],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={columns.includes(key)}
                        onChange={() => toggleColumn(key)}
                        className="accent-indigo-600"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </details>
              <button
                type="button"
                onClick={() => exportTasks("csv")}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
              >
                CSV
              </button>
              <button
                type="button"
                onClick={() => exportTasks("json")}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
              >
                JSON
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty State if zero projects exist */}
      {!projects.length ? (
        <div className="flex min-h-[380px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <FolderKanban size={22} />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            No projects yet
          </h2>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Create your first project to track Epics, tasks, and Gantt
            timelines.
          </p>
          <button
            type="button"
            onClick={() => setCreatingProjectInline(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus size={14} />
            Create project
          </button>
        </div>
      ) : (
        <>
          {/* View Body */}
          {view === "Table" ? (
            <JiraTableView
              tasks={filteredTasks}
              showProjectColumn={scope === "all"}
              columns={columns}
              users={users}
              epicsByProject={epicsByProject}
              projects={projects}
              defaultProjectId={defaultAddProjectId}
              onAdd={(title, type, parentId, projectId) =>
                void addWorkItem({ title, type, parentId, projectId })
              }
              onSort={(key) => {
                setSort((cur) => {
                  const existing = cur.find((r) => r.key === key);
                  const dir = existing?.direction === "asc" ? "desc" : "asc";
                  return [{ key, direction: dir }];
                });
              }}
              onUpdate={(task, data) =>
                void mutate(task.projectId, {
                  action: "updateTask",
                  listId: task.listId,
                  taskId: task._id,
                  ...data,
                })
              }
              onDelete={(task) => {
                setConfirmState({
                  title: "Delete task?",
                  description: `Delete ${task.title}? This cannot be undone.`,
                  confirmLabel: "Delete task",
                  onConfirm: () => {
                    setConfirmState(null);
                    void mutate(task.projectId, {
                      action: "deleteTask",
                      listId: task.listId,
                      taskId: task._id,
                    }, "Task deleted");
                  },
                });
              }}
              onOpenDrawer={(task) =>
                setActiveTask({
                  projectId: task.projectId,
                  listId: task.listId,
                  taskId: task._id,
                })
              }
            />
          ) : view === "Epics" ? (
            <EpicsBoardView
              projects={activeProjects}
              allTasks={allEnrichedTasks}
              filteredTasks={filteredTasks}
              users={users}
              showProjectBadge={scope === "all"}
              onUpdate={(task, data) =>
                void mutate(task.projectId, {
                  action: "updateTask",
                  listId: task.listId,
                  taskId: task._id,
                  ...data,
                })
              }
              onAddChild={(epic, title) =>
                void handleQuickAddForEpic(
                  epic.projectId,
                  epic.listId,
                  epic._id,
                  title
                )
              }
              onOpenDrawer={(task) =>
                setActiveTask({
                  projectId: task.projectId,
                  listId: task.listId,
                  taskId: task._id,
                })
              }
              onOpenGantt={() => setView("Gantt")}
            />
          ) : view === "Gantt" ? (
            <JiraGanttView
              projects={activeProjects}
              tasks={filteredTasks}
              showProjectHeaders={scope === "all"}
              onUpdate={(task, data) =>
                void mutate(task.projectId, {
                  action: "updateTask",
                  listId: task.listId,
                  taskId: task._id,
                  ...data,
                })
              }
              onOpenDrawer={(task) =>
                setActiveTask({
                  projectId: task.projectId,
                  listId: task.listId,
                  taskId: task._id,
                })
              }
            />
          ) : view === "Kanban" ? (
            <div className="flex gap-4 overflow-x-auto pb-3">
              {statuses.map((status) => {
                const cards = filteredTasks.filter((t) => t.status === status);
                return (
                  <div
                    key={status}
                    className="w-72 shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-slate-700">
                        {status}
                      </h2>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] text-slate-500">
                        {cards.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {cards.map((task) => {
                        const parentEpic = (
                          epicsByProject.get(task.projectId) || []
                        ).find((e) => e._id === String(task.parentId || ""));
                        return (
                          <article
                            key={task._id}
                            className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs"
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
                              <span>
                                {task.code}
                                {scope === "all" ? ` · ${task.projectName}` : ""}
                              </span>
                              {task.type === "epic" && (
                                <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[9px] font-semibold text-violet-700">
                                  EPIC
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveTask({
                                  projectId: task.projectId,
                                  listId: task.listId,
                                  taskId: task._id,
                                })
                              }
                              className="mt-1.5 block text-left text-xs font-medium text-slate-800 hover:text-indigo-600"
                            >
                              {task.title}
                            </button>
                            {parentEpic && (
                              <p className="mt-1.5 inline-flex items-center gap-1 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">
                                <Zap size={9} />
                                {parentEpic.title}
                              </p>
                            )}
                            <div className="mt-3 flex items-center justify-between">
                              <span
                                className={`text-[10px] ${
                                  task.priority === "Urgent" ||
                                  task.priority === "High"
                                    ? "text-rose-600"
                                    : "text-slate-400"
                                }`}
                              >
                                {task.priority}
                              </span>
                              <select
                                aria-label={`Move ${task.title}`}
                                value={task.status}
                                onChange={(e) =>
                                  void mutate(task.projectId, {
                                    action: "updateTask",
                                    listId: task.listId,
                                    taskId: task._id,
                                    status: e.target.value,
                                  })
                                }
                                className="max-w-28 rounded border border-slate-200 bg-white px-1.5 py-1 text-[10px]"
                              >
                                {statuses.map((opt) => (
                                  <option key={opt}>{opt}</option>
                                ))}
                              </select>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View */
            <div className="space-y-4">
              {activeProjects.map((proj) =>
                proj.lists.map((list) => {
                  const listTasks = filteredTasks.filter(
                    (t) => t.projectId === proj._id && t.listId === list._id
                  );
                  return (
                    <div
                      key={list._id}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      <div className="flex items-center justify-between bg-slate-50/80 px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <ChevronDown size={14} className="text-slate-400" />
                          <h2 className="text-xs font-semibold text-slate-800">
                            {scope === "all"
                              ? `${proj.name} · ${list.name}`
                              : list.name}
                          </h2>
                          <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] text-slate-500">
                            {listTasks.length}
                          </span>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {listTasks.map((task) => {
                          const projectEpics =
                            epicsByProject.get(task.projectId) || [];
                          return (
                            <div
                              key={task._id}
                              className="group flex flex-wrap items-center gap-2.5 px-4 py-2 hover:bg-slate-50/70"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  void mutate(task.projectId, {
                                    action: "updateTask",
                                    listId: task.listId,
                                    taskId: task._id,
                                    status:
                                      task.status === "Done"
                                        ? "To Do"
                                        : "Done",
                                  })
                                }
                                className={
                                  task.status === "Done"
                                    ? "text-emerald-500"
                                    : "text-slate-300 hover:text-indigo-500"
                                }
                              >
                                {task.status === "Done" ? (
                                  <Check size={15} />
                                ) : (
                                  <Circle size={15} />
                                )}
                              </button>
                              <span className="w-18 shrink-0 font-mono text-[10px] text-slate-400">
                                {task.code}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                                  task.type === "epic"
                                    ? "bg-violet-100 text-violet-700"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {task.type}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveTask({
                                    projectId: task.projectId,
                                    listId: task.listId,
                                    taskId: task._id,
                                  })
                                }
                                className={`min-w-32 flex-1 truncate text-left text-xs font-medium ${
                                  task.status === "Done"
                                    ? "text-slate-400 line-through"
                                    : "text-slate-800 hover:text-indigo-600"
                                }`}
                              >
                                {task.title}
                              </button>

                              {task.type !== "epic" && (
                                <select
                                  aria-label={`Parent epic for ${task.title}`}
                                  value={
                                    task.parentId ? String(task.parentId) : ""
                                  }
                                  onChange={(e) =>
                                    void mutate(task.projectId, {
                                      action: "updateTask",
                                      listId: task.listId,
                                      taskId: task._id,
                                      parentId: e.target.value,
                                    })
                                  }
                                  className="max-w-40 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600"
                                >
                                  <option value="">No Epic</option>
                                  {projectEpics.map((ep) => (
                                    <option key={ep._id} value={ep._id}>
                                      ⚡ {ep.title}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <select
                                value={task.status}
                                onChange={(e) =>
                                  void mutate(task.projectId, {
                                    action: "updateTask",
                                    listId: task.listId,
                                    taskId: task._id,
                                    status: e.target.value,
                                  })
                                }
                                className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                              >
                                {statuses.map((s) => (
                                  <option key={s}>{s}</option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                        {!listTasks.length && (
                          <p className="px-4 py-4 text-xs text-slate-400">
                            No tasks in this list matching filters.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {message && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 max-w-sm rounded-lg bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          {message}
          <button
            type="button"
            className="ml-4 text-slate-300"
            onClick={() => setMessage("")}
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTask && activeDrawerProject && (
        <TaskDrawer
          projectId={activeTask.projectId}
          listId={activeTask.listId}
          taskId={activeTask.taskId}
          members={users}
          tasks={activeDrawerProject.lists.flatMap((list) =>
            list.tasks.map((task) => ({
              _id: task._id,
              code: task.code,
              title: task.title,
              status: task.status,
              type: task.type,
            }))
          )}
          onClose={() => setActiveTask(null)}
          onChanged={() => void load()}
        />
      )}

      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          busy={busy}
          onCancel={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}

      {renameOpen && project && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/35 p-4">
          <section role="dialog" aria-modal="true" aria-label="Rename project" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-sm font-semibold text-slate-900">Rename project</h2>
            <form onSubmit={(event) => {
              event.preventDefault();
              const name = renameDraft.trim();
              if (!name) return;
              setRenameOpen(false);
              void mutate(project._id, { action: "rename", name }, "Project renamed");
            }} className="mt-4 space-y-4">
              <input autoFocus value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRenameOpen(false)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">Cancel</button>
                <button disabled={busy || !renameDraft.trim()} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">Save name</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {accessOpen && project && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/35 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setAccessOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-label="Project access" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-sm font-semibold text-slate-900">Project access</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">People added here can manage project work. Only a Super Admin can permanently delete the project.</p>
            <div className="mt-4 max-h-72 space-y-1 overflow-y-auto">
              {users.filter((member) => member.role !== "Sales Rep").map((member) => {
                const checked = selectedMembers.includes(member._id) || String(project.ownerId || "") === member._id;
                return (
                  <label key={member._id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
                    <input type="checkbox" checked={checked} disabled={String(project.ownerId || "") === member._id} onChange={(event) => setSelectedMembers((current) => event.target.checked ? [...new Set([...current, member._id])] : current.filter((id) => id !== member._id))} className="h-4 w-4 accent-indigo-600" />
                    <span className="min-w-0 flex-1 text-xs font-medium text-slate-700">{member.name}</span>
                    {String(project.ownerId || "") === member._id && <span className="text-[10px] text-slate-400">Owner</span>}
                  </label>
                );
              })}
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button type="button" onClick={() => setAccessOpen(false)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">Cancel</button>
              <button type="button" disabled={busy} onClick={() => { void mutate(project._id, { action: "setMembers", memberIds: selectedMembers }, "Project access updated"); setAccessOpen(false); }} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">Save access</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function JiraTableView({
  tasks,
  showProjectColumn,
  columns,
  users,
  epicsByProject,
  projects,
  defaultProjectId,
  onAdd,
  onSort,
  onUpdate,
  onDelete,
  onOpenDrawer,
}: {
  tasks: EnrichedTask[];
  showProjectColumn: boolean;
  columns: string[];
  users: Member[];
  epicsByProject: Map<string, EnrichedTask[]>;
  projects: Project[];
  defaultProjectId: string;
  onAdd: (title: string, type: "task" | "epic", parentId: string, projectId: string) => void;
  onSort: (key: string) => void;
  onUpdate: (task: EnrichedTask, data: object) => void;
  onDelete: (task: EnrichedTask) => void;
  onOpenDrawer: (task: EnrichedTask) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<"task" | "epic">("task");
  const [newProjectId, setNewProjectId] = useState(defaultProjectId);
  const [newParentId, setNewParentId] = useState("");
  const selectedProjectEpics = epicsByProject.get(newProjectId) || [];
  const visibleColumnCount =
    4 +
    Number(showProjectColumn) +
    columns.filter((column) =>
      ["type", "parent", "status", "priority", "assignee", "startDate", "dueDate"].includes(column)
    ).length;

  useEffect(() => {
    setNewProjectId(defaultProjectId);
    setNewParentId("");
  }, [defaultProjectId]);

  function submitNewItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newTitle.trim() || !newProjectId) return;
    onAdd(newTitle.trim(), newType, newType === "epic" ? "" : newParentId, newProjectId);
    setNewTitle("");
    setNewParentId("");
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="border-b border-slate-100 bg-slate-50/80 text-[10px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="w-8 px-3 py-2.5" />
              {showProjectColumn && (
                <th className="px-3 py-2.5 font-medium">Project</th>
              )}
              <th className="w-24 px-3 py-2.5 font-medium">
                <button
                  type="button"
                  onClick={() => onSort("code")}
                  className="hover:text-slate-700"
                >
                  Key
                </button>
              </th>
              {columns.includes("type") && (
                <th className="w-24 px-3 py-2.5 font-medium">Type</th>
              )}
              <th className="px-3 py-2.5 font-medium">
                <button
                  type="button"
                  onClick={() => onSort("title")}
                  className="hover:text-slate-700"
                >
                  Summary
                </button>
              </th>
              {columns.includes("parent") && (
                <th className="w-44 px-3 py-2.5 font-medium">Parent (Epic)</th>
              )}
              {columns.includes("status") && (
                <th className="w-32 px-3 py-2.5 font-medium">
                  <button
                    type="button"
                    onClick={() => onSort("status")}
                    className="hover:text-slate-700"
                  >
                    Status
                  </button>
                </th>
              )}
              {columns.includes("priority") && (
                <th className="w-24 px-3 py-2.5 font-medium">Priority</th>
              )}
              {columns.includes("assignee") && (
                <th className="w-32 px-3 py-2.5 font-medium">Assignee</th>
              )}
              {columns.includes("startDate") && (
                <th className="w-32 px-3 py-2.5 font-medium">Start</th>
              )}
              {columns.includes("dueDate") && (
                <th className="w-32 px-3 py-2.5 font-medium">Due</th>
              )}
              <th className="w-16 px-3 py-2.5 text-right font-medium">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tasks.map((task) => {
              const projectEpics = (
                epicsByProject.get(task.projectId) || []
              ).filter((e) => e._id !== task._id);
              const isEditing = editingId === task._id;
              return (
                <tr key={task._id} className="group hover:bg-slate-50/70">
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      aria-label={`Toggle ${task.title} done`}
                      onClick={() =>
                        onUpdate(task, {
                          status: task.status === "Done" ? "To Do" : "Done",
                        })
                      }
                      className={
                        task.status === "Done"
                          ? "text-emerald-500"
                          : "text-slate-300 hover:text-indigo-500"
                      }
                    >
                      {task.status === "Done" ? (
                        <Check size={14} />
                      ) : (
                        <Circle size={14} />
                      )}
                    </button>
                  </td>
                  {showProjectColumn && (
                    <td className="px-3 py-2">
                      <span className="inline-block max-w-28 truncate rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {task.projectName}
                      </span>
                    </td>
                  )}
                  <td className="px-3 py-2 font-mono text-[10px] text-slate-400">
                    {task.code}
                  </td>
                  {columns.includes("type") && (
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Type for ${task.title}`}
                        value={task.type}
                        onChange={(e) =>
                          onUpdate(task, { type: e.target.value })
                        }
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase outline-none ${
                          task.type === "epic"
                            ? "bg-violet-100 text-violet-700"
                            : task.type === "subtask"
                              ? "bg-sky-50 text-sky-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <option value="task">Task</option>
                        <option value="epic">Epic</option>
                        <option value="subtask">Subtask</option>
                      </select>
                    </td>
                  )}
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      {isEditing ? (
                        <input
                          autoFocus
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={() => {
                            setEditingId(null);
                            if (
                              draftTitle.trim() &&
                              draftTitle.trim() !== task.title
                            ) {
                              onUpdate(task, { title: draftTitle.trim() });
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="w-full rounded border border-indigo-300 px-2 py-0.5 text-xs outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(task._id);
                            setDraftTitle(task.title);
                          }}
                          className={`truncate text-left font-medium ${
                            task.status === "Done"
                              ? "text-slate-400 line-through"
                              : "text-slate-800 hover:text-indigo-600"
                          }`}
                        >
                          {task.title}
                        </button>
                      )}
                      <button
                        type="button"
                        title="Open details"
                        onClick={() => onOpenDrawer(task)}
                        className="ml-auto shrink-0 rounded p-1 text-slate-300 opacity-0 hover:bg-indigo-50 hover:text-indigo-600 group-hover:opacity-100"
                      >
                        <ExternalLink size={12} />
                      </button>
                    </div>
                  </td>
                  {columns.includes("parent") && (
                    <td className="px-3 py-2">
                      {task.type === "epic" ? (
                        <span className="text-[10px] text-slate-300">—</span>
                      ) : (
                        <select
                          aria-label={`Parent epic for ${task.title}`}
                          value={task.parentId ? String(task.parentId) : ""}
                          onChange={(e) =>
                            onUpdate(task, { parentId: e.target.value })
                          }
                          className={`w-full rounded border px-2 py-1 text-[11px] outline-none ${
                            task.parentId
                              ? "border-violet-200 bg-violet-50/70 font-medium text-violet-700"
                              : "border-slate-200 bg-white text-slate-400"
                          }`}
                        >
                          <option value="">No Epic</option>
                          {projectEpics.map((ep) => (
                            <option key={ep._id} value={ep._id}>
                              ⚡ {ep.title}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  )}
                  {columns.includes("status") && (
                    <td className="px-3 py-2">
                      <select
                        value={task.status}
                        onChange={(e) =>
                          onUpdate(task, { status: e.target.value })
                        }
                        className={`rounded border px-2 py-1 text-[11px] font-medium outline-none ${
                          task.status === "Done"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : task.status === "Blocked"
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : task.status === "In Progress"
                                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        {statuses.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  )}
                  {columns.includes("priority") && (
                    <td className="px-3 py-2">
                      <select
                        value={task.priority}
                        onChange={(e) =>
                          onUpdate(task, { priority: e.target.value })
                        }
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600"
                      >
                        {priorities.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </td>
                  )}
                  {columns.includes("assignee") && (
                    <td className="px-3 py-2">
                      <select
                        value={task.assigneeId || ""}
                        onChange={(e) =>
                          onUpdate(task, { assigneeId: e.target.value })
                        }
                        className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600"
                      >
                        <option value="">Unassigned</option>
                        {users.map((u) => (
                          <option key={u._id} value={u._id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  {columns.includes("startDate") && (
                    <td className="px-3 py-2">
                      <input
                        type="date"
                        value={task.startDate?.slice(0, 10) || ""}
                        onChange={(e) =>
                          onUpdate(task, { startDate: e.target.value })
                        }
                        className="rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-500"
                      />
                    </td>
                  )}
                  {columns.includes("dueDate") && (
                    <td className="px-3 py-2">
                      <input
                        type="date"
                        value={task.dueDate?.slice(0, 10) || ""}
                        onChange={(e) =>
                          onUpdate(task, { dueDate: e.target.value })
                        }
                        className="rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-500"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        title="Open details"
                        onClick={() => onOpenDrawer(task)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => onDelete(task)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            <tr className="bg-slate-50/50">
              <td colSpan={visibleColumnCount} className="px-3 py-2">
                <form onSubmit={submitNewItem} className="flex flex-wrap items-center gap-2">
                  {showProjectColumn && (
                    <select
                      aria-label="New item project"
                      value={newProjectId}
                      onChange={(event) => {
                        setNewProjectId(event.target.value);
                        setNewParentId("");
                      }}
                      className="max-w-44 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600"
                    >
                      {projects.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
                    </select>
                  )}
                  <select
                    aria-label="New item type"
                    value={newType}
                    onChange={(event) => {
                      const nextType = event.target.value as "task" | "epic";
                      setNewType(nextType);
                      if (nextType === "epic") setNewParentId("");
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600"
                  >
                    <option value="task">Task</option>
                    <option value="epic">Epic</option>
                  </select>
                  {newType === "task" && (
                    <select
                      aria-label="New task parent epic"
                      value={newParentId}
                      onChange={(event) => setNewParentId(event.target.value)}
                      className="max-w-52 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600"
                    >
                      <option value="">No parent epic</option>
                      {selectedProjectEpics.map((epic) => <option key={epic._id} value={epic._id}>{epic.title}</option>)}
                    </select>
                  )}
                  <input
                    aria-label="New task or epic title"
                    value={newTitle}
                    onChange={(event) => setNewTitle(event.target.value)}
                    placeholder={newType === "epic" ? "Epic name..." : "Add a task..."}
                    className="min-w-[180px] flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-400"
                  />
                  <button
                    type="submit"
                    disabled={!newTitle.trim() || !newProjectId}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-40"
                  >
                    <Plus size={13} /> Add
                  </button>
                </form>
              </td>
            </tr>
            {!tasks.length && (
              <tr>
                <td
                  colSpan={visibleColumnCount}
                  className="px-4 py-10 text-center text-xs text-slate-400"
                >
                  No tasks or epics yet. Add one in the row below.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EpicsBoardView({
  projects,
  allTasks,
  filteredTasks,
  users,
  showProjectBadge,
  onUpdate,
  onAddChild,
  onOpenDrawer,
  onOpenGantt,
}: {
  projects: Project[];
  allTasks: EnrichedTask[];
  filteredTasks: EnrichedTask[];
  users: Member[];
  showProjectBadge: boolean;
  onUpdate: (task: EnrichedTask, data: object) => void;
  onAddChild: (epic: EnrichedTask, title: string) => void;
  onOpenDrawer: (task: EnrichedTask) => void;
  onOpenGantt: () => void;
}) {
  const [childDrafts, setChildDrafts] = useState<Record<string, string>>({});
  const epics = filteredTasks.filter((t) => t.type === "epic");
  const standaloneTasks = filteredTasks.filter(
    (t) =>
      t.type !== "epic" &&
      (!t.parentId || !allTasks.some((e) => e._id === String(t.parentId)))
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">
          {epics.length} {epics.length === 1 ? "epic" : "epics"} across{" "}
          {projects.length} {projects.length === 1 ? "project" : "projects"}
        </p>
        <button
          type="button"
          onClick={onOpenGantt}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
        >
          <GanttChartSquare size={13} />
          View Epics on Gantt
        </button>
      </div>

      {epics.map((epic) => {
        const projectTasks = allTasks.filter(
          (t) => t.projectId === epic.projectId
        );
        const children = projectTasks.filter(
          (t) => String(t.parentId || "") === epic._id
        );
        const { doneCount, total, pct } = getEpicProgress(epic, projectTasks);

        return (
          <section
            key={epic._id}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex items-center gap-1 rounded bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                  <Zap size={10} />
                  EPIC
                </span>
                {showProjectBadge && (
                  <span className="rounded bg-slate-200/70 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {epic.projectName}
                  </span>
                )}
                <span className="font-mono text-[10px] text-slate-400">
                  {epic.code}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenDrawer(epic)}
                  className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                >
                  {epic.title}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-32 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-emerald-700">
                    {total > 0 ? `${doneCount}/${total} · ${pct}%` : `${pct}%`}
                  </span>
                </div>

                <input
                  type="date"
                  aria-label={`${epic.title} start date`}
                  value={epic.startDate?.slice(0, 10) || ""}
                  onChange={(e) =>
                    onUpdate(epic, { startDate: e.target.value })
                  }
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500"
                />
                <input
                  type="date"
                  aria-label={`${epic.title} due date`}
                  value={epic.dueDate?.slice(0, 10) || ""}
                  onChange={(e) => onUpdate(epic, { dueDate: e.target.value })}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {children.map((child) => (
                <div
                  key={child._id}
                  className="flex flex-wrap items-center gap-3 px-4 py-2 hover:bg-slate-50/60"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(child, {
                        status: child.status === "Done" ? "To Do" : "Done",
                      })
                    }
                    className={
                      child.status === "Done"
                        ? "text-emerald-500"
                        : "text-slate-300 hover:text-indigo-500"
                    }
                  >
                    {child.status === "Done" ? (
                      <Check size={14} />
                    ) : (
                      <Circle size={14} />
                    )}
                  </button>
                  <span className="w-18 shrink-0 font-mono text-[10px] text-slate-400">
                    {child.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenDrawer(child)}
                    className={`min-w-32 flex-1 truncate text-left text-xs font-medium ${
                      child.status === "Done"
                        ? "text-slate-400 line-through"
                        : "text-slate-700 hover:text-indigo-600"
                    }`}
                  >
                    {child.title}
                  </button>
                  <select
                    value={child.status}
                    onChange={(e) =>
                      onUpdate(child, { status: e.target.value })
                    }
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  >
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    value={child.assigneeId || ""}
                    onChange={(e) =>
                      onUpdate(child, { assigneeId: e.target.value })
                    }
                    className="max-w-28 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600"
                  >
                    <option value="">Unassigned</option>
                    {users.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = childDrafts[epic._id] || "";
                  if (!val.trim()) return;
                  onAddChild(epic, val);
                  setChildDrafts((prev) => ({ ...prev, [epic._id]: "" }));
                }}
                className="flex items-center gap-2 bg-slate-50/30 px-4 py-2"
              >
                <Plus size={13} className="text-slate-400" />
                <input
                  value={childDrafts[epic._id] || ""}
                  onChange={(e) =>
                    setChildDrafts((prev) => ({
                      ...prev,
                      [epic._id]: e.target.value,
                    }))
                  }
                  placeholder={`Add task inside “${epic.title}” + Enter`}
                  className="flex-1 bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400"
                />
              </form>
            </div>
          </section>
        );
      })}

      {!epics.length && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12 text-center">
          <Zap size={22} className="mx-auto text-violet-400" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            No Epics yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Create an epic from the List view to start grouping tasks.
          </p>
        </div>
      )}

      {standaloneTasks.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600">
            Tasks without an Epic ({standaloneTasks.length})
          </div>
          <div className="divide-y divide-slate-100">
            {standaloneTasks.map((task) => {
              const projectEpics = allTasks.filter(
                (t) => t.projectId === task.projectId && t.type === "epic"
              );
              return (
                <div
                  key={task._id}
                  className="flex flex-wrap items-center gap-3 px-4 py-2"
                >
                  <span className="font-mono text-[10px] text-slate-400">
                    {task.code}
                  </span>
                  {showProjectBadge && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      {task.projectName}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenDrawer(task)}
                    className="flex-1 truncate text-left text-xs font-medium text-slate-700 hover:text-indigo-600"
                  >
                    {task.title}
                  </button>
                  <select
                    aria-label={`Assign ${task.title} to epic`}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        onUpdate(task, { parentId: e.target.value });
                      }
                    }}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600"
                  >
                    <option value="">Assign to Epic…</option>
                    {projectEpics.map((ep) => (
                      <option key={ep._id} value={ep._id}>
                        ⚡ {ep.title}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function JiraGanttView({
  projects,
  tasks,
  showProjectHeaders,
  onUpdate,
  onOpenDrawer,
}: {
  projects: Project[];
  tasks: EnrichedTask[];
  showProjectHeaders: boolean;
  onUpdate: (task: EnrichedTask, data: object) => void;
  onOpenDrawer: (task: EnrichedTask) => void;
}) {
  const [windowStart, setWindowStart] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [collapsedEpics, setCollapsedEpics] = useState<Record<string, boolean>>(
    {}
  );

  const days = useMemo(
    () =>
      Array.from(
        { length: 42 },
        (_, index) =>
          new Date(
            windowStart.getFullYear(),
            windowStart.getMonth(),
            windowStart.getDate() + index
          )
      ),
    [windowStart]
  );

  const offset = (value?: string) => {
    if (!value) return -1;
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    return Math.round((date.getTime() - windowStart.getTime()) / 86400000);
  };

  const today = offset(new Date().toISOString().slice(0, 10));

  function shiftWindow(deltaDays: number) {
    setWindowStart((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + deltaDays);
      return next;
    });
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftWindow(-14)}
            aria-label="Previous 2 weeks"
            className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              const d = new Date();
              d.setDate(1);
              d.setHours(0, 0, 0, 0);
              setWindowStart(d);
            }}
            className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            This month
          </button>
          <button
            type="button"
            onClick={() => shiftWindow(14)}
            aria-label="Next 2 weeks"
            className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
          >
            <ArrowRight size={14} />
          </button>
          <span className="ml-2 text-xs font-semibold text-slate-700">
            {days[0].toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
            })}{" "}
            –{" "}
            {days[41].toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-5 rounded bg-indigo-100 ring-1 ring-indigo-300">
              <span className="block h-full w-3 rounded-l bg-emerald-500" />
            </span>
            Epic (% Done fill)
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
            Task
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Done
          </span>
          <span className="inline-flex items-center gap-1 text-indigo-600">
            ◆ <span className="text-slate-500">Milestone</span>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[1380px]">
          {/* Timeline Header */}
          <div className="flex border-b border-slate-100 bg-slate-50/70">
            <div className="sticky left-0 z-[2] w-[420px] shrink-0 border-r border-slate-100 bg-slate-50/90 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Epic / Task · Start · Due
            </div>
            <div
              className="grid flex-1"
              style={{ gridTemplateColumns: "repeat(42, minmax(22px, 1fr))" }}
            >
              {days.map((day, index) => (
                <div
                  key={index}
                  className={`border-r border-slate-100 py-2 text-center text-[9px] ${
                    day.getDate() === 1
                      ? "font-semibold text-slate-700"
                      : "text-slate-400"
                  }`}
                >
                  {day.getDate() === 1
                    ? day.toLocaleDateString("en-IN", { month: "short" })
                    : day.getDate() % 5 === 0
                      ? day.getDate()
                      : ""}
                </div>
              ))}
            </div>
          </div>

          {/* Grouped Rows: Project -> Epics -> Child Tasks + Standalone Tasks */}
          {projects.map((proj) => {
            const projTasks = tasks.filter((t) => t.projectId === proj._id);
            if (!projTasks.length && showProjectHeaders) return null;

            const epics = projTasks.filter((t) => t.type === "epic");
            const epicIds = new Set(epics.map((e) => e._id));
            const standalone = projTasks.filter(
              (t) =>
                t.type !== "epic" &&
                (!t.parentId || !epicIds.has(String(t.parentId)))
            );

            return (
              <div key={proj._id}>
                {showProjectHeaders && (
                  <div className="sticky left-0 z-[1] border-b border-slate-100 bg-indigo-50/60 px-4 py-1.5 text-[11px] font-semibold text-indigo-800">
                    {proj.name}
                  </div>
                )}

                {epics.map((epic) => {
                  const children = projTasks.filter(
                    (t) => String(t.parentId || "") === epic._id
                  );
                  const { doneCount, total, pct } = getEpicProgress(
                    epic,
                    projTasks
                  );
                  const collapsed = Boolean(collapsedEpics[epic._id]);

                  // Rollup Epic dates from Epic + children
                  const candidateDates = [
                    epic.startDate,
                    epic.dueDate,
                    ...children.flatMap((c) => [c.startDate, c.dueDate]),
                  ].filter(Boolean) as string[];

                  let epicStartIdx = offset(epic.startDate || epic.dueDate);
                  let epicEndIdx = offset(epic.dueDate || epic.startDate);
                  if (candidateDates.length) {
                    const offsets = candidateDates
                      .map((d) => offset(d))
                      .filter((v) => !Number.isNaN(v));
                    const minOff = Math.min(...offsets);
                    const maxOff = Math.max(...offsets);
                    epicStartIdx = minOff;
                    epicEndIdx = maxOff;
                  }

                  const visible =
                    epicEndIdx >= 0 && epicStartIdx < 42 && candidateDates.length > 0;
                  const left = Math.max(0, epicStartIdx);
                  const right = Math.min(42, Math.max(left, epicEndIdx) + 1);

                  return (
                    <div key={epic._id}>
                      {/* Epic Parent Row */}
                      <div className="flex h-11 border-b border-slate-100 bg-violet-50/20">
                        <div className="sticky left-0 z-[1] flex w-[420px] shrink-0 items-center gap-1.5 border-r border-slate-100 bg-white px-3">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedEpics((prev) => ({
                                ...prev,
                                [epic._id]: !collapsed,
                              }))
                            }
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-100"
                          >
                            {collapsed ? (
                              <ChevronRight size={13} />
                            ) : (
                              <ChevronDown size={13} />
                            )}
                          </button>
                          <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[9px] font-semibold text-violet-700">
                            EPIC
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenDrawer(epic)}
                            title={epic.title}
                            className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-slate-800 hover:text-indigo-600"
                          >
                            {epic.title}
                          </button>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                            {total > 0 ? `${doneCount}/${total}` : `${pct}%`}
                          </span>
                          <input
                            aria-label={`${epic.title} start`}
                            type="date"
                            value={epic.startDate?.slice(0, 10) || ""}
                            onChange={(e) =>
                              onUpdate(epic, { startDate: e.target.value })
                            }
                            className="w-[98px] rounded border border-slate-100 px-1 py-0.5 text-[9px] text-slate-500"
                          />
                          <input
                            aria-label={`${epic.title} due`}
                            type="date"
                            value={epic.dueDate?.slice(0, 10) || ""}
                            onChange={(e) =>
                              onUpdate(epic, { dueDate: e.target.value })
                            }
                            className="w-[98px] rounded border border-slate-100 px-1 py-0.5 text-[9px] text-slate-500"
                          />
                        </div>

                        <div
                          className="relative grid flex-1"
                          style={{
                            gridTemplateColumns: "repeat(42, minmax(22px, 1fr))",
                          }}
                        >
                          {days.map((_, index) => (
                            <div
                              key={index}
                              className="border-r border-slate-100"
                            />
                          ))}
                          {today >= 0 && today < 42 && (
                            <div
                              className="pointer-events-none absolute bottom-0 top-0 z-[1] w-px bg-rose-400"
                              style={{ left: `${((today + 0.5) / 42) * 100}%` }}
                            />
                          )}
                          {visible && (
                            <div
                              title={`${epic.title}: ${doneCount}/${total} done (${pct}%)`}
                              className="absolute top-[10px] z-[2] flex h-6 items-center overflow-hidden rounded-md border border-indigo-300 bg-indigo-100/90 shadow-2xs"
                              style={{
                                left: `${(left / 42) * 100}%`,
                                width: `${(Math.max(1, right - left) / 42) * 100}%`,
                              }}
                            >
                              <div
                                className="h-full bg-emerald-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                              <span className="pointer-events-none absolute inset-x-1.5 truncate text-[10px] font-semibold text-slate-800">
                                {epic.title} · {pct}%
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Child Tasks under Epic */}
                      {!collapsed &&
                        children.map((task) => (
                          <GanttTaskRow
                            key={task._id}
                            task={task}
                            indented
                            days={days}
                            today={today}
                            offset={offset}
                            onUpdate={onUpdate}
                            onOpenDrawer={onOpenDrawer}
                          />
                        ))}
                    </div>
                  );
                })}

                {/* Standalone tasks */}
                {standalone.map((task) => (
                  <GanttTaskRow
                    key={task._id}
                    task={task}
                    indented={false}
                    days={days}
                    today={today}
                    offset={offset}
                    onUpdate={onUpdate}
                    onOpenDrawer={onOpenDrawer}
                  />
                ))}
              </div>
            );
          })}

          {!tasks.length && (
            <div className="py-12 text-center text-xs text-slate-400">
              No Epics or Tasks to display on the Gantt chart yet. Add work in
              the List view to see it here.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function GanttTaskRow({
  task,
  indented,
  days,
  today,
  offset,
  onUpdate,
  onOpenDrawer,
}: {
  task: EnrichedTask;
  indented: boolean;
  days: Date[];
  today: number;
  offset: (value?: string) => number;
  onUpdate: (task: EnrichedTask, data: object) => void;
  onOpenDrawer: (task: EnrichedTask) => void;
}) {
  const start = offset(task.startDate || task.dueDate);
  const finish = Math.max(start, offset(task.dueDate || task.startDate));
  const visible =
    Boolean(task.startDate || task.dueDate) && finish >= 0 && start < 42;
  const left = Math.max(0, start);
  const right = Math.min(42, finish + 1);
  const milestone = Boolean(task.dueDate && !task.startDate);

  return (
    <div className="flex h-10 border-b border-slate-100 last:border-0">
      <div
        className={`sticky left-0 z-[1] flex w-[420px] shrink-0 items-center gap-1.5 border-r border-slate-100 bg-white pr-3 ${
          indented ? "pl-8" : "pl-3"
        }`}
      >
        <span className="w-14 shrink-0 font-mono text-[9px] text-slate-400">
          {task.code}
        </span>
        <button
          type="button"
          onClick={() => onOpenDrawer(task)}
          title={task.title}
          className="min-w-0 flex-1 truncate text-left text-[11px] font-medium text-slate-700 hover:text-indigo-600"
        >
          {task.title}
        </button>
        <input
          aria-label={`${task.title} start date`}
          type="date"
          value={task.startDate?.slice(0, 10) || ""}
          onChange={(e) => onUpdate(task, { startDate: e.target.value })}
          className="w-[98px] rounded border border-slate-100 px-1 py-0.5 text-[9px] text-slate-500"
        />
        <input
          aria-label={`${task.title} due date`}
          type="date"
          value={task.dueDate?.slice(0, 10) || ""}
          onChange={(e) => onUpdate(task, { dueDate: e.target.value })}
          className="w-[98px] rounded border border-slate-100 px-1 py-0.5 text-[9px] text-slate-500"
        />
      </div>

      <div
        className="relative grid flex-1"
        style={{ gridTemplateColumns: "repeat(42, minmax(22px, 1fr))" }}
      >
        {days.map((_, index) => (
          <div key={index} className="border-r border-slate-100" />
        ))}
        {today >= 0 && today < 42 && (
          <div
            className="pointer-events-none absolute bottom-0 top-0 z-[1] w-px bg-rose-400"
            style={{ left: `${((today + 0.5) / 42) * 100}%` }}
          />
        )}
        {visible &&
          (milestone ? (
            <span
              title={`${task.title} milestone`}
              className="absolute top-[11px] z-[2] text-[13px] leading-none text-indigo-600"
              style={{
                left: `${((left + 0.5) / 42) * 100}%`,
                transform: "translateX(-50%)",
              }}
            >
              ◆
            </span>
          ) : (
            <div
              title={`${task.title}: ${task.status}`}
              className={`absolute top-[13px] z-[2] h-3.5 rounded-full ${
                task.status === "Done"
                  ? "bg-emerald-500"
                  : task.status === "Blocked"
                    ? "bg-rose-400"
                    : "bg-indigo-500"
              }`}
              style={{
                left: `${(left / 42) * 100}%`,
                width: `${(Math.max(1, right - left) / 42) * 100}%`,
              }}
            />
          ))}
      </div>
    </div>
  );
}
