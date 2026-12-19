import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DocsWorkspace } from "@/components/docs-workspace";
import { WorkspaceShell } from "@/components/workspace-shell";

export const instant = false;
export default async function DocsPage() { const user = await getSession(); if (!user) redirect("/login"); return <WorkspaceShell user={user}><DocsWorkspace /></WorkspaceShell>; }
