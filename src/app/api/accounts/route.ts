import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Account } from "@/lib/account-model";
import { Contact, Lead, User } from "@/lib/models";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function GET(req: Request) {
  try {
    await requireUser(); await connectDB();
    const q = new URL(req.url).searchParams.get("q")?.trim() || "";
    const filter = q ? { $or: ["name", "industry", "website"].map(field => ({ [field]: { $regex: escapeRegex(q), $options: "i" } })) } : {};
    const accounts = await Account.find(filter).populate("ownerId", "name").sort({ updatedAt: -1 }).limit(500).lean();
    const companyNames = accounts.map(account => account.name);
    const [contacts, leads] = await Promise.all([
      Contact.find({ companyName: { $in: companyNames } }).select("name email companyName").lean(),
      Lead.find({ companyName: { $in: companyNames } }).select("title leadId stage estimatedValue companyName").lean(),
    ]);
    const key = (value: string) => value.trim().toLowerCase();
    return NextResponse.json(accounts.map(account => ({
      ...account,
      contacts: contacts.filter(contact => key(contact.companyName || "") === key(account.name)),
      deals: leads.filter(lead => key(lead.companyName || "") === key(account.name)),
    })));
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(); await connectDB(); const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) return NextResponse.json({ error: "Account name is required" }, { status: 400 });
    const existing = await Account.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: "i" } });
    if (existing) return NextResponse.json({ error: "An account with this name already exists" }, { status: 409 });
    let ownerId = user.id;
    if (body.ownerId) {
      if (!await User.exists({ _id: body.ownerId, isActive: true })) return NextResponse.json({ error: "Account owner is invalid" }, { status: 400 });
      ownerId = body.ownerId;
    }
    const account = await Account.create({ name, industry: body.industry || "", website: body.website || "", size: body.size || "", notes: body.notes || "", ownerId, createdBy: user.id });
    return NextResponse.json(account, { status: 201 });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
