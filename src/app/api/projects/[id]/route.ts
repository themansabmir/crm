import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Lead, Project, User } from "@/lib/models";
import { WorkspaceDoc } from "@/lib/docs-model";
import { WorkspaceEvent } from "@/lib/events-model";
import { requireUser } from "@/lib/auth";
import mongoose from "mongoose";
import { canAccessProject, canManageProject } from "@/lib/project-access";

type TaskSubdoc = {
  _id: unknown;
  parentId?: unknown;
  type?: string;
  status?: string;
  progress?: number;
  dependsOn: unknown[];
};
type ListSubdoc = {
  _id: unknown;
  tasks: TaskSubdoc[];
};
type Context = { params: Promise<{ id: string }> };
export async function DELETE(_req: Request, context: Context) {
  try {
    const user = await requireUser(["Super Admin"]);
    await connectDB();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid project" }, { status: 400 });
    const project = await Project.findById(id).select("_id").lean();
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    await Promise.all([
      WorkspaceDoc.deleteMany({ projectId: id }),
      WorkspaceEvent.deleteMany({ projectId: id }),
      Lead.updateMany({ projectId: id }, { $set: { projectId: null } }),
    ]);
    await Project.deleteOne({ _id: id });
    return NextResponse.json({ ok: true, deletedBy: user.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: message === "FORBIDDEN" ? 403 : 401 });
  }
}

