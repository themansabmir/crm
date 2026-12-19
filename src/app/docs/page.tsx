import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DocsWorkspace } from "@/components/docs-workspace";
import { WorkspaceShell } from "@/components/workspace-shell";

export const instant = false;

export default async function DocsPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; docId?: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");
  const resolved = await searchParams;
  return (
    <WorkspaceShell user={user}>
      <DocsWorkspace
        initialProjectId={resolved.projectId || ""}
        initialDocId={resolved.docId || ""}
      />
    </WorkspaceShell>
  );
}
