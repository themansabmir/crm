import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { WorkspaceDoc } from "@/lib/docs-model";

type Context = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid document" }, { status: 400 });
    const body = await req.json(); const doc = await WorkspaceDoc.findById(id);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    const contentMd = body.contentMd === undefined ? doc.contentMd : String(body.contentMd);
    if (contentMd !== doc.contentMd && doc.contentMd.trim()) doc.versions.push({ contentMd: doc.contentMd, savedBy: user.id, createdAt: new Date() });
    if (body.title !== undefined) doc.title = String(body.title).trim() || doc.title;
    doc.contentMd = contentMd; doc.updatedBy = new mongoose.Types.ObjectId(user.id);
    await doc.save();
    return NextResponse.json(doc);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}

export async function DELETE(_req: Request, context: Context) {
  try {
    await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid document" }, { status: 400 });
    const deleted = await WorkspaceDoc.findByIdAndDelete(id);
    if (!deleted) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
