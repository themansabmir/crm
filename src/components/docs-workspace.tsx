"use client";

import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Clock3,
  Code2,
  Columns2,
  Eye,
  FileText,
  FolderKanban,
  Heading1,
  Heading2,
  Heading3,
  History,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Loader2,
  PenLine,
  Plus,
  Quote,
  Save,
  Search,
  Strikethrough,
  Table2,
  Trash2,
  Bold,
  Code,
  X,
} from "lucide-react";
import { editorHtmlToMarkdown, markdownToEditorHtml } from "@/lib/rich-text";
import { SafeMarkdown } from "@/app/docs/_components/safe-markdown";
import {
  DocVersion,
  VersionHistoryDrawer,
} from "@/app/docs/_components/version-history-drawer";
import {
  HighlightToTaskModal,
  ProjectOption,
  TeamMember,
} from "@/app/docs/_components/highlight-to-task-modal";

type LinkedTask = {
  _id?: string;
  taskId: string;
  projectId: string;
  listId: string;
  taskCode?: string;
  title: string;
  excerpt?: string;
};

type DocItem = {
  _id: string;
  title: string;
  contentMd: string;
  projectId?: string | null;
  listId?: string | null;
  taskId?: string | null;
  updatedAt: string;
  createdAt?: string;
  authorId?: { _id?: string; name?: string } | null;
  updatedBy?: { _id?: string; name?: string } | null;
  versions?: DocVersion[];
  versionCount?: number;
  linkedTasks?: LinkedTask[];
};

type EditorMode = "write" | "split" | "preview";
type SaveState = "saved" | "unsaved" | "saving" | "error";

async function api<T>(url: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data as T;
}

function cleanTaskTitle(raw: string) {
  return raw
    .trim()
    .replace(/^[-*]\s+\[[ xX]\]\s+/, "")
    .replace(/^[-*]\s+/, "")
    .replace(/^\d+\.\s+/, "")
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s+/, "")
    .split("\n")[0]
    .trim()
    .slice(0, 140);
}

