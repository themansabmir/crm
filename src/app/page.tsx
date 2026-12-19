import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { CRM } from "@/components/crm";
import { WorkspaceShell } from "@/components/workspace-shell";
export const instant = false;
export default async function Home() {
  const user = await getSession();
  if (!user) redirect("/login");
  return <WorkspaceShell user={user}><CRM user={user} embedded /></WorkspaceShell>;
}
