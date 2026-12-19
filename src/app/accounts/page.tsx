import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AccountsWorkspace } from "@/components/accounts-workspace";
import { WorkspaceShell } from "@/components/workspace-shell";

export const instant = false;
export default async function AccountsPage() { const user = await getSession(); if (!user) redirect("/login"); return <WorkspaceShell user={user}><AccountsWorkspace /></WorkspaceShell>; }
