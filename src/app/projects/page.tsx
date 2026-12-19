import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ProjectsWorkspace } from "@/components/projects-workspace";
import { WorkspaceShell } from "@/components/workspace-shell";

export const instant = false;
export default async function ProjectsPage() { const user = await getSession(); if (!user) redirect("/login"); return <WorkspaceShell user={user}><ProjectsWorkspace userId={user.id} /></WorkspaceShell>; }
