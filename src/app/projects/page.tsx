import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ProjectsWorkspace } from "@/components/projects-workspace";
import { WorkspaceShell } from "@/components/workspace-shell";

export const instant = false;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; scope?: string; view?: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");
  const resolved = await searchParams;
  const projectId = resolved.projectId || "";
  const scope =
    resolved.scope === "project" && projectId
      ? "project"
      : resolved.scope === "all" || !projectId
        ? "all"
        : "project";
  const view = resolved.view || "";
  return (
    <WorkspaceShell user={user}>
      <ProjectsWorkspace
        key={`${scope}:${projectId}`}
        userId={user.id}
        userRole={user.role}
        initialProjectId={projectId}
        initialScope={scope}
        initialView={view}
      />
    </WorkspaceShell>
  );
}
