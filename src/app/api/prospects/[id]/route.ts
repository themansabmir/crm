import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Prospect } from "@/lib/models";
import { requireUser } from "@/lib/auth";

const statuses = ["New", "Research & Prep", "Ready for Outreach", "Outreach Active", "Meeting Booked", "Dead / Disqualified"] as const;
const assetSchema = z.array(z.object({ label: z.string().trim().min(1), url: z.url() })).optional();
const updateSchema = z.object({
  comment: z.string().trim().min(15, "Add a comment of at least 15 characters before saving."), status: z.enum(statuses).optional(), companyName: z.string().trim().min(1).optional(), source: z.string().trim().optional(), assets: assetSchema,
  fullName: z.string().optional(), phone: z.string().optional(), email: z.email().or(z.literal("")).optional(), designation: z.string().optional(), linkedIn: z.url().or(z.literal("")).optional(), website: z.url().or(z.literal("")).optional(), industry: z.string().optional(), location: z.string().optional(), requirementSummary: z.string().optional(), estimatedValue: z.coerce.number().nonnegative().optional(), assetUrl: z.url().or(z.literal("")).optional(), lossReason: z.enum(["PRICE_TOO_HIGH", "NO_BUDGET", "LOST_TO_COMPETITOR", "NO_DECISION", "TIMING_NOT_RIGHT", "BAD_FIT", "UNRESPONSIVE"]).optional(),
});
type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: Context) {
  try {
    await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid lead" }, { status: 400 });
    const prospect = await Prospect.findById(id).populate("comments.authorId", "name").populate("convertedContactId", "name").populate("convertedDealId", "leadId title").lean();
    return prospect ? NextResponse.json({ ...prospect, comments: [...(prospect.comments || [])].sort((a, b) => new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime()) }) : NextResponse.json({ error: "Lead not found" }, { status: 404 });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function PATCH(req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid lead" }, { status: 400 });
    const data = updateSchema.parse(await req.json()); const prospect = await Prospect.findById(id);
    if (!prospect) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    if (prospect.status === "Converted" || prospect.status === "Dead / Disqualified") return NextResponse.json({ error: "Archived leads cannot be edited" }, { status: 409 });
    if (data.status === "Meeting Booked" && prospect.status !== "Meeting Booked" && data.comment.length < 15) return NextResponse.json({ error: "Explain the meeting confirmation in at least 15 characters." }, { status: 400 });
    const previousStatus = prospect.status; const nextStatus = data.status || previousStatus;
    const fields = ["companyName", "source", "assets", "fullName", "phone", "email", "designation", "linkedIn", "website", "industry", "location", "requirementSummary", "estimatedValue", "assetUrl", "lossReason"] as const;
    for (const field of fields) if (data[field] !== undefined) prospect.set(field, data[field] === "" ? undefined : data[field]);
    if (data.status) prospect.status = data.status;
    prospect.comments.push({ body: data.comment, authorId: user.id, stageFrom: previousStatus === nextStatus ? undefined : previousStatus, stageTo: previousStatus === nextStatus ? undefined : nextStatus, createdAt: new Date() });
    await prospect.save();
    await prospect.populate("comments.authorId", "name");
    return NextResponse.json({ ...prospect.toObject(), comments: [...prospect.comments].sort((a, b) => new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime()) });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid update" }, { status: 400 }); }
}
