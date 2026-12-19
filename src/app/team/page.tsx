import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { TeamWorkspace } from "@/components/team-workspace";
import { WorkspaceShell } from "@/components/workspace-shell";

export const instant = false;
export default async function TeamPage() { const user = await getSession(); if (!user) redirect("/login"); return <WorkspaceShell user={user}><TeamWorkspace /></WorkspaceShell>; }
