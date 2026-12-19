import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { WorkspaceShell } from "@/components/workspace-shell";
import { ProspectWorkspace } from "@/components/prospect-workspace";

export const instant = false;

export default async function ProspectsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  return <WorkspaceShell user={user}><ProspectWorkspace /></WorkspaceShell>;
}
