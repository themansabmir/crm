import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { WorkspaceShell } from "@/components/workspace-shell";
import { ProspectWorkspace } from "@/components/prospect-workspace";

export const instant = false;

export default async function ProspectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!id) notFound();
  return <WorkspaceShell user={user}><ProspectWorkspace leadId={id} /></WorkspaceShell>;
}
