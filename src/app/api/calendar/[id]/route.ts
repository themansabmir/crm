import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { User } from "@/lib/models";
import { WorkspaceEvent } from "@/lib/events-model";

type Context = { params: Promise<{ id: string }> };

const updateEventSchema = z.object({
  title: z.string().trim().min(1, "Title cannot be empty").max(200).optional(),
  startAt: z.string().optional(),
  endAt: z.string().optional(),
  kind: z.string().trim().max(60).optional(),
  projectId: z.string().nullable().optional(),
  dealId: z.string().nullable().optional(),
  ownerId: z.string().nullable().optional(),
  notes: z.string().max(2000).optional(),
});

function authErrorStatus(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg === "UNAUTHORIZED") return 401;
  if (msg === "FORBIDDEN" || msg === "PASSWORD_CHANGE_REQUIRED") return 403;
  return 400;
}

export async function PATCH(req: Request, context: Context) {
  try {
    await requireUser();
    await connectDB();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
    }

    const parsed = updateEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid event update" },
        { status: 400 }
      );
    }

    const event = await WorkspaceEvent.findById(id);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const body = parsed.data;
    if (body.title !== undefined) event.title = body.title;
    if (body.kind !== undefined) event.kind = body.kind || "Meeting";
    if (body.notes !== undefined) event.notes = body.notes;

    const nextStart = body.startAt ? new Date(body.startAt) : event.startAt;
    const nextEnd = body.endAt
      ? new Date(body.endAt)
      : body.startAt && !body.endAt
        ? new Date(
            nextStart.getTime() +
              Math.max(
                0,
                new Date(event.endAt).getTime() -
                  new Date(event.startAt).getTime()
              )
          )
        : event.endAt;

    if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
      return NextResponse.json(
        { error: "Valid start and end dates are required" },
        { status: 400 }
      );
    }
    if (nextEnd < nextStart) {
      return NextResponse.json(
        { error: "End time must follow start time" },
        { status: 400 }
      );
    }
    event.startAt = nextStart;
    event.endAt = nextEnd;

    if (body.ownerId !== undefined) {
      if (body.ownerId) {
        if (!mongoose.isValidObjectId(body.ownerId)) {
          return NextResponse.json({ error: "Invalid owner ID" }, { status: 400 });
        }
        const ownerExists = await User.exists({
          _id: body.ownerId,
          isActive: true,
        });
        if (!ownerExists) {
          return NextResponse.json({ error: "Owner is invalid" }, { status: 400 });
        }
        event.ownerId = new mongoose.Types.ObjectId(body.ownerId);
      }
    }

    if (body.projectId !== undefined) {
      event.projectId =
        body.projectId && mongoose.isValidObjectId(body.projectId)
          ? new mongoose.Types.ObjectId(body.projectId)
          : null;
    }
    if (body.dealId !== undefined) {
      event.dealId =
        body.dealId && mongoose.isValidObjectId(body.dealId)
          ? new mongoose.Types.ObjectId(body.dealId)
          : null;
    }

    await event.save();
    return NextResponse.json(event);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: authErrorStatus(error) }
    );
  }
}

export async function DELETE(_req: Request, context: Context) {
  try {
    await requireUser();
    await connectDB();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
    }
    const deleted = await WorkspaceEvent.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: authErrorStatus(error) }
    );
  }
}
