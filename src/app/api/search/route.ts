import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Lead, Project, Prospect } from "@/lib/models";
import { WorkspaceDoc } from "@/lib/docs-model";
import { Account } from "@/lib/account-model";
import { requireUser } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    await requireUser(); await connectDB();
    const query = new URL(req.url).searchParams.get("q")?.trim();
    if (!query || query.length < 2) return NextResponse.json([]);
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const [leads, prospects, projects, docs, accounts] = await Promise.all([
      Lead.find({ $or: [{ title: regex }, { companyName: regex }, { leadId: regex }] }).select("title companyName leadId stage").limit(6).lean(),
      Prospect.find({ status: { $nin: ["Converted", "Dead / Disqualified"] }, $or: [{ companyName: regex }, { fullName: regex }, { source: regex }] }).select("companyName fullName source status").limit(6).lean(),
      Project.find({ status: "Active", $or: [{ name: regex }, { "lists.name": regex }, { "lists.tasks.title": regex }] }).select("name lists").limit(6).lean(),
      WorkspaceDoc.find({ $or: [{ title: regex }, { contentMd: regex }] }).select("title").limit(6).lean(),
      Account.find({ name: regex }).select("name industry").limit(6).lean(),
    ]);
    const results = [
      ...leads.map(item => ({ id: String(item._id), title: item.title, detail: item.companyName || item.leadId, kind: "Deal", href: `/leads/${item._id}` })),
      ...prospects.map(item => ({ id: String(item._id), title: item.companyName, detail: item.fullName || item.source, kind: "Lead", href: "/prospects" })),
      ...projects.map(project => ({ id: String(project._id), title: project.name, detail: "Project", kind: "Project", href: "/projects" })),
      ...docs.map(doc => ({ id: String(doc._id), title: doc.title, detail: "Document", kind: "Doc", href: "/docs" })),
      ...accounts.map(account => ({ id: String(account._id), title: account.name, detail: account.industry || "Company", kind: "Account", href: "/accounts" })),
    ];
    return NextResponse.json(results.slice(0, 15));
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}
