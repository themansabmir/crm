import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Activity, Contact, Lead, Prospect } from "@/lib/models";
import { Account } from "@/lib/account-model";
import { requireUser } from "@/lib/auth";

type Context = { params: Promise<{ id: string }> };
const hasContact = (lead: { fullName?: string; phone?: string; email?: string; designation?: string; linkedIn?: string }) => Boolean(lead.fullName?.trim() || lead.phone?.trim() || lead.email?.trim() || lead.designation?.trim() || lead.linkedIn?.trim());

export async function POST(_req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid lead" }, { status: 400 });
    const prospect = await Prospect.findById(id);
    if (!prospect) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    if (prospect.convertedDealId) {
      const deal = await Lead.findById(prospect.convertedDealId).populate("accountId", "name").populate("contactId", "name").lean();
      if (deal) return NextResponse.json({ account: deal.accountId || null, contact: deal.contactId || null, deal, alreadyConverted: true });
    }
    if (prospect.status !== "Meeting Booked") return NextResponse.json({ error: "Confirm intent and set the lead to Meeting Booked before converting." }, { status: 409 });

    let account = await Account.findOne({ sourceProspectId: prospect._id });
    if (!account) {
      account = await Account.findOne({ name: { $regex: `^${prospect.companyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } });
      if (!account) account = await Account.create({ name: prospect.companyName, website: prospect.website || undefined, industry: prospect.industry || undefined, location: prospect.location || undefined, ownerId: user.id, createdBy: user.id, sourceProspectId: prospect._id });
      else {
        let changed = false;
        for (const field of ["website", "industry", "location"] as const) if (!account[field] && prospect[field]) { account[field] = prospect[field]; changed = true; }
        if (changed) await account.save();
      }
    }

    let contact = hasContact(prospect) ? await Contact.findOne({ prospectId: prospect._id }) : null;
    if (!contact && hasContact(prospect)) contact = await Contact.create({
      name: prospect.fullName?.trim() || prospect.email?.trim() || prospect.phone?.trim() || prospect.companyName,
      accountId: account._id, prospectId: prospect._id, companyName: account.name,
      ...(prospect.phone?.trim() ? { phone: prospect.phone.trim() } : {}), ...(prospect.email?.trim() ? { email: prospect.email.trim() } : {}),
      ...(prospect.designation?.trim() ? { designation: prospect.designation.trim() } : {}), ...(prospect.linkedIn?.trim() ? { linkedIn: prospect.linkedIn.trim() } : {}),
      ...(prospect.location?.trim() ? { location: prospect.location.trim() } : {}), createdBy: user.id,
    });

    let deal = await Lead.findOne({ sourceProspectId: prospect._id });
    if (!deal) deal = await Lead.create({
      title: prospect.requirementSummary?.trim() ? `${prospect.companyName} — ${prospect.requirementSummary.trim()}` : prospect.companyName,
      companyName: prospect.companyName, accountId: account._id, contactId: contact?._id, sourceProspectId: prospect._id,
      assetUrl: prospect.assetUrl || undefined, industry: prospect.industry || undefined, website: prospect.website || undefined,
      painPoints: prospect.requirementSummary || undefined, source: prospect.source, estimatedValue: prospect.estimatedValue,
      stage: "Discovery / Scoping", priority: "Medium", assignedTo: user.id, createdBy: user.id,
    });

    if (prospect.comments.length) {
      const existingCount = await Activity.countDocuments({ leadId: deal._id, activityType: "Lead history" });
      if (existingCount < prospect.comments.length) {
        const comments = prospect.comments.slice(existingCount);
        await Activity.insertMany(comments.map((comment: { body: string; stageFrom?: string; stageTo?: string; authorId: mongoose.Types.ObjectId; createdAt: Date }) => ({ leadId: deal!._id, activityType: "Lead history", description: comment.body, stageFrom: comment.stageFrom, stageTo: comment.stageTo, createdBy: comment.authorId, activityDate: comment.createdAt })));
      }
    }
    prospect.status = "Converted"; prospect.convertedAccountId = account._id; prospect.convertedContactId = contact?._id || null; prospect.convertedDealId = deal._id; await prospect.save();
    return NextResponse.json({ account, contact, deal, alreadyConverted: false }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not convert lead" }, { status: 400 }); }
}
