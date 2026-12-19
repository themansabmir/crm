import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models";
import { requireUser } from "@/lib/auth";
import { canAccessProject } from "@/lib/project-access";

type Context = { params: Promise<{ id: string; taskId: string }> };
export async function GET(_req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id, taskId } = await context.params;
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(taskId)) return NextResponse.json({ error: "Invalid task" }, { status: 400 });
    const project = await Project.findById(id).populate("lists.tasks.comments.authorId", "name").populate("lists.tasks.activity.actorId", "name").lean();
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    if (!canAccessProject(project, user)) return NextResponse.json({ error: "You do not have access to this project" }, { status: 403 });
    for (const list of project.lists as Array<{ _id: unknown; tasks: Array<{ _id: unknown }> }>) { const task = list.tasks.find((item) => String(item._id) === taskId); if (task) return NextResponse.json({ task, listId: String(list._id) }); }
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}