export async function GET(_req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid project" }, { status: 400 });
    const project = await Project.findById(id).lean();
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    if (!canAccessProject(project, user)) return NextResponse.json({ error: "You do not have access to this project" }, { status: 403 });
    return NextResponse.json(project);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function PATCH(req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid project" }, { status: 400 });
    const body = await req.json(); const project = await Project.findById(id); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    if (!canAccessProject(project, user)) return NextResponse.json({ error: "You do not have access to this project" }, { status: 403 });
    if (["archive", "restore", "rename", "addList", "renameList", "setMembers"].includes(body.action) && !canManageProject(project, user)) return NextResponse.json({ error: "You cannot manage this project" }, { status: 403 });
    if (body.action === "setMembers") { const memberIds = Array.isArray(body.memberIds) ? body.memberIds : []; if (memberIds.some((memberId: string) => !mongoose.isValidObjectId(memberId))) return NextResponse.json({ error: "Member list contains an invalid user" }, { status: 400 }); const members = await User.find({ _id: { $in: memberIds }, isActive: true }).select("_id role").lean(); if (members.length !== memberIds.length || members.some(member => member.role === "Sales Rep")) return NextResponse.json({ error: "Only active internal team members can be assigned to a project" }, { status: 400 }); project.memberIds = [...new Set([...memberIds.map(String), String(project.ownerId || user.id)])].map(memberId => new mongoose.Types.ObjectId(memberId)); }
    else if (body.action === "renameList") { const list = project.lists.id(body.listId); if (!list) return NextResponse.json({ error: "List not found" }, { status: 404 }); list.name = String(body.name || "").trim() || list.name; }
    else if (body.action === "deleteTask") { const list = project.lists.id(body.listId); const task = list?.tasks.id(body.taskId); if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 }); const allProjectTasks = (project.lists as ListSubdoc[]).flatMap((l) => l.tasks); if (allProjectTasks.some((candidate) => String(candidate.parentId || "") === String(task._id))) return NextResponse.json({ error: "Delete this task's children first" }, { status: 409 }); for (const candidate of allProjectTasks) candidate.dependsOn = candidate.dependsOn.filter((id: unknown) => String(id) !== String(task._id)); task.deleteOne(); }
    else if (body.action === "addList") { const name = String(body.name || "").trim(); if (!name) return NextResponse.json({ error: "List name is required" }, { status: 400 }); project.lists.push({ name, position: project.lists.length, tasks: [] }); }
    else if (body.action === "addTask") { const list = project.lists.id(body.listId); if (!list) return NextResponse.json({ error: "List not found" }, { status: 404 }); const title = String(body.title || "").trim(); if (!title) return NextResponse.json({ error: "Task title is required" }, { status: 400 }); if (body.assigneeId && !await User.exists({ _id: body.assigneeId, isActive: true, role: { $ne: "Sales Rep" } })) return NextResponse.json({ error: "Assignee is invalid" }, { status: 400 }); const allProjectTasks = (project.lists as ListSubdoc[]).flatMap((l) => l.tasks); const parent = body.parentId ? allProjectTasks.find((candidate) => String(candidate._id) === String(body.parentId)) || null : null; if (body.parentId && (!parent || parent.type === "subtask")) return NextResponse.json({ error: "Parent task is invalid" }, { status: 400 }); const startDate = body.startDate ? new Date(body.startDate) : undefined; const dueDate = body.dueDate ? new Date(body.dueDate) : undefined; if (startDate && dueDate && dueDate < startDate) return NextResponse.json({ error: "Due date must be on or after start date" }, { status: 400 }); list.tasks.push({ code: `TSK-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, title, description: String(body.description || ""), type: body.type || "task", parentId: parent?._id, status: body.status || "To Do", priority: body.priority || "Normal", assigneeId: body.assigneeId || undefined, assigneeIds: body.assigneeIds || [], startDate, dueDate, estHours: body.estHours, actualHours: body.actualHours, position: list.tasks.length, activity: [{ actorId: user.id, action: "created task" }] }); }
    else if (body.action === "addComment") { const list = project.lists.id(body.listId); const task = list?.tasks.id(body.taskId); const text = String(body.body || "").trim(); if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 }); if (!text) return NextResponse.json({ error: "Comment cannot be empty" }, { status: 400 }); task.comments.push({ authorId: user.id, body: text }); task.activity.push({ actorId: user.id, action: "commented" }); }
    else if (body.action === "updateTask") {
      const list = project.lists.id(body.listId); const task = list?.tasks.id(body.taskId); if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
      if (body.assigneeId && !await User.exists({ _id: body.assigneeId, isActive: true, role: { $ne: "Sales Rep" } })) return NextResponse.json({ error: "Assignee is invalid" }, { status: 400 });
      const keys = ["title", "description", "type", "status", "priority", "assigneeId", "startDate", "dueDate", "estHours", "actualHours", "progress"] as const;
      for (const key of keys) if (body[key] !== undefined) { const before = task.get(key); const value = body[key] === "" ? undefined : body[key]; task.set(key, value); const after = task.get(key); if (String(before ?? "") !== String(after ?? "")) task.activity.push({ actorId: user.id, action: `changed ${key}`, before: before == null ? "" : String(before), after: after == null ? "" : String(after) }); }
      if (body.parentId !== undefined) { const allProjectTasks = (project.lists as ListSubdoc[]).flatMap((l) => l.tasks); const parent = body.parentId ? allProjectTasks.find((candidate) => String(candidate._id) === String(body.parentId)) || null : null; if (body.parentId && (!parent || String(parent._id) === String(task._id) || parent.type === "subtask")) return NextResponse.json({ error: "Parent task is invalid" }, { status: 400 }); let ancestor: TaskSubdoc | null | undefined = parent; while (ancestor?.parentId) { if (String(ancestor.parentId) === String(task._id)) return NextResponse.json({ error: "This parent would create a circular task hierarchy" }, { status: 409 }); ancestor = allProjectTasks.find((candidate) => String(candidate._id) === String(ancestor?.parentId)); } const prevParent = task.parentId; task.parentId = parent ? parent._id : undefined; if (String(prevParent ?? "") !== String(task.parentId ?? "")) task.activity.push({ actorId: user.id, action: "changed parent", before: prevParent ? String(prevParent) : "", after: task.parentId ? String(task.parentId) : "" }); }
      if (body.assigneeIds !== undefined) { if (!Array.isArray(body.assigneeIds) || body.assigneeIds.some((id: string) => !mongoose.isValidObjectId(id))) return NextResponse.json({ error: "Assignee list is invalid" }, { status: 400 }); const assigned = await User.find({ _id: { $in: body.assigneeIds }, isActive: true, role: { $ne: "Sales Rep" } }).select("_id").lean(); if (assigned.length !== body.assigneeIds.length) return NextResponse.json({ error: "Assignee list is invalid" }, { status: 400 }); task.assigneeIds = body.assigneeIds.map((id: string) => new mongoose.Types.ObjectId(id)); }
      if (body.dependsOn !== undefined) {
        if (!Array.isArray(body.dependsOn) || body.dependsOn.some((id: string) => !mongoose.isValidObjectId(id))) return NextResponse.json({ error: "Dependency list is invalid" }, { status: 400 });
        const allTasks = (project.lists as ListSubdoc[]).flatMap((candidateList) => candidateList.tasks); const taskMap = new Map<string, TaskSubdoc>(allTasks.map((candidate) => [String(candidate._id), candidate])); const dependencyIds: string[] = [...new Set((body.dependsOn as unknown[]).map(String))];
        if (dependencyIds.includes(String(task._id)) || dependencyIds.some((id) => !taskMap.has(id))) return NextResponse.json({ error: "Dependencies must reference other tasks in this project" }, { status: 400 });
        const graph = new Map<string, string[]>(allTasks.map((candidate) => [String(candidate._id), candidate.dependsOn.map(String)])); graph.set(String(task._id), dependencyIds);
        const reaches = (from: string, target: string, visited = new Set<string>()): boolean => { if (from === target) return true; if (visited.has(from)) return false; visited.add(from); return (graph.get(from) || []).some((next: string) => reaches(next, target, visited)); };
        if (dependencyIds.some((id) => reaches(id, String(task._id)))) return NextResponse.json({ error: "This dependency would create a circular task dependency" }, { status: 409 });
        task.dependsOn = dependencyIds.map((id) => new mongoose.Types.ObjectId(id));
      }
      if (task.startDate && task.dueDate && task.dueDate < task.startDate) return NextResponse.json({ error: "Due date must be on or after start date" }, { status: 400 });
    }
    else if (body.action === "archive") project.status = "Archived";
    else if (body.action === "restore") project.status = "Active";
    else if (body.action === "rename") project.name = String(body.name || "").trim() || project.name;
    else if (body.name !== undefined) project.name = String(body.name).trim() || project.name;
    const allTasksForRollup = (project.lists as ListSubdoc[]).flatMap((l) => l.tasks);
    for (const epic of allTasksForRollup.filter((task) => task.type === "epic")) { const children = allTasksForRollup.filter((task) => String(task.parentId || "") === String(epic._id)); if (children.length) epic.progress = Math.round(children.reduce((sum: number, child) => sum + (child.status === "Done" ? 100 : child.progress || 0), 0) / children.length); }
    await project.save(); return NextResponse.json(project);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