export function DocsWorkspace({
  initialProjectId = "",
  initialDocId = "",
}: {
  initialProjectId?: string;
  initialDocId?: string;
} = {}) {
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [active, setActive] = useState<DocItem | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [requestedDocId, setRequestedDocId] = useState(initialDocId);
  const [mode, setMode] = useState<EditorMode>("split");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    text: string;
    tone: "info" | "error";
  } | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [taskModalState, setTaskModalState] = useState<{
    open: boolean;
    initialTitle: string;
    excerpt: string;
    lineIndex: number | null;
  }>({
    open: false,
    initialTitle: "",
    excerpt: "",
    lineIndex: null,
  });

  const [selectionExcerpt, setSelectionExcerpt] = useState("");
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const richEditorRef = useRef<HTMLDivElement | null>(null);
  const loadedDocSnapshotRef = useRef<{
    id: string;
    title: string;
    content: string;
  } | null>(null);
  const activeIdRef = useRef<string | null>(null);

  const showNotice = useCallback(
    (text: string, tone: "info" | "error" = "info") => {
      setNotice({ text, tone });
    },
    []
  );

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api<ProjectOption[]>("/api/projects"),
      api<TeamMember[]>("/api/team"),
    ])
      .then(([projectRows, teamRows]) => {
        if (!mounted) return;
        setProjects(projectRows);
        setMembers(teamRows);
      })
      .catch(() => {
        // Non-blocking if projects/team metadata cannot load
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadDocDetail = useCallback(async (id: string) => {
    try {
      const detail = await api<DocItem>(`/api/docs/${id}`);
      setActive((current) => (current && current._id === id ? detail : current));
      return detail;
    } catch {
      return null;
    }
  }, []);

  const loadDocs = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (projectFilter) params.set("projectId", projectFilter);
      const suffix = params.toString() ? `?${params.toString()}` : "";
      const result = await api<DocItem[]>(`/api/docs${suffix}`);
      setDocs(result);

      setActive((current) => {
        if (requestedDocId) {
          const requested = result.find((d) => d._id === requestedDocId);
          if (requested) return requested;
        }
        if (current) {
          const matching = result.find((d) => d._id === current._id);
          if (matching) {
            return {
              ...matching,
              versions: current.versions,
              linkedTasks: matching.linkedTasks || current.linkedTasks,
            };
          }
        }
        return result[0] || null;
      });
    } catch (error) {
      showNotice((error as Error).message, "error");
    }
  }, [query, projectFilter, requestedDocId, showNotice]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDocs();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loadDocs]);

  const selectDoc = useCallback(
    async (doc: DocItem | null) => {
      setActive(doc);
      if (!doc) {
        activeIdRef.current = null;
        loadedDocSnapshotRef.current = null;
        setTitle("");
        setContent("");
        setSaveState("saved");
        setSaveError("");
        return;
      }

      activeIdRef.current = doc._id;
      loadedDocSnapshotRef.current = {
        id: doc._id,
        title: doc.title,
        content: doc.contentMd,
      };
      setTitle(doc.title);
      setContent(doc.contentMd);
      setLastSavedAt(doc.updatedAt);
      setSaveState("saved");
      setSaveError("");
      setSelectionExcerpt("");

      const detail = await loadDocDetail(doc._id);
      if (detail && activeIdRef.current === doc._id) {
        loadedDocSnapshotRef.current = {
          id: detail._id,
          title: detail.title,
          content: detail.contentMd,
        };
      }
    },
    [loadDocDetail]
  );

  // Sync editor state when active document changes ID
  useEffect(() => {
    const nextId = active?._id || null;
    if (nextId !== activeIdRef.current) {
      void selectDoc(active);
    }
  }, [active, selectDoc]);

  const projectMap = useMemo(() => {
    const map = new Map<string, ProjectOption>();
    for (const p of projects) map.set(p._id, p);
    return map;
  }, [projects]);

  const resolveLocationLabel = useCallback(
    (doc: Pick<DocItem, "projectId" | "listId" | "taskId">) => {
      if (!doc.projectId) return "General";
      const project = projectMap.get(String(doc.projectId));
      if (!project) return "Project";
      const parts = [project.name];
      if (doc.listId) {
        const list = project.lists.find((l) => l._id === String(doc.listId));
        if (list) {
          parts.push(list.name);
          if (doc.taskId) {
            const task = list.tasks.find((t) => t._id === String(doc.taskId));
            if (task) parts.push(task.code || task.title);
          }
        }
      }
      return parts.join(" · ");
    },
    [projectMap]
  );

  const persistSave = useCallback(
    async (
      docId: string,
      nextTitle: string,
      nextContent: string,
      saveMode: "manual" | "autosave"
    ) => {
      if (!nextTitle.trim()) {
        setSaveState("error");
        setSaveError("Document title cannot be empty.");
        return;
      }

      setSaveState("saving");
      setSaveError("");
      if (saveMode === "manual") setBusy(true);

      try {
        const updated = await api<DocItem>(`/api/docs/${docId}`, "PATCH", {
          title: nextTitle.trim(),
          contentMd: nextContent,
          saveMode,
        });

        setDocs((prev) =>
          prev.map((item) =>
            item._id === docId
              ? {
                  ...item,
                  title: updated.title,
                  contentMd: updated.contentMd,
                  updatedAt: updated.updatedAt,
                  updatedBy: updated.updatedBy,
                  versionCount:
                    updated.versions?.length ?? item.versionCount ?? 0,
                  linkedTasks: updated.linkedTasks ?? item.linkedTasks,
                }
              : item
          )
        );

        if (activeIdRef.current === docId) {
          loadedDocSnapshotRef.current = {
            id: docId,
            title: updated.title,
            content: updated.contentMd,
          };
          setActive(updated);
          setLastSavedAt(updated.updatedAt);
          setSaveState("saved");
        }
        if (saveMode === "manual") {
          showNotice("Document saved");
        }
      } catch (error) {
        if (activeIdRef.current === docId) {
          setSaveState("error");
          setSaveError((error as Error).message);
        }
        if (saveMode === "manual") {
          showNotice((error as Error).message, "error");
        }
      } finally {
        if (saveMode === "manual") setBusy(false);
      }
    },
    [showNotice]
  );

  // Debounced autosave
  useEffect(() => {
    const snap = loadedDocSnapshotRef.current;
    if (!active || !snap || snap.id !== active._id) return;
    if (title === snap.title && content === snap.content) return;

    setSaveState("unsaved");
    const timer = window.setTimeout(() => {
      void persistSave(active._id, title, content, "autosave");
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [active, title, content, persistSave]);

  // Ctrl+S / Cmd+S manual save shortcut
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        if (!active) return;
        event.preventDefault();
        void persistSave(active._id, title, content, "manual");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, title, content, persistSave]);

  async function createDoc() {
    setBusy(true);
    try {
      const targetProjectId =
        projectFilter && projectFilter !== "none" ? projectFilter : null;
      const created = await api<DocItem>("/api/docs", "POST", {
        title: "Untitled document",
        contentMd: "",
        projectId: targetProjectId,
      });
      setRequestedDocId("");
      setDocs((prev) => [created, ...prev]);
      await selectDoc(created);
      showNotice("Created new document");
    } catch (error) {
      showNotice((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function importPages(files: FileList | null) {
    if (!files?.length) return;
    const pages = Array.from(files).filter((file) => /\.(html?|md|txt)$/i.test(file.name));
    if (!pages.length) {
      showNotice("Choose HTML, Markdown, or text pages to import.", "error");
      return;
    }
    setBusy(true);
    try {
      const imported: DocItem[] = [];
      for (const file of pages) {
        const source = await file.text();
        let pageTitle = file.name.replace(/\.(html?|md|txt)$/i, "").replace(/[-_]/g, " ");
        let contentMd = source;
        if (/\.html?$/i.test(file.name)) {
          const parsed = new DOMParser().parseFromString(source, "text/html");
          pageTitle = parsed.querySelector("h1")?.textContent?.trim() || parsed.title || pageTitle;
          contentMd = editorHtmlToMarkdown(parsed.body.innerHTML);
        }
        const created = await api<DocItem>("/api/docs", "POST", {
          title: pageTitle || "Imported page",
          contentMd,
          projectId: projectFilter && projectFilter !== "none" ? projectFilter : null,
        });
        imported.push(created);
      }
      setQuery("");
      setRequestedDocId("");
      setDocs((current) => [...imported, ...current]);
      await selectDoc(imported[0]);
      showNotice(`Imported ${imported.length} page${imported.length === 1 ? "" : "s"}.`);
    } catch (error) {
      void loadDocs();
      showNotice((error as Error).message, "error");
    } finally {
      setBusy(false);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  }

  async function updatePlacement(patch: {
    projectId?: string | null;
    listId?: string | null;
    taskId?: string | null;
  }) {
    if (!active) return;
    setBusy(true);
    try {
      const updated = await api<DocItem>(
        `/api/docs/${active._id}`,
        "PATCH",
        patch
      );
      setActive(updated);
      setDocs((prev) =>
        prev.map((d) => (d._id === updated._id ? { ...d, ...updated } : d))
      );
      showNotice("Document location updated");
    } catch (error) {
      showNotice((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteDoc() {
    if (!active) return;
    setBusy(true);
    try {
      await api(`/api/docs/${active._id}`, "DELETE");
      const remaining = docs.filter((d) => d._id !== active._id);
      setDocs(remaining);
      setDeleteOpen(false);
      await selectDoc(remaining[0] || null);
      showNotice("Document deleted");
    } catch (error) {
      showNotice((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function openHistory() {
    if (!active) return;
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const detail = await api<DocItem>(`/api/docs/${active._id}`);
      setActive(detail);
    } catch (error) {
      showNotice((error as Error).message, "error");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function restoreVersion(versionId: string) {
    if (!active) return;
    setRestoring(true);
    try {
      const updated = await api<DocItem>(`/api/docs/${active._id}`, "PATCH", {
        action: "restoreVersion",
        versionId,
      });
      loadedDocSnapshotRef.current = {
        id: updated._id,
        title: updated.title,
        content: updated.contentMd,
      };
      setActive(updated);
      setTitle(updated.title);
      setContent(updated.contentMd);
      setLastSavedAt(updated.updatedAt);
      setSaveState("saved");
      setDocs((prev) =>
        prev.map((d) => (d._id === updated._id ? { ...d, ...updated } : d))
      );
      showNotice("Snapshot restored (previous content backed up)");
    } catch (error) {
      showNotice((error as Error).message, "error");
    } finally {
      setRestoring(false);
    }
  }

  function applyFormatting(
    kind:
      | "h1"
      | "h2"
      | "h3"
      | "bold"
      | "italic"
      | "strike"
      | "code"
      | "codeblock"
      | "quote"
      | "ul"
      | "ol"
      | "checklist"
      | "table"
      | "link"
  ) {
    const editor = richEditorRef.current;
    if (!editor) return;
    editor.focus();
    const command = (name: string, value?: string) => document.execCommand(name, false, value);
    switch (kind) {
      case "h1": command("formatBlock", "H1"); break;
      case "h2": command("formatBlock", "H2"); break;
      case "h3": command("formatBlock", "H3"); break;
      case "bold": command("bold"); break;
      case "italic": command("italic"); break;
      case "strike": command("strikeThrough"); break;
      case "code": command("insertHTML", "<code>code</code>"); break;
      case "codeblock": command("insertHTML", "<pre><code>Write code here</code></pre><p><br></p>"); break;
      case "quote": command("formatBlock", "BLOCKQUOTE"); break;
      case "ul": command("insertUnorderedList"); break;
      case "ol": command("insertOrderedList"); break;
      case "checklist": command("insertHTML", "<ul><li>☐ Action item</li></ul><p><br></p>"); break;
      case "table": command("insertHTML", "<table><tbody><tr><th>Item</th><th>Owner</th><th>Status</th></tr><tr><td>Deliverable</td><td>Team</td><td>Pending</td></tr></tbody></table><p><br></p>"); break;
      case "link": command("insertHTML", '<a href="https://example.com">Link text</a>'); break;
    }
    setContent(editorHtmlToMarkdown(editor.innerHTML));
    updateSelectionState();
  }

  function updateSelectionState() {
    const text = window.getSelection()?.toString().trim() || "";
    setSelectionExcerpt(text);
  }

  function openHighlightToTaskFromEditor() {
    const selected = window.getSelection()?.toString().trim() || "";
    const lines = content.split("\n");
    const rawText = selected || lines[0] || "";
    const lineIndex = selected ? null : 0;

    setTaskModalState({
      open: true,
      initialTitle: cleanTaskTitle(rawText),
      excerpt: rawText,
      lineIndex,
    });
  }

  function toggleChecklistAtLine(lineIndex: number) {
    const lines = content.split("\n");
    const target = lines[lineIndex];
    if (target === undefined) return;
    if (/^\s*[-*]\s+\[ \]/.test(target)) {
      lines[lineIndex] = target.replace("[ ]", "[x]");
    } else if (/^\s*[-*]\s+\[[xX]\]/.test(target)) {
      lines[lineIndex] = target.replace(/\[[xX]\]/, "[ ]");
    }
    setContent(lines.join("\n"));
  }

  const activeProject = active?.projectId
    ? projectMap.get(String(active.projectId)) || null
    : null;
  const activeList =
    activeProject && active?.listId
      ? activeProject.lists.find((l) => l._id === String(active.listId)) || null
      : null;

  const wordCount = content.trim()
    ? content.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const versionCount =
    active?.versions?.length ?? active?.versionCount ?? 0;

  return (
    <div className="flex min-h-[calc(100vh-124px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:flex-row">
      {/* Left Sidebar: Docs list + Filters */}
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-100 bg-slate-50/60 lg:w-72 lg:border-b-0 lg:border-r">
        <div className="border-b border-slate-100 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen size={17} className="text-indigo-600" />
              <h1 className="text-sm font-semibold text-slate-800">Docs</h1>
            </div>
            <button
              type="button"
              title="New document"
              onClick={createDoc}
              disabled={busy}
              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
            >
              <Plus size={17} />
            </button>
            <button
              type="button"
              title="Import exported HTML, Markdown, or text pages"
              onClick={() => importInputRef.current?.click()}
              disabled={busy}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50"
            >
              <FileText size={16} />
            </button>
            <input
              ref={importInputRef}
              type="file"
              multiple
              accept=".html,.htm,.md,.txt"
              className="hidden"
              onChange={(event) => void importPages(event.target.files)}
              {...({ webkitdirectory: "" } as React.InputHTMLAttributes<HTMLInputElement> & { webkitdirectory?: string })}
            />
          </div>

          <label className="relative mt-3 block">
            <Search
              size={14}
              className="absolute left-3 top-2.5 text-slate-400"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search documents"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-400"
            />
          </label>

          <select
            aria-label="Filter documents by project"
            value={projectFilter}
            onChange={(event) => {
              setRequestedDocId("");
              setProjectFilter(event.target.value);
            }}
            className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 outline-none focus:border-indigo-400"
          >
            <option value="">All locations</option>
            <option value="none">General (unassigned)</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>
                Project: {project.name}
              </option>
            ))}
          </select>
        </div>

        <div className="max-h-72 flex-1 overflow-y-auto p-2 lg:max-h-none">
          {docs.map((doc) => {
            const isSelected = active?._id === doc._id;
            const location = resolveLocationLabel(doc);
            return (
              <button
                key={doc._id}
                type="button"
                onClick={() => void selectDoc(doc)}
                className={`mb-1 w-full rounded-lg p-3 text-left transition ${
                  isSelected
                    ? "bg-white shadow-sm ring-1 ring-slate-200"
                    : "hover:bg-white/80"
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileText
                    size={14}
                    className={
                      isSelected ? "shrink-0 text-indigo-600" : "shrink-0 text-slate-400"
                    }
                  />
                  <span className="truncate text-xs font-medium text-slate-800">
                    {doc.title}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 pl-[22px]">
                  <span
                    className={`inline-flex max-w-full items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      doc.projectId
                        ? "bg-indigo-50 text-indigo-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <FolderKanban size={10} className="shrink-0" />
                    <span className="truncate">{location}</span>
                  </span>
                </div>
                <p className="mt-1.5 truncate pl-[22px] text-[10px] text-slate-400">
                  {doc.contentMd || "No content yet"}
                </p>
                <p className="mt-1 pl-[22px] text-[10px] text-slate-400">
                  Edited{" "}
                  {new Date(doc.updatedAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                </p>
              </button>
            );
          })}

          {!docs.length && (
            <p className="px-3 py-6 text-center text-xs leading-5 text-slate-400">
              No matching documents. Create one to start your workspace
              knowledge base.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={createDoc}
          disabled={busy}
          className="m-3 flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-2.5 text-xs font-medium text-slate-600 hover:border-indigo-200 hover:text-indigo-600 disabled:opacity-50"
        >
          <Plus size={14} />
          New document
        </button>
      </aside>

      {/* Main Editor & Preview */}
      <main className="flex min-w-0 flex-1 flex-col">
        {active ? (
          <>
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 md:px-7">
              <div className="flex min-w-0 items-center gap-2 text-xs text-slate-400">
                <BookOpen size={14} className="shrink-0" />
                <span>Docs</span>
                <span>/</span>
                <span className="truncate font-medium text-slate-600">
                  {resolveLocationLabel(active)}
                </span>
                <span>/</span>
                <span className="truncate text-slate-800">{title || active.title}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Save status pill */}
                <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px]">
                  {saveState === "saving" && (
                    <>
                      <Loader2
                        size={12}
                        className="animate-spin text-indigo-600"
                      />
                      <span className="text-slate-600">Saving…</span>
                    </>
                  )}
                  {saveState === "saved" && (
                    <>
                      <CheckCircle2 size={12} className="text-emerald-600" />
                      <span className="text-slate-600">
                        Saved
                        {lastSavedAt
                          ? ` · ${new Date(lastSavedAt).toLocaleTimeString(
                              "en-IN",
                              { hour: "2-digit", minute: "2-digit" }
                            )}`
                          : ""}
                      </span>
                    </>
                  )}
                  {saveState === "unsaved" && (
                    <>
                      <Clock3 size={12} className="text-amber-600" />
                      <span className="text-amber-700">Unsaved changes</span>
                    </>
                  )}
                  {saveState === "error" && (
                    <>
                      <AlertCircle size={12} className="text-rose-600" />
                      <span
                        title={saveError}
                        className="max-w-36 truncate text-rose-700"
                      >
                        {saveError || "Save error"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void persistSave(active._id, title, content, "manual")
                        }
                        className="ml-1 font-semibold text-rose-700 underline"
                      >
                        Retry
                      </button>
                    </>
                  )}
                </div>

                {/* View mode switcher */}
                <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setMode("write")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                      mode === "write"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <PenLine size={12} />
                    Write
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("split")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                      mode === "split"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Columns2 size={12} />
                    Split
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("preview")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                      mode === "preview"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Eye size={12} />
                    Preview
                  </button>
                </div>

                <button
                  type="button"
                  onClick={openHistory}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <History size={14} />
                  History ({versionCount})
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  disabled={busy}
                  title="Delete document"
                  className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 size={15} />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void persistSave(active._id, title, content, "manual")
                  }
                  disabled={busy || saveState === "saving"}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Save size={14} />
                  {saveState === "saving" ? "Saving…" : "Save"}
                </button>
              </div>
            </div>

            {/* Title + Placement Controls */}
            <div className="border-b border-slate-100 px-5 py-5 md:px-8">
              <input
                aria-label="Document title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Untitled document"
                className="w-full border-0 p-0 text-2xl font-semibold tracking-tight text-slate-900 outline-none placeholder:text-slate-300 focus:ring-0 md:text-3xl"
              />

              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Clock3 size={13} />
                  <span>
                    Updated{" "}
                    {new Date(active.updatedAt).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                  {active.updatedBy?.name && (
                    <>
                      <span>·</span>
                      <span>by {active.updatedBy.name}</span>
                    </>
                  )}
                </div>

                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-400">
                    Placement:
                  </span>
                  <select
                    aria-label="Document project placement"
                    value={active.projectId ? String(active.projectId) : ""}
                    onChange={(e) =>
                      void updatePlacement({
                        projectId: e.target.value || null,
                        listId: null,
                        taskId: null,
                      })
                    }
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-indigo-400"
                  >
                    <option value="">General (no project)</option>
                    {projects.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  {activeProject && (
                    <select
                      aria-label="Document list placement"
                      value={active.listId ? String(active.listId) : ""}
                      onChange={(e) =>
                        void updatePlacement({
                          listId: e.target.value || null,
                          taskId: null,
                        })
                      }
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-indigo-400"
                    >
                      <option value="">Project root</option>
                      {activeProject.lists.map((list) => (
                        <option key={list._id} value={list._id}>
                          List: {list.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {activeList && (
                    <select
                      aria-label="Document task placement"
                      value={active.taskId ? String(active.taskId) : ""}
                      onChange={(e) =>
                        void updatePlacement({
                          taskId: e.target.value || null,
                        })
                      }
                      className="max-w-44 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-indigo-400"
                    >
                      <option value="">List level</option>
                      {activeList.tasks.map((task) => (
                        <option key={task._id} value={task._id}>
                          {task.code}: {task.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>

            {/* Formatting Toolbar */}
            {mode !== "preview" && (
              <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 bg-slate-50/70 px-5 py-2 md:px-8">
                <ToolbarBtn
                  label="Heading 1"
                  onClick={() => applyFormatting("h1")}
                  icon={<Heading1 size={14} />}
                />
                <ToolbarBtn
                  label="Heading 2"
                  onClick={() => applyFormatting("h2")}
                  icon={<Heading2 size={14} />}
                />
                <ToolbarBtn
                  label="Heading 3"
                  onClick={() => applyFormatting("h3")}
                  icon={<Heading3 size={14} />}
                />
                <span className="mx-1 h-4 w-px bg-slate-200" />
                <ToolbarBtn
                  label="Bold"
                  onClick={() => applyFormatting("bold")}
                  icon={<Bold size={14} />}
                />
                <ToolbarBtn
                  label="Italic"
                  onClick={() => applyFormatting("italic")}
                  icon={<Italic size={14} />}
                />
                <ToolbarBtn
                  label="Strikethrough"
                  onClick={() => applyFormatting("strike")}
                  icon={<Strikethrough size={14} />}
                />
                <ToolbarBtn
                  label="Inline code"
                  onClick={() => applyFormatting("code")}
                  icon={<Code size={14} />}
                />
                <span className="mx-1 h-4 w-px bg-slate-200" />
                <ToolbarBtn
                  label="Bullet list"
                  onClick={() => applyFormatting("ul")}
                  icon={<List size={14} />}
                />
                <ToolbarBtn
                  label="Numbered list"
                  onClick={() => applyFormatting("ol")}
                  icon={<ListOrdered size={14} />}
                />
                <ToolbarBtn
                  label="Checklist"
                  onClick={() => applyFormatting("checklist")}
                  icon={<CheckSquare size={14} />}
                />
                <span className="mx-1 h-4 w-px bg-slate-200" />
                <ToolbarBtn
                  label="Blockquote"
                  onClick={() => applyFormatting("quote")}
                  icon={<Quote size={14} />}
                />
                <ToolbarBtn
                  label="Code block"
                  onClick={() => applyFormatting("codeblock")}
                  icon={<Code2 size={14} />}
                />
                <ToolbarBtn
                  label="Table"
                  onClick={() => applyFormatting("table")}
                  icon={<Table2 size={14} />}
                />
                <ToolbarBtn
                  label="Link"
                  onClick={() => applyFormatting("link")}
                  icon={<Link2 size={14} />}
                />

                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openHighlightToTaskFromEditor}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      selectionExcerpt
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                        : "border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-indigo-600"
                    }`}
                  >
                    <ListTodo size={13} />
                    {selectionExcerpt ? "Selection → Task" : "Line → Task"}
                  </button>
                </div>
              </div>
            )}

            {/* Editor / Split / Preview Body */}
            <div
              className={`grid min-h-[440px] flex-1 ${
                mode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {mode !== "preview" && (
                <div
                  className={`flex flex-col ${
                    mode === "split"
                      ? "border-b border-slate-100 lg:border-b-0 lg:border-r"
                      : ""
                  }`}
                >
                  <RichTextEditor
                    ref={richEditorRef}
                    aria-label="Document content"
                    value={content}
                    onChange={setContent}
                    onSelectionChange={updateSelectionState}
                  />
                </div>
              )}

              {mode !== "write" && (
                <div className="overflow-y-auto bg-slate-50/30 px-5 py-5 md:px-8">
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <span>Document preview</span>
                    <span>Click checklists to toggle or convert to task</span>
                  </div>
                  <SafeMarkdown
                    content={content}
                    onToggleChecklist={toggleChecklistAtLine}
                    onConvertChecklistLine={(lineIndex, text) =>
                      setTaskModalState({
                        open: true,
                        initialTitle: cleanTaskTitle(text),
                        excerpt: text,
                        lineIndex,
                      })
                    }
                  />
                </div>
              )}
            </div>

            {/* Linked Tasks + Word Count Footer */}
            <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3 md:px-8">
              {Boolean(active.linkedTasks?.length) && (
                <div className="mb-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Tasks created from this doc:
                  </span>
                  {active.linkedTasks?.map((item, idx) => (
                    <Link
                      key={`${item.taskId}-${idx}`}
                      href={`/projects?projectId=${item.projectId}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-white px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
                    >
                      <ListTodo size={11} />
                      {item.taskCode && (
                        <span className="font-mono text-[10px] text-indigo-500">
                          {item.taskCode}
                        </span>
                      )}
                      <span className="max-w-44 truncate">{item.title}</span>
                    </Link>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {wordCount} {wordCount === 1 ? "word" : "words"} ·{" "}
                  {content.length} chars
                </span>
                <span>Ctrl+S to save a manual snapshot</span>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <BookOpen size={25} />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              Your team knowledge base
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Write and keep project notes, processes, and meeting summaries
              alongside your work.
            </p>
            <button
              type="button"
              onClick={createDoc}
              disabled={busy}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus size={16} />
              Create a document
            </button>
          </div>
        )}
      </main>

      {/* Version History Drawer */}
      {active && (
        <VersionHistoryDrawer
          open={historyOpen}
          loading={historyLoading}
          restoring={restoring}
          versions={active.versions || []}
          currentTitle={title || active.title}
          onClose={() => setHistoryOpen(false)}
          onRestore={restoreVersion}
        />
      )}

      {/* Highlight to Task Modal */}
      {active && taskModalState.open && (
        <HighlightToTaskModal
          open={taskModalState.open}
          docId={active._id}
          docTitle={title || active.title}
          initialTitle={taskModalState.initialTitle}
          excerpt={taskModalState.excerpt}
          initialProjectId={active.projectId ? String(active.projectId) : ""}
          initialListId={active.listId ? String(active.listId) : ""}
          projects={projects}
          members={members}
          onClose={() =>
            setTaskModalState({
              open: false,
              initialTitle: "",
              excerpt: "",
              lineIndex: null,
            })
          }
          onCreated={async ({
            projectId,
            listId,
            taskId,
            taskCode,
            title: taskTitle,
            excerpt,
            appendReference,
          }) => {
            if (taskId) {
              const updatedDoc = await api<DocItem>(
                `/api/docs/${active._id}`,
                "PATCH",
                {
                  action: "linkTask",
                  linkedTask: {
                    taskId,
                    projectId,
                    listId,
                    taskCode,
                    title: taskTitle,
                    excerpt,
                  },
                }
              );
              setActive(updatedDoc);
              setDocs((prev) =>
                prev.map((d) =>
                  d._id === updatedDoc._id ? { ...d, ...updatedDoc } : d
                )
              );
            }

            if (appendReference && taskModalState.lineIndex !== null) {
              const lines = content.split("\n");
              const targetLine = lines[taskModalState.lineIndex];
              if (
                targetLine !== undefined &&
                !targetLine.includes(`[${taskCode || "Task"}]`)
              ) {
                const badge = ` ([${taskCode || "Task"}](/projects?projectId=${projectId}))`;
                lines[taskModalState.lineIndex] = `${targetLine}${badge}`;
                setContent(lines.join("\n"));
              }
            }

            showNotice(
              `Task ${taskCode || ""} created and linked to this document`
            );
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteOpen && active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDeleteOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Delete document"
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Delete document
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Are you sure you want to permanently delete “{active.title}”?
                  Its saved snapshots will also be removed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={15} />
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={deleteDoc}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busy ? "Deleting…" : "Delete document"}
              </button>
            </div>
          </section>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg px-4 py-3 text-xs font-medium text-white shadow-lg ${
            notice.tone === "error" ? "bg-rose-600" : "bg-slate-900"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-white/75 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

const RichTextEditor = forwardRef<HTMLDivElement, {
  value: string;
  onChange: (value: string) => void;
  onSelectionChange: () => void;
  "aria-label": string;
}>(function RichTextEditor({ value, onChange, onSelectionChange, "aria-label": ariaLabel }, forwardedRef) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const previousValueRef = useRef<string | null>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (previousValueRef.current === value) {
      previousValueRef.current = null;
      return;
    }
    editor.innerHTML = markdownToEditorHtml(value);
    previousValueRef.current = value;
  }, [value]);

  function setEditorRef(node: HTMLDivElement | null) {
    editorRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  }

  function updateValue() {
    const editor = editorRef.current;
    if (!editor) return;
    const next = editorHtmlToMarkdown(editor.innerHTML);
    previousValueRef.current = next;
    onChange(next);
  }

  return (
    <div
      ref={setEditorRef}
      role="textbox"
      aria-label={ariaLabel}
      aria-multiline="true"
      contentEditable
      suppressContentEditableWarning
      onInput={updateValue}
      onKeyUp={onSelectionChange}
      onMouseUp={onSelectionChange}
      onPaste={(event) => {
        event.preventDefault();
        document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
        updateValue();
      }}
      data-placeholder="Start writing... use the toolbar for headings, lists, links, and tables."
      className="min-h-[420px] w-full flex-1 overflow-y-auto px-5 py-5 text-sm leading-7 text-slate-700 outline-none empty:before:pointer-events-none empty:before:text-slate-300 empty:before:content-[attr(data-placeholder)] md:px-8 [&_a]:text-indigo-600 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-indigo-300 [&_blockquote]:pl-4 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_h1]:my-4 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-slate-100 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-200 [&_td]:p-2 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:p-2 [&_th]:text-left"
    />
  );
});

function ToolbarBtn({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      title={label}
      aria-label={label}
      onClick={onClick}
      className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-indigo-600 hover:shadow-xs"
    >
      {icon}
    </button>
  );
}
