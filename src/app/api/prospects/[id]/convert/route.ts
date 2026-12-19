import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Activity, Contact, Lead, Prospect } from "@/lib/models";
import { Account } from "@/lib/account-model";
import { requireUser } from "@/lib/auth";

type Context = { params: Promise<{ id: string }> };
const conversionSchema = z.object({
  dealTitle: z.string().trim().min(1), estimatedValue: z.coerce.number().nonnegative().optional(), source: z.string().optional(), assets: z.array(z.object({ label: z.string().trim().min(1), url: z.url() })).default([]),
  companyName: z.string().trim().min(1), website: z.url().or(z.literal("")).optional(), industry: z.string().optional(), location: z.string().optional(),
  fullName: z.string().optional(), phone: z.string().optional(), email: z.email().or(z.literal("")).optional(), designation: z.string().optional(), linkedIn: z.url().or(z.literal("")).optional(),
});
const hasContact = (lead: { fullName?: string; phone?: string; email?: string; designation?: string; linkedIn?: string }) => Boolean(lead.fullName?.trim() || lead.phone?.trim() || lead.email?.trim() || lead.designation?.trim() || lead.linkedIn?.trim());

export async function POST(req: Request, context: Context) {
  try {
    const user = await requireUser(); await connectDB(); const { id } = await context.params;
    const data = conversionSchema.parse(await req.json());
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid lead" }, { status: 400 });
    const prospect = await Prospect.findById(id);
    if (!prospect) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    if (prospect.convertedDealId) {
      const deal = await Lead.findById(prospect.convertedDealId).populate("accountId", "name").populate("contactId", "name").lean();
      if (deal) return NextResponse.json({ account: deal.accountId || null, contact: deal.contactId || null, deal, alreadyConverted: true });
    }
    if (prospect.status !== "Meeting Booked") return NextResponse.json({ error: "Confirm intent and set the lead to Meeting Booked before converting." }, { status: 409 });

    const assets = data.assets.length ? data.assets : (prospect.assets?.length ? prospect.assets.map((asset: { label: string; url: string }) => ({ label: asset.label, url: asset.url })) : prospect.assetUrl ? [{ label: "Latest asset", url: prospect.assetUrl }] : []);
    let account = await Account.findOne({ sourceProspectId: prospect._id });
    if (!account) {
      account = await Account.findOne({ name: { $regex: `^${data.companyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } });
      if (!account) account = await Account.create({ name: data.companyName, website: data.website || undefined, industry: data.industry || undefined, location: data.location || undefined, ownerId: user.id, createdBy: user.id, sourceProspectId: prospect._id });
      else {
        let changed = false;
        if (account.name !== data.companyName) { account.name = data.companyName; changed = true; }
        for (const field of ["website", "industry", "location"] as const) if (data[field] && account[field] !== data[field]) { account[field] = data[field]; changed = true; }
        if (changed) await account.save();
      }
    }

    let contact = hasContact(data) ? await Contact.findOne({ prospectId: prospect._id }) : null;
    if (!contact && hasContact(data)) contact = await Contact.create({
      name: data.fullName?.trim() || data.email?.trim() || data.phone?.trim() || data.companyName,
      accountId: account._id, prospectId: prospect._id, companyName: account.name,
      ...(data.phone?.trim() ? { phone: data.phone.trim() } : {}), ...(data.email?.trim() ? { email: data.email.trim() } : {}),
      ...(data.designation?.trim() ? { designation: data.designation.trim() } : {}), ...(data.linkedIn?.trim() ? { linkedIn: data.linkedIn.trim() } : {}),
      ...(data.location?.trim() ? { location: data.location.trim() } : {}), createdBy: user.id,
    });

    let deal = await Lead.findOne({ sourceProspectId: prospect._id });
    if (!deal) deal = await Lead.create({
      title: data.dealTitle, companyName: data.companyName, accountId: account._id, contactId: contact?._id, sourceProspectId: prospect._id,
      assets, assetUrl: assets.at(-1)?.url, industry: data.industry || undefined, website: data.website || undefined,
      painPoints: prospect.requirementSummary || undefined, source: data.source || undefined, estimatedValue: data.estimatedValue,
      stage: "Discovery / Scoping", priority: "Medium", assignedTo: user.id, createdBy: user.id,
    });

    if (prospect.comments.length) {
      const existingCount = await Activity.countDocuments({ leadId: deal._id, activityType: "Lead history" });
      if (existingCount < prospect.comments.length) {
        const comments = prospect.comments.slice(existingCount);
        await Activity.insertMany(comments.map((comment: { body: string; stageFrom?: string; stageTo?: string; authorId: mongoose.Types.ObjectId; createdAt: Date }) => ({ leadId: deal!._id, activityType: "Lead history", description: comment.body, stageFrom: comment.stageFrom, stageTo: comment.stageTo, createdBy: comment.authorId, activityDate: comment.createdAt })));
      }
    }
    prospect.companyName = data.companyName; prospect.website = data.website || undefined; prospect.industry = data.industry || undefined; prospect.location = data.location || undefined; prospect.fullName = data.fullName || undefined; prospect.phone = data.phone || undefined; prospect.email = data.email || undefined; prospect.designation = data.designation || undefined; prospect.linkedIn = data.linkedIn || undefined; prospect.assets = assets; prospect.assetUrl = assets.at(-1)?.url; prospect.estimatedValue = data.estimatedValue; prospect.status = "Converted"; prospect.convertedAccountId = account._id; prospect.convertedContactId = contact?._id || null; prospect.convertedDealId = deal._id; await prospect.save();
    return NextResponse.json({ account, contact, deal, alreadyConverted: false }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not convert lead" }, { status: 400 }); }
}
