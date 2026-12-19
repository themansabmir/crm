import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Activity, Contact, Lead } from "@/lib/models";
import { Account } from "@/lib/account-model";
import { requireUser } from "@/lib/auth";
import { leadInput } from "@/lib/schemas";

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Context) {
  try {
    await requireUser(); await connectDB(); const { id } = await params;
    const lead = await Lead.findById(id).populate("accountId", "name industry website").populate("contactId").populate("assignedTo", "name email").populate("nextAction.assignedTo", "name email").lean();
    if (!lead) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const [activities, related] = await Promise.all([
      Activity.find({ leadId: id }).populate("createdBy", "name").sort({ activityDate: -1 }).lean(),
      lead.contactId ? Lead.find({ contactId: lead.contactId._id, _id: { $ne: id } }).select("leadId title stage").lean() : Promise.resolve([]),
    ]);
    return NextResponse.json({ ...lead, activities, related });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function PATCH(req: Request, { params }: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await params;
    const data = leadInput.partial().parse(await req.json()); const old = await Lead.findById(id).lean();
    if (!old) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const stageChanged = Boolean(data.stage && data.stage !== old.stage);
    const comment = data.comment?.trim() || "";
    if (stageChanged && comment.length < 15) return NextResponse.json({ error: "Add a comment of at least 15 characters explaining this stage change." }, { status: 400 });
    if (data.nextAction && comment.length < 15) return NextResponse.json({ error: "Add a comment of at least 15 characters explaining this follow-up update." }, { status: 400 });
    if (data.comment !== undefined && comment.length < 15) return NextResponse.json({ error: "Add a comment of at least 15 characters." }, { status: 400 });
    const update: Record<string, unknown> = { ...data };
    delete update.comment;
    if (data.assignedTo === "") update.assignedTo = undefined;
    if (data.expectedCloseDate === "") update.expectedCloseDate = null;
    if (data.contactId !== undefined || data.accountId !== undefined) {
      const contactId = data.contactId !== undefined ? data.contactId : String(old.contactId || "");
      const contact = contactId ? await Contact.findById(contactId).select("accountId companyName").lean() : null;
      if (contactId && !contact) return NextResponse.json({ error: "Contact not found" }, { status: 400 });
      const chosenAccount = data.accountId !== undefined ? data.accountId : contact?.accountId?.toString() || old.accountId?.toString();
      if (data.contactId !== undefined) update.contactId = contact?._id || null;
      if (chosenAccount) {
        const account = await Account.findById(chosenAccount).select("name").lean();
        if (!account) return NextResponse.json({ error: "Account not found" }, { status: 400 });
        if (contact?.accountId && String(contact.accountId) !== String(chosenAccount)) return NextResponse.json({ error: "The selected contact belongs to a different account" }, { status: 400 });
        update.accountId = chosenAccount; update.companyName = account.name;
      } else if (data.contactId !== undefined) { update.accountId = null; update.companyName = contact?.companyName || old.companyName || ""; }
    }
    if (data.nextAction) update.nextAction = { ...old.nextAction, ...data.nextAction, assignedTo: data.nextAction.assignedTo || undefined, dueDate: data.nextAction.dueDate || undefined, completedAt: data.nextAction.status === "Completed" ? old.nextAction?.completedAt || new Date() : undefined };
    const lead = await Lead.findByIdAndUpdate(id, update, { new: true, runValidators: true });
    const events: Promise<unknown>[] = [];
    if (comment) events.push(Activity.create({ leadId: id, activityType: stageChanged ? "Stage Update" : "Deal Update", description: comment, stageFrom: stageChanged ? old.stage : undefined, stageTo: stageChanged ? data.stage : undefined, createdBy: user.id }));
    if (data.nextAction?.status === "Completed" && old.nextAction?.status !== "Completed") events.push(Activity.create({ leadId: id, activityType: "Status Update", description: `Next action completed: ${old.nextAction?.title || "Untitled action"}`, createdBy: user.id }));
    if (events.length) await Promise.all(events);
    return NextResponse.json(lead);
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid update" }, { status: 400 }); }
}

export async function DELETE(_req: Request, { params }: Context) {
  try {
    await requireUser(["Super Admin"]); await connectDB(); const { id } = await params;
    await Promise.all([Lead.findByIdAndDelete(id), Activity.deleteMany({ leadId: id })]);
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 403 }); }
}
