import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Lead, Project } from "@/lib/models";
import { Account } from "@/lib/account-model";
import { WorkspaceDoc } from "@/lib/docs-model";
import { requireUser } from "@/lib/auth";

type Context = { params: Promise<{ id: string }> };
export async function POST(_req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid deal" }, { status: 400 });
    const deal = await Lead.findById(id);
    if (!deal) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    if (deal.stage !== "Won") return NextResponse.json({ error: "Only won deals can be converted" }, { status: 409 });
    if (deal.projectId) return NextResponse.json({ error: "This deal already has a project", projectId: String(deal.projectId) }, { status: 409 });
    const account = deal.companyName ? await Account.findOne({ name: { $regex: `^${deal.companyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }) : null;
    const listName = "Kickoff";
    const project = await Project.create({ name: deal.companyName || deal.title, description: `Delivery project created from won deal ${deal.leadId}: ${deal.title}`, ownerId: user.id, accountId: account?._id || null, dealId: deal._id, lists: [{ name: listName, position: 0, tasks: [{ code: `TSK-${new mongoose.Types.ObjectId().toHexString().slice(-5).toUpperCase()}`, title: "Schedule kickoff meeting", type: "task", status: "To Do", priority: "High", position: 0 }] }] });
    await WorkspaceDoc.create({ title: `${deal.title} — Kickoff`, projectId: project._id, contentMd: `# ${deal.title} kickoff\n\n## Deal overview\n- Company: ${deal.companyName || "Not specified"}\n- Deal ID: ${deal.leadId}\n- Value: ${deal.estimatedValue ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(deal.estimatedValue) : "Not specified"}\n\n## Agenda\n- Introductions and roles\n- Goals and success measures\n- Timeline and milestones\n- Next steps\n`, authorId: user.id, updatedBy: user.id });
    deal.projectId = project._id; await deal.save();
    return NextResponse.json(project, { status: 201 });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
