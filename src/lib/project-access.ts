import mongoose from "mongoose";

export type WorkspaceUser = { id: string; role: string };
type ProjectAccessShape = { ownerId?: unknown; memberIds?: unknown[]; lists?: Array<{ tasks?: Array<{ assigneeId?: unknown; assigneeIds?: unknown[] }> }> };

export const isWorkspaceAdmin = (user: WorkspaceUser) => user.role === "Super Admin";
export const isSalesRep = (user: WorkspaceUser) => user.role === "Sales Rep";

export function projectVisibilityFilter(user: WorkspaceUser): Record<string, unknown> {
  if (isWorkspaceAdmin(user)) return {};
  if (isSalesRep(user)) return { _id: { $exists: false } };
  const userId = new mongoose.Types.ObjectId(user.id);
  return { $or: [{ ownerId: userId }, { memberIds: userId }, { "lists.tasks.assigneeId": userId }, { "lists.tasks.assigneeIds": userId }] };
}

export function canAccessProject(project: ProjectAccessShape, user: WorkspaceUser): boolean {
  if (isWorkspaceAdmin(user)) return true;
  if (isSalesRep(user)) return false;
  const userId = user.id;
  if (String(project.ownerId || "") === userId) return true;
  if ((project.memberIds || []).some(memberId => String(memberId) === userId)) return true;
  return (project.lists || []).some(list => (list.tasks || []).some(task => String(task.assigneeId || "") === userId || (task.assigneeIds || []).some(id => String(id) === userId)));
}

export function canManageProject(project: ProjectAccessShape, user: WorkspaceUser): boolean {
  return isWorkspaceAdmin(user) || (!isSalesRep(user) && (String(project.ownerId || "") === user.id || (project.memberIds || []).some(memberId => String(memberId) === user.id)));
}

