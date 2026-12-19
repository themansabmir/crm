import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Lead, Project, User } from "@/lib/models";
import { requireUser } from "@/lib/auth";
import { WorkspaceEvent } from "@/lib/events-model";

const createEventSchema = z.object({
  title: z.string().trim().min(1, "A title is required").max(200),
  startAt: z.string().min(1, "A valid start date is required"),
  endAt: z.string().optional(),
  kind: z.string().trim().max(60).optional().default("Meeting"),
  projectId: z.string().nullable().optional(),
  dealId: z.string().nullable().optional(),
  ownerId: z.string().nullable().optional(),
  notes: z.string().max(2000).optional().default(""),
});

function authErrorStatus(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg === "UNAUTHORIZED") return 401;
  if (msg === "FORBIDDEN" || msg === "PASSWORD_CHANGE_REQUIRED") return 403;
  return 500;
}

type PopulatedUser = { _id: unknown; name?: string } | null | undefined;
type PopulatedProject = { _id: unknown; name?: string } | null | undefined;
type PopulatedDeal =
  | { _id: unknown; title?: string; leadId?: string; companyName?: string }
  | null
  | undefined;

type LeanTask = {
  _id: unknown;
  code?: string;
  title: string;
  description?: string;
  type?: string;
  status: string;
  priority: string;
  assigneeId?: unknown;
  startDate?: Date;
  dueDate?: Date;
};

type LeanList = {
  _id: unknown;
  name: string;
  tasks?: LeanTask[];
};

type LeanProject = {
  _id: unknown;
  name: string;
  dealId?: unknown;
  lists?: LeanList[];
};

