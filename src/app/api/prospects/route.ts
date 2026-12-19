import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Prospect } from "@/lib/models";
import { requireUser } from "@/lib/auth";

const statuses = ["New", "Research & Prep", "Ready for Outreach", "Outreach Active", "Meeting Booked", "Dead / Disqualified"] as const;
const assetSchema = z.array(z.object({ label: z.string().trim().min(1), url: z.url() })).optional();
const intakeSchema = z.object({
  companyName: z.string().trim().min(1), source: z.string().trim().optional(), status: z.enum(statuses).default("New"), comment: z.string().optional(), assets: assetSchema,
  fullName: z.string().optional(), phone: z.string().optional(), email: z.email().or(z.literal("")).optional(), designation: z.string().optional(), linkedIn: z.url().or(z.literal("")).optional(), website: z.url().or(z.literal("")).optional(), industry: z.string().optional(), location: z.string().optional(), requirementSummary: z.string().optional(), estimatedValue: z.coerce.number().nonnegative().optional(), assetUrl: z.url().or(z.literal("")).optional(),
});

export async function GET(req: Request) {
  try {
    await requireUser(); await connectDB();
    const params = new URL(req.url).searchParams; const q = params.get("q")?.trim(); const status = params.get("status");
    const filter: Record<string, unknown> = { status: { $nin: ["Converted", "Dead / Disqualified"] } };
    if (params.get("includeArchived") === "true") delete filter.status;
    if (status) filter.status = status;
    let rows = await Prospect.find(filter).populate("comments.authorId", "name").sort({ updatedAt: -1 }).limit(500).lean();
    if (q) { const matcher = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); rows = rows.filter(row => matcher.test(row.companyName) || matcher.test(row.fullName || "") || matcher.test(row.source)); }
    return NextResponse.json(rows.map(row => ({ ...row, comments: [...(row.comments || [])].sort((a, b) => new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime()) })));
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(); await connectDB(); const data = intakeSchema.parse(await req.json());
    if (data.status !== "New" && (data.comment || "").trim().length < 15) return NextResponse.json({ error: "Add a comment of at least 15 characters when creating a lead in a later stage." }, { status: 400 });
    const { comment, ...fields } = data;
    const prospect = await Prospect.create({ ...fields, createdBy: user.id, comments: data.status === "New" ? [] : [{ body: comment!.trim(), authorId: user.id, stageFrom: "New", stageTo: data.status }] });
    return NextResponse.json(prospect, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid lead" }, { status: 400 }); }
}
