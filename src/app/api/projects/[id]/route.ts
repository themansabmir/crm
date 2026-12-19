import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Project, User } from "@/lib/models";
import { requireUser } from "@/lib/auth";
import mongoose from "mongoose";

type Context = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, context: Context) {
  try {
    await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid project" }, { status: 400 });
    const body = await req.json(); const project = await Project.findById(id); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    if (body.action === "renameList") { const list = project.lists.id(body.listId); if (!list) return NextResponse.json({ error: "List not found" }, { status: 404 }); list.name = String(body.name || "").trim() || list.name; }
    else if (body.action === "deleteTask") { const list = project.lists.id(body.listId); const task = list?.tasks.id(body.taskId); if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 }); task.deleteOne(); }
    else if (body.action === "addList") { const name = String(body.name || "").trim(); if (!name) return NextResponse.json({ error: "List name is required" }, { status: 400 }); project.lists.push({ name, position: project.lists.length, tasks: [] }); }
    else if (body.action === "addTask") { const list = project.lists.id(body.listId); if (!list) return NextResponse.json({ error: "List not found" }, { status: 404 }); const title = String(body.title || "").trim(); if (!title) return NextResponse.json({ error: "Task title is required" }, { status: 400 }); if (body.assigneeId && !await User.exists({ _id: body.assigneeId, isActive: true })) return NextResponse.json({ error: "Assignee is invalid" }, { status: 400 }); const parent = body.parentId ? list.tasks.id(body.parentId) : null; if (body.parentId && (!parent || parent.type === "subtask")) return NextResponse.json({ error: "Parent task is invalid" }, { status: 400 }); list.tasks.push({ code: `TSK-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, title, type: body.type || "task", parentId: parent?._id, status: body.status || "To Do", priority: body.priority || "Normal", assigneeId: body.assigneeId || undefined, dueDate: body.dueDate || undefined, position: list.tasks.length }); }
    else if (body.action === "updateTask") { const list = project.lists.id(body.listId); const task = list?.tasks.id(body.taskId); if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 }); if (body.assigneeId && !await User.exists({ _id: body.assigneeId, isActive: true })) return NextResponse.json({ error: "Assignee is invalid" }, { status: 400 }); for (const key of ["title", "status", "priority", "assigneeId", "startDate", "dueDate", "progress"] as const) if (body[key] !== undefined) task.set(key, body[key] === "" ? undefined : body[key]); if (task.startDate && task.dueDate && task.dueDate < task.startDate) return NextResponse.json({ error: "Due date must be on or after start date" }, { status: 400 }); }
    else if (body.action === "archive") project.status = "Archived";
    else if (body.action === "rename") project.name = String(body.name || "").trim() || project.name;
    else if (body.name !== undefined) project.name = String(body.name).trim() || project.name;
    for (const list of project.lists) for (const epic of list.tasks.filter(task => task.type === "epic")) { const children = list.tasks.filter(task => String(task.parentId || "") === String(epic._id)); if (children.length) epic.progress = Math.round(children.reduce((sum, child) => sum + (child.status === "Done" ? 100 : child.progress || 0), 0) / children.length); }
    await project.save(); return NextResponse.json(project);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
