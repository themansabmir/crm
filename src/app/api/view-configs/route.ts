import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ViewConfig } from "@/lib/view-config-model";

const scopeTypes = ["project", "list", "crm_deals"] as const;
type ScopeType = (typeof scopeTypes)[number];
const validScope = (value: string | null): value is ScopeType => scopeTypes.includes(value as ScopeType);

export async function GET(req: Request) {
  try {
    const user = await requireUser(); await connectDB(); const params = new URL(req.url).searchParams;
    const scopeType = params.get("scopeType"); const scopeId = params.get("scopeId") || "";
    if (!validScope(scopeType)) return NextResponse.json({ error: "Invalid view scope" }, { status: 400 });
    const config = await ViewConfig.findOne({ userId: user.id, scopeType, scopeId }).lean();
    return NextResponse.json(config || { activeView: "List", filters: {}, sort: [], columns: [] });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}

export async function PUT(req: Request) {
  try {
    const user = await requireUser(); await connectDB(); const body = await req.json();
    if (!validScope(body.scopeType) || typeof body.scopeId !== "string") return NextResponse.json({ error: "Invalid view scope" }, { status: 400 });
    if (!["List", "Kanban", "Table", "Gantt"].includes(body.activeView)) return NextResponse.json({ error: "Invalid active view" }, { status: 400 });
    const config = await ViewConfig.findOneAndUpdate({ userId: user.id, scopeType: body.scopeType, scopeId: body.scopeId }, { $set: { activeView: body.activeView, filters: body.filters || {}, sort: Array.isArray(body.sort) ? body.sort : [], columns: Array.isArray(body.columns) ? body.columns : [] } }, { upsert: true, new: true, runValidators: true }).lean();
    return NextResponse.json(config);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
