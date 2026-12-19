import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { WorkspaceDoc } from "@/lib/docs-model";
import mongoose from "mongoose";

export async function GET(req: Request) {
  try {
    await requireUser(); await connectDB();
    const params = new URL(req.url).searchParams; const q = params.get("q")?.trim(); const projectId = params.get("projectId");
    const filter: Record<string, unknown> = q ? { $text: { $search: q } } : {};
    if (projectId && mongoose.isValidObjectId(projectId)) filter.projectId = projectId;
    const docs = await WorkspaceDoc.find(filter).select("title contentMd authorId updatedBy updatedAt projectId").populate("authorId", "name").populate("updatedBy", "name").sort({ updatedAt: -1 }).limit(100).lean();
    return NextResponse.json(docs);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(); await connectDB(); const body = await req.json();
    const title = String(body.title || "").trim(); if (!title) return NextResponse.json({ error: "Document title is required" }, { status: 400 });
    const projectId = body.projectId && mongoose.isValidObjectId(body.projectId) ? body.projectId : null;
    const doc = await WorkspaceDoc.create({ title, contentMd: String(body.contentMd || ""), projectId, authorId: user.id, updatedBy: user.id });
    return NextResponse.json(doc, { status: 201 });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