export async function GET(req: Request) {
  try {
    await requireUser();
    await connectDB();

    const params = new URL(req.url).searchParams;
    const filterAssignee = params.get("assigneeId")?.trim() || "";
    const filterProject = params.get("projectId")?.trim() || "";
    const filterDeal = params.get("dealId")?.trim() || "";
    const filterModule = params.get("module")?.trim() || "";
    const filterFrom = params.get("from")?.trim() || "";
    const filterTo = params.get("to")?.trim() || "";

    const [leads, projects, meetings, users] = await Promise.all([
      Lead.find({
        $or: [
          {
            "nextAction.dueDate": { $exists: true, $ne: null },
            "nextAction.status": { $ne: "Completed" },
          },
          {
            expectedCloseDate: { $exists: true, $ne: null },
            stage: { $nin: ["Won", "Lost"] },
          },
        ],
      })
        .select(
          "leadId title companyName stage nextAction expectedCloseDate assignedTo projectId"
        )
        .populate("assignedTo", "name")
        .populate("nextAction.assignedTo", "name")
        .lean(),
      Project.find({ status: "Active" })
        .select("name accountId dealId lists")
        .lean(),
      WorkspaceEvent.find()
        .populate("projectId", "name")
        .populate("dealId", "title leadId companyName")
        .populate("ownerId", "name")
        .sort({ startAt: 1 })
        .limit(500)
        .lean(),
      User.find({ isActive: true }).select("name").lean(),
    ]);

    const userMap = new Map<string, string>();
    for (const u of users) {
      userMap.set(String(u._id), u.name);
    }

    const followups = leads.flatMap((lead) => {
      const leadId = String(lead._id);
      const leadAssigned = lead.assignedTo as unknown as PopulatedUser;
      const action = lead.nextAction as
        | {
            title?: string;
            description?: string;
            dueDate?: Date;
            status?: string;
            assignedTo?: PopulatedUser;
          }
        | undefined;
      const actionAssignee = action?.assignedTo || leadAssigned;
      const dealAssigneeId = leadAssigned?._id ? String(leadAssigned._id) : null;
      const actionAssigneeId = actionAssignee?._id
        ? String(actionAssignee._id)
        : null;
      const linkedProjectId = lead.projectId ? String(lead.projectId) : null;

      const items = [];
      if (action?.dueDate && action.status !== "Completed") {
        items.push({
          id: `followup-${leadId}`,
          title: action.title || `Follow up: ${lead.title}`,
          date: action.dueDate,
          startDate: null,
          dueDate: action.dueDate,
          isMilestone: false,
          isSpan: false,
          type: "followup" as const,
          module: "CRM" as const,
          sourceName: lead.title,
          detail: lead.companyName || lead.leadId,
          href: `/leads/${leadId}`,
          projectId: linkedProjectId,
          projectName: null,
          listId: null,
          listName: null,
          taskId: null,
          taskCode: null,
          taskStatus: null,
          taskPriority: null,
          dealId: leadId,
          dealTitle: lead.title,
          leadCode: lead.leadId,
          eventId: null,
          kind: "Follow-up",
          notes: action.description || "",
          assigneeId: actionAssigneeId,
          assigneeName: actionAssignee?.name || null,
          nextAction: {
            title: action.title || "",
            description: action.description || "",
            assignedTo: actionAssigneeId || "",
            status: action.status || "Pending",
          },
        });
      }

      if (lead.expectedCloseDate && !["Won", "Lost"].includes(lead.stage)) {
        items.push({
          id: `close-${leadId}`,
          title: `Close: ${lead.title}`,
          date: lead.expectedCloseDate,
          startDate: null,
          dueDate: lead.expectedCloseDate,
          isMilestone: false,
          isSpan: false,
          type: "deal" as const,
          module: "CRM" as const,
          sourceName: lead.title,
          detail: lead.companyName || lead.leadId,
          href: `/leads/${leadId}`,
          projectId: linkedProjectId,
          projectName: null,
          listId: null,
          listName: null,
          taskId: null,
          taskCode: null,
          taskStatus: null,
          taskPriority: null,
          dealId: leadId,
          dealTitle: lead.title,
          leadCode: lead.leadId,
          eventId: null,
          kind: "Expected close",
          notes: `Stage: ${lead.stage}`,
          assigneeId: dealAssigneeId,
          assigneeName: leadAssigned?.name || null,
          nextAction: null,
        });
      }
      return items;
    });

    const tasks = (projects as unknown as LeanProject[]).flatMap((project) => {
      const projectId = String(project._id);
      const linkedDealId = project.dealId ? String(project.dealId) : null;
      return (project.lists || []).flatMap((list) => {
        const listId = String(list._id);
        return (list.tasks || []).flatMap((task) => {
          const primaryDate = task.dueDate || task.startDate;
          if (!primaryDate || task.status === "Done") return [];
          const taskId = String(task._id);
          const assigneeId = task.assigneeId ? String(task.assigneeId) : null;
          const hasStart = Boolean(task.startDate);
          const hasDue = Boolean(task.dueDate);
          const isMilestone = hasDue && !hasStart;
          const isSpan = hasStart && hasDue;

          return [
            {
              id: `task-${taskId}`,
              title: task.title,
              date: primaryDate,
              startDate: task.startDate || null,
              dueDate: task.dueDate || null,
              isMilestone,
              isSpan,
              type: "task" as const,
              module: "Projects" as const,
              sourceName: project.name,
              detail: `${list.name} · ${task.status}`,
              href: `/projects?projectId=${projectId}`,
              projectId,
              projectName: project.name,
              listId,
              listName: list.name,
              taskId,
              taskCode: task.code || null,
              taskStatus: task.status,
              taskPriority: task.priority,
              dealId: linkedDealId,
              dealTitle: null,
              leadCode: null,
              eventId: null,
              kind: task.type === "epic" ? "Epic" : task.type === "subtask" ? "Subtask" : "Task",
              notes: task.description || "",
              assigneeId,
              assigneeName: assigneeId ? userMap.get(assigneeId) || null : null,
              nextAction: null,
            },
          ];
        });
      });
    });

    const events = meetings.map((event) => {
      const projectRef = event.projectId as unknown as PopulatedProject;
      const dealRef = event.dealId as unknown as PopulatedDeal;
      const ownerRef = event.ownerId as unknown as PopulatedUser;
      const eventId = String(event._id);
      return {
        id: `event-${eventId}`,
        title: event.title,
        date: event.startAt,
        startDate: event.startAt,
        dueDate: event.endAt || event.startAt,
        isMilestone: false,
        isSpan: false,
        type: "meeting" as const,
        module: "Meetings" as const,
        sourceName:
          projectRef?.name || dealRef?.title || "Team meeting",
        detail: event.kind || "Meeting",
        href: projectRef?._id
          ? `/projects?projectId=${String(projectRef._id)}`
          : dealRef?._id
            ? `/leads/${String(dealRef._id)}`
            : "/calendar",
        projectId: projectRef?._id ? String(projectRef._id) : null,
        projectName: projectRef?.name || null,
        listId: null,
        listName: null,
        taskId: null,
        taskCode: null,
        taskStatus: null,
        taskPriority: null,
        dealId: dealRef?._id ? String(dealRef._id) : null,
        dealTitle: dealRef?.title || null,
        leadCode: dealRef?.leadId || null,
        eventId,
        kind: event.kind || "Meeting",
        notes: event.notes || "",
        assigneeId: ownerRef?._id ? String(ownerRef._id) : null,
        assigneeName: ownerRef?.name || null,
        nextAction: null,
      };
    });

    let combined = [...followups, ...tasks, ...events];

    if (filterAssignee) {
      combined = combined.filter((item) => item.assigneeId === filterAssignee);
    }
    if (filterProject) {
      combined = combined.filter((item) => item.projectId === filterProject);
    }
    if (filterDeal) {
      combined = combined.filter((item) => item.dealId === filterDeal);
    }
    if (filterModule) {
      combined = combined.filter((item) => item.module === filterModule);
    }
    if (filterFrom) {
      const fromMs = new Date(`${filterFrom}T00:00:00`).getTime();
      if (!Number.isNaN(fromMs)) {
        combined = combined.filter((item) => {
          const endMs = new Date(item.dueDate || item.date).getTime();
          return endMs >= fromMs;
        });
      }
    }
    if (filterTo) {
      const toMs = new Date(`${filterTo}T23:59:59.999`).getTime();
      if (!Number.isNaN(toMs)) {
        combined = combined.filter((item) => {
          const startMs = new Date(item.startDate || item.date).getTime();
          return startMs <= toMs;
        });
      }
    }

    combined.sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    return NextResponse.json(combined);
  } catch (error) {
    const status = authErrorStatus(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await connectDB();

    const parsed = createEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid meeting data" },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const startAt = new Date(body.startAt);
    const endAt = body.endAt ? new Date(body.endAt) : new Date(startAt);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      return NextResponse.json(
        { error: "A valid start and end date are required" },
        { status: 400 }
      );
    }
    if (endAt < startAt) {
      return NextResponse.json(
        { error: "End time must follow start time" },
        { status: 400 }
      );
    }

    let ownerId = user.id;
    if (body.ownerId && mongoose.isValidObjectId(body.ownerId)) {
      const ownerExists = await User.exists({
        _id: body.ownerId,
        isActive: true,
      });
      if (!ownerExists) {
        return NextResponse.json(
          { error: "Selected owner is invalid" },
          { status: 400 }
        );
      }
      ownerId = body.ownerId;
    }

    const projectId =
      body.projectId && mongoose.isValidObjectId(body.projectId)
        ? body.projectId
        : null;
    const dealId =
      body.dealId && mongoose.isValidObjectId(body.dealId)
        ? body.dealId
        : null;

    const event = await WorkspaceEvent.create({
      title: body.title,
      startAt,
      endAt,
      ownerId,
      projectId,
      dealId,
      kind: body.kind || "Meeting",
      notes: body.notes || "",
    });

    return NextResponse.json(event, { status: 201 });
  } catch (error) {
    const status = authErrorStatus(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: status === 500 ? 400 : status }
    );
  }
}
