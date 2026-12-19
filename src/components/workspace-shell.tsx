"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BookOpen,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Command,
  ContactRound,
  FileText,
  Layers,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Rows3,
  Search,
  Settings,
  Users,
  X,
} from "lucide-react";

type User = { name: string; role: string };
type Result = {
  id: string;
  title: string;
  detail: string;
  kind: string;
  href: string;
};
type SidebarProject = {
  _id: string;
  name: string;
  status?: string;
  lists?: Array<{ _id: string; name: string; tasks?: Array<{ _id: string }> }>;
};
type SidebarDoc = {
  _id: string;
  title: string;
  projectId?: string | null;
};

function WorkspaceShellInner({
  user,
  children,
}: {
  user: User;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const searchParams = useSearchParams();
  const activeProjectParam = searchParams.get("projectId") || "";
  const activeDocParam = searchParams.get("docId") || "";
  const activeScopeParam = searchParams.get("scope") || "";
  const activeViewParam = searchParams.get("view") || "";

  const [mobile, setMobile] = useState(false);
  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);

  const [projects, setProjects] = useState<SidebarProject[]>([]);
  const [docs, setDocs] = useState<SidebarDoc[]>([]);
  const [expandedProjects, setExpandedProjects] = useState<
    Record<string, boolean>
  >({});
  const [expandedSections, setExpandedSections] = useState({ crm: true, people: false });
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");

  const refreshSidebarData = useCallback(async () => {
    try {
      const [projRes, docsRes] = await Promise.all([
        fetch("/api/projects"),
        fetch("/api/docs"),
      ]);
      if (projRes.ok) {
        const projData = (await projRes.json()) as SidebarProject[];
        setProjects(projData);
      }
      if (docsRes.ok) {
        const docsData = (await docsRes.json()) as SidebarDoc[];
        setDocs(docsData);
      }
    } catch {
      // Non-blocking sidebar refresh
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshSidebarData();
    }, 0);
    const onRefresh = () => void refreshSidebarData();
    window.addEventListener("elq:workspace-refresh", onRefresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("elq:workspace-refresh", onRefresh);
    };
  }, [refreshSidebarData]);

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMobile(false);
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);

  useEffect(() => {
    if (query.trim().length < 2) {
      const timer = window.setTimeout(() => setResults([]), 0);
      return () => window.clearTimeout(timer);
    }
    const abort = new AbortController();
    const timer = window.setTimeout(
      () =>
        fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: abort.signal,
        })
          .then((response) => response.json())
          .then(setResults)
          .catch(() => {}),
      180
    );
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  async function handleCreateProject(event: React.FormEvent) {
    event.preventDefault();
    const name = newProjectName.trim();
    if (!name) return;
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const created = await res.json();
      if (!res.ok) return;
      setNewProjectName("");
      setCreatingProject(false);
      setExpandedProjects((prev) => ({ ...prev, [created._id]: true }));
      await refreshSidebarData();
      window.dispatchEvent(new Event("elq:workspace-refresh"));
      window.location.assign(`/projects?projectId=${created._id}`);
    } catch {
      // Ignore network errors here
    }
  }

  const railLinks = [
    { href: "/", name: "Home", icon: LayoutDashboard },
    { href: "/leads", name: "CRM", icon: BriefcaseBusiness },
    { href: "/projects?scope=all&view=Table", name: "Projects", icon: Rows3 },
    { href: "/calendar", name: "Calendar", icon: CalendarDays },
    { href: "/docs", name: "Docs", icon: BookOpen },
    { href: "/team", name: "Team", icon: Users },
    { href: "/settings", name: "Settings", icon: Settings },
  ];

  const docsByProject = new Map<string, SidebarDoc[]>();
  const generalDocs: SidebarDoc[] = [];
  for (const doc of docs) {
    if (doc.projectId) {
      const pid = String(doc.projectId);
      docsByProject.set(pid, [...(docsByProject.get(pid) || []), doc]);
    } else {
      generalDocs.push(doc);
    }
  }

  const isAllWork =
    path === "/projects" &&
    (activeScopeParam === "all" || !activeProjectParam);
  const headerTitle = isAllWork
    ? "All Work"
    : path === "/projects" && activeProjectParam
      ? projects.find((p) => p._id === activeProjectParam)?.name || "Projects"
      : railLinks.find((item) => item.href === path)?.name ||
        (path.startsWith("/leads/") ? "Deal details" : "Workspace");

  function spaceChildActive(
    hrefPath: string,
    opts?: { projectId?: string; view?: string; scope?: string }
  ) {
    if (path !== hrefPath) return false;
    if (opts?.scope === "all") {
      if (!(activeScopeParam === "all" || !activeProjectParam)) return false;
    } else if (opts?.projectId) {
      if (activeScopeParam === "all") return false;
      if (activeProjectParam !== opts.projectId) return false;
    }
    if (opts?.view) {
      const current = activeViewParam || "Table";
      if (opts.view === "Table") {
        return current === "Table" || current === "List";
      }
      return current === opts.view;
    }
    return true;
  }

  const sidebarWidth = treeCollapsed ? 62 : 298;

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-800">
      {/* Compact app rail and grouped workspace navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex border-r border-slate-200 bg-white transition-all ${
          mobile ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
        style={{ width: `${sidebarWidth}px` }}
      >
        {/* Slim Primary Rail */}
        <div className="flex w-[62px] shrink-0 flex-col items-center border-r border-slate-100 bg-slate-900 py-3 text-slate-300">
          <Link
            href="/"
            title="ElqoraLabs Home"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-sm font-bold text-white shadow-sm"
          >
            e
          </Link>

          <nav className="mt-4 flex flex-1 flex-col items-center gap-1 overflow-y-auto px-1.5">
            {railLinks.map((item) => {
              const Icon = item.icon;
              const active =
                path === item.href ||
                (item.href.startsWith("/projects?") && path === "/projects") ||
                (item.href === "/leads" && path.startsWith("/leads/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobile(false)}
                  title={item.name}
                  className={`flex w-12 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[9px] font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon size={16} />
                  <span className="truncate">{item.name}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto flex flex-col items-center gap-2 border-t border-slate-800 pt-3">
            <span
              title={`${user.name} (${user.role})`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/20 text-[10px] font-semibold text-indigo-200"
            >
              {user.name
                .split(" ")
                .map((part) => part[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </span>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                window.location.assign("/login");
              }}
              title="Log out"
              aria-label="Log out"
              className="rounded-md p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>

        {/* Projects and docs navigation panel */}
        {!treeCollapsed && (
          <div className="flex min-w-0 flex-1 flex-col bg-white">
            <div className="flex h-[60px] items-center justify-between border-b border-slate-100 px-3.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  elqoralabs
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  Home · CRM · Projects · Docs
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTreeCollapsed(true)}
                  title="Collapse sidebar"
                  className="hidden rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:block"
                >
                  <PanelLeftClose size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setMobile(false)}
                  className="rounded p-1 text-slate-400 md:hidden"
                  aria-label="Close menu"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-2.5">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-100"
              >
                <Search size={13} />
                <span className="truncate">Search workspace</span>
                <span className="ml-auto flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1 py-0.5 text-[9px]">
                  <Command size={9} />K
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-4">
              <Link
                href="/"
                onClick={() => setMobile(false)}
                className={`mb-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${path === "/" ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}
              >
                <LayoutDashboard size={14} /> Home
              </Link>

              <section className="mb-3">
                <button
                  type="button"
                  onClick={() => setExpandedSections((current) => ({ ...current, crm: !current.crm }))}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {expandedSections.crm ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <BriefcaseBusiness size={14} /> CRM
                </button>
                {expandedSections.crm && (
                  <div className="ml-5 mt-0.5 space-y-0.5 border-l border-slate-100 pl-2">
                    {[
                      ["/leads", "Deals", BriefcaseBusiness],
                      ["/accounts", "Accounts", Building2],
                      ["/contacts", "Contacts", ContactRound],
                    ].map(([href, label, Icon]) => {
                      const route = href as string;
                      const active = path === route || (route === "/leads" && path.startsWith("/leads/"));
                      const ItemIcon = Icon as typeof BriefcaseBusiness;
                      return (
                        <Link key={route} href={route} onClick={() => setMobile(false)} className={`flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${active ? "bg-slate-100 font-medium text-slate-900" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                          <ItemIcon size={12} /> {label as string}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>

              <div className="mb-3">
                <div className="mb-1 flex items-center justify-between px-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[.12em] text-slate-400">
                    Project Management
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingProject((v) => !v)}
                    title="New project"
                    className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                  >
                    <Plus size={13} />
                  </button>
                </div>

                {creatingProject && (
                  <form onSubmit={handleCreateProject} className="mb-2 px-1">
                    <input
                      autoFocus
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="Project name + Enter"
                      className="w-full rounded-md border border-indigo-300 px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                  </form>
                )}

                {/* Shared work across every project */}
                <div className="mb-1">
                  <Link
                    href="/projects?scope=all&view=Table"
                    onClick={() => setMobile(false)}
                    className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium ${
                      isAllWork
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Layers size={14} className="shrink-0 text-indigo-500" />
                    <span className="truncate">All Work</span>
                  </Link>
                </div>

                <div className="space-y-0.5">
                  {projects.map((proj, index) => {
                    const isProjectRoute =
                      path === "/projects" &&
                      activeScopeParam !== "all" &&
                      activeProjectParam === proj._id;
                    const isCalendarHere =
                      path === "/calendar" && activeProjectParam === proj._id;
                    const isDocInProject =
                      path === "/docs" && activeProjectParam === proj._id;
                    const isExpanded =
                      expandedProjects[proj._id] ??
                      (isProjectRoute || isDocInProject || isCalendarHere);
                    const projectDocs = docsByProject.get(proj._id) || [];
                    const taskCount = (proj.lists || []).reduce(
                      (sum, list) => sum + (list.tasks?.length || 0),
                      0
                    );
                    const childClass = (active: boolean) =>
                      `flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${
                        active
                          ? "bg-slate-100 font-medium text-slate-900"
                          : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                      }`;

                    return (
                      <div key={proj._id} className="rounded-lg">
                        <div
                          className={`group flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs ${
                            isProjectRoute || isDocInProject || isCalendarHere
                              ? "bg-indigo-50/80 font-medium text-indigo-800"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <button
                            type="button"
                            aria-label={`Toggle ${proj.name}`}
                            onClick={() =>
                              setExpandedProjects((prev) => ({
                                ...prev,
                                [proj._id]: !isExpanded,
                              }))
                            }
                            className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                          >
                            {isExpanded ? (
                              <ChevronDown size={13} />
                            ) : (
                              <ChevronRight size={13} />
                            )}
                          </button>

                          <Link
                            href={`/projects?projectId=${proj._id}&view=Table`}
                            onClick={() => setMobile(false)}
                            className="flex min-w-0 flex-1 items-center gap-2"
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-semibold ${
                                [
                                  "bg-violet-100 text-violet-700",
                                  "bg-emerald-100 text-emerald-700",
                                  "bg-amber-100 text-amber-700",
                                  "bg-sky-100 text-sky-700",
                                ][index % 4]
                              }`}
                            >
                              {proj.name.charAt(0).toUpperCase()}
                            </span>
                            <span className="truncate">{proj.name}</span>
                          </Link>

                          <span className={`text-[10px] ${proj.status === "Archived" ? "text-amber-600" : "text-slate-400"}`}>
                            {proj.status === "Archived" ? "Archived" : taskCount}
                          </span>
                        </div>

                        {isExpanded && (
                          <div className="ml-5 mt-0.5 space-y-0.5 border-l border-slate-100 pl-2">
                            <Link
                              href={`/projects?projectId=${proj._id}&view=Table`}
                              onClick={() => setMobile(false)}
                              className={childClass(
                                spaceChildActive("/projects", {
                                  projectId: proj._id,
                                  view: "Table",
                                })
                              )}
                            >
                              <ListTodo size={12} />
                              List
                            </Link>
                            <Link
                              href={`/calendar?projectId=${proj._id}`}
                              onClick={() => setMobile(false)}
                              className={childClass(isCalendarHere)}
                            >
                              <CalendarDays size={12} />
                              Calendar
                            </Link>
                            <Link
                              href={`/docs?projectId=${proj._id}`}
                              onClick={() => setMobile(false)}
                              className={childClass(
                                isDocInProject && !activeDocParam
                              )}
                            >
                              <BookOpen size={12} />
                              Docs
                            </Link>

                            {projectDocs.map((doc) => {
                              const isCurrentDoc =
                                path === "/docs" && activeDocParam === doc._id;
                              return (
                                <Link
                                  key={doc._id}
                                  href={`/docs?projectId=${proj._id}&docId=${doc._id}`}
                                  onClick={() => setMobile(false)}
                                  className={`flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${
                                    isCurrentDoc
                                      ? "bg-indigo-50 font-medium text-indigo-700"
                                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                  }`}
                                >
                                  <FileText
                                    size={12}
                                    className="shrink-0 text-sky-600"
                                  />
                                  <span className="truncate">{doc.title}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!projects.length && (
                    <button
                      type="button"
                      onClick={() => setCreatingProject(true)}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg border border-dashed border-slate-200 px-2.5 py-2 text-xs text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
                    >
                      <Plus size={13} />
                      New project
                    </button>
                  )}
                </div>
              </div>

              <Link
                href="/calendar"
                onClick={() => setMobile(false)}
                className={`mb-3 flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${path === "/calendar" ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}
              >
                <CalendarDays size={14} /> Calendar
              </Link>

              {/* General / Knowledge Base Docs */}
              <div className="border-t border-slate-100 pt-3">
                <div className="mb-1 flex items-center justify-between px-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[.12em] text-slate-400">
                    Docs
                  </span>
                  <Link
                    href="/docs"
                    title="Open Docs"
                    className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                  >
                    <BookOpen size={12} />
                  </Link>
                </div>
                <Link
                  href="/docs"
                  onClick={() => setMobile(false)}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${
                    path === "/docs" && !activeProjectParam
                      ? "bg-indigo-50 font-medium text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <BookOpen size={13} className="text-indigo-500" />
                  <span>All Docs</span>
                  <span className="ml-auto text-[10px] text-slate-400">
                    {docs.length}
                  </span>
                </Link>
                {generalDocs.slice(0, 6).map((doc) => (
                  <Link
                    key={doc._id}
                    href={`/docs?docId=${doc._id}`}
                    onClick={() => setMobile(false)}
                    className={`mt-0.5 flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${
                      path === "/docs" && activeDocParam === doc._id
                        ? "bg-indigo-50 font-medium text-indigo-700"
                        : "text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    <FileText size={12} className="shrink-0 text-slate-400" />
                    <span className="truncate">{doc.title}</span>
                  </Link>
                ))}
              </div>
              <section className="mt-3 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setExpandedSections((current) => ({ ...current, people: !current.people }))}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {expandedSections.people ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <Users size={14} /> People & Access
                </button>
                {expandedSections.people && (
                  <div className="ml-5 mt-0.5 space-y-0.5 border-l border-slate-100 pl-2">
                    <Link href="/team" onClick={() => setMobile(false)} className={`flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${path === "/team" ? "bg-slate-100 font-medium text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}>
                      <Users size={12} /> Team workload
                    </Link>
                    {user.role === "Super Admin" && (
                      <Link href="/users" onClick={() => setMobile(false)} className={`flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${path === "/users" ? "bg-slate-100 font-medium text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}>
                        <Users size={12} /> User management
                      </Link>
                    )}
                    <Link href="/settings" onClick={() => setMobile(false)} className={`flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${path === "/settings" ? "bg-slate-100 font-medium text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}>
                      <Settings size={12} /> Settings
                    </Link>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </aside>

      {mobile && (
        <button
          aria-label="Close menu"
          onClick={() => setMobile(false)}
          className="fixed inset-0 z-20 bg-slate-900/20 md:hidden"
        />
      )}

      <div
        className="min-h-screen transition-all"
        style={{
          paddingLeft: undefined,
        }}
      >
        <div className={treeCollapsed ? "md:pl-[62px]" : "md:pl-[298px]"}>
          <header className="sticky top-0 z-10 flex h-[60px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobile(true)}
                className="text-slate-500 md:hidden"
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
              {treeCollapsed && (
                <button
                  type="button"
                  onClick={() => setTreeCollapsed(false)}
                  title="Expand workspace sidebar"
                  className="hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:block"
                >
                  <PanelLeftOpen size={16} />
                </button>
              )}
              <span className="text-sm font-semibold text-slate-800">
                {headerTitle}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-400 hover:bg-slate-50 sm:flex"
              >
                <Search size={13} />
                Search anything
                <span className="ml-2 rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[9px]">
                  Ctrl K
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="rounded-md p-2 text-slate-500 sm:hidden"
                aria-label="Search"
              >
                <Search size={18} />
              </button>
            </div>
          </header>

          <main className="mx-auto max-w-[1800px] p-3 md:p-4">{children}</main>
        </div>
      </div>

      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/35 p-4 pt-[12vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSearchOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Search workspace"
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-5">
              <Search size={18} className="text-slate-400" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search deals, tasks, projects, and docs"
                className="h-14 min-w-0 flex-1 border-0 text-sm outline-none focus:ring-0"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="rounded border px-1.5 py-1 text-[10px] text-slate-400"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {query.length < 2 ? (
                <p className="px-3 py-8 text-center text-xs text-slate-400">
                  Type at least two characters to search.
                </p>
              ) : results.length ? (
                results.map((result) => (
                  <Link
                    key={`${result.kind}-${result.id}`}
                    href={result.href}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-slate-50"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <Search size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">
                        {result.title}
                      </span>
                      <span className="block truncate text-[11px] text-slate-400">
                        {result.kind} · {result.detail}
                      </span>
                    </span>
                    <Plus size={14} className="rotate-45 text-slate-300" />
                  </Link>
                ))
              ) : (
                <p className="px-3 py-8 text-center text-xs text-slate-400">
                  No matching workspace items.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function WorkspaceShell({
  user,
  children,
}: {
  user: User;
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f6f7fb]" />}>
      <WorkspaceShellInner user={user}>{children}</WorkspaceShellInner>
    </Suspense>
  );
}
