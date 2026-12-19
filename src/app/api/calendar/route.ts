import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Lead, Project } from "@/lib/models";
import { requireUser } from "@/lib/auth";
import { WorkspaceEvent } from "@/lib/events-model";

export async function GET() {
  try {
    await requireUser();
    await connectDB();
    const [leads, projects, meetings] = await Promise.all([
      Lead.find({ $or: [{ "nextAction.dueDate": { $exists: true, $ne: null }, "nextAction.status": { $ne: "Completed" } }, { expectedCloseDate: { $exists: true, $ne: null }, stage: { $nin: ["Won", "Lost"] } }] }).select("leadId title companyName stage nextAction expectedCloseDate").lean(),
      Project.find({ status: "Active" }).select("name lists").lean(),
      WorkspaceEvent.find().populate("projectId", "name").sort({ startAt: 1 }).limit(500).lean(),
    ]);
    const followups = leads.flatMap(lead => {
      const action = lead.nextAction as { title?: string; dueDate?: Date; status?: string } | undefined;
      const items = [];
      if (action?.dueDate && action.status !== "Completed") items.push({ id: `followup-${lead._id}`, title: action.title || `Follow up: ${lead.title}`, date: action.dueDate, type: "followup", sourceName: lead.title, detail: lead.companyName || lead.leadId, href: `/leads/${lead._id}` });
      if (lead.expectedCloseDate && !["Won", "Lost"].includes(lead.stage)) items.push({ id: `close-${lead._id}`, title: `Close: ${lead.title}`, date: lead.expectedCloseDate, type: "deal", sourceName: lead.title, detail: lead.companyName || lead.leadId, href: `/leads/${lead._id}` });
      return items;
    });
    const tasks = projects.flatMap(project => (project.lists || []).flatMap(list => (list.tasks || []).flatMap(task => {
      const date = task.dueDate || task.startDate;
      if (!date || task.status === "Done") return [];
      return [{ id: `task-${task._id}`, title: task.title, date, type: "task", sourceName: project.name, detail: `${list.name} · ${task.status}`, href: "/projects" }];
    })));
    const events = meetings.map(event => ({ id: `event-${event._id}`, title: event.title, date: event.startAt, type: "meeting", sourceName: (event.projectId as unknown as { name?: string } | null)?.name || "Team meeting", detail: event.kind || "Meeting", href: "/calendar" }));
    return NextResponse.json([...followups, ...tasks, ...events].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()));
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(); await connectDB(); const body = await req.json();
    const title = String(body.title || "").trim(); const startAt = new Date(body.startAt); const endAt = body.endAt ? new Date(body.endAt) : new Date(startAt);
    if (!title || Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) return NextResponse.json({ error: "A title and valid start date are required" }, { status: 400 });
    if (endAt < startAt) return NextResponse.json({ error: "End time must follow start time" }, { status: 400 });
    const event = await WorkspaceEvent.create({ title, startAt, endAt, ownerId: user.id, kind: "Meeting" });
    return NextResponse.json(event, { status: 201 });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
