import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { CalendarWorkspace } from "@/components/calendar-workspace";
import { WorkspaceShell } from "@/components/workspace-shell";

export const instant = false;
export default async function CalendarPage() { const user = await getSession(); if (!user) redirect("/login"); return <WorkspaceShell user={user}><CalendarWorkspace /></WorkspaceShell>; }
