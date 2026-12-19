import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models";
import { requireUser } from "@/lib/auth";
import { isSalesRep, projectVisibilityFilter } from "@/lib/project-access";

export async function GET() {
  try { const user = await requireUser(); await connectDB(); const statusFilter = isSalesRep(user) || user.role !== "Super Admin" ? { status: "Active" } : {}; const projects = await Project.find({ ...statusFilter, ...projectVisibilityFilter(user) }).sort({ updatedAt: -1 }).lean(); return NextResponse.json(projects); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function POST(req: Request) {
  try { const user = await requireUser(); await connectDB(); if (isSalesRep(user)) return NextResponse.json({ error: "Sales reps cannot create internal projects" }, { status: 403 }); const body = await req.json(); const name = String(body.name || "").trim(); if (!name) return NextResponse.json({ error: "Project name is required" }, { status: 400 }); const project = await Project.create({ name, description: body.description || "", ownerId: user.id, memberIds: [user.id], lists: [{ name: "General", position: 0 }] }); return NextResponse.json(project, { status: 201 }); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
