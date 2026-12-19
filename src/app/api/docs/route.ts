import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { WorkspaceDoc } from "@/lib/docs-model";

const createDocSchema = z.object({
  title: z.string().trim().min(1, "Document title is required").max(200),
  contentMd: z.string().optional().default(""),
  projectId: z.string().nullable().optional(),
  listId: z.string().nullable().optional(),
  taskId: z.string().nullable().optional(),
});

function authErrorStatus(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg === "UNAUTHORIZED") return 401;
  if (msg === "FORBIDDEN" || msg === "PASSWORD_CHANGE_REQUIRED") return 403;
  return 500;
}

function toObjectIdOrNull(value?: string | null) {
  if (!value) return null;
  return mongoose.isValidObjectId(value) ? value : null;
}

export async function GET(req: Request) {
  try {
    await requireUser();
    await connectDB();

    const params = new URL(req.url).searchParams;
    const q = params.get("q")?.trim();
    const projectId = params.get("projectId")?.trim();

    const filter: Record<string, unknown> = {};
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(escaped, "i");
      filter.$or = [{ title: re }, { contentMd: re }];
    }

    if (projectId === "none") {
      filter.projectId = null;
    } else if (projectId && mongoose.isValidObjectId(projectId)) {
      filter.projectId = projectId;
    }

    const docs = await WorkspaceDoc.find(filter)
      .select(
        "title contentMd projectId listId taskId authorId updatedBy createdAt updatedAt linkedTasks versions._id"
      )
      .populate("authorId", "name")
      .populate("updatedBy", "name")
      .sort({ updatedAt: -1 })
      .limit(150)
      .lean();

    const serialized = docs.map((doc) => {
      const d = doc as unknown as {
        versions?: unknown[];
        [key: string]: unknown;
      };
      const versionCount = Array.isArray(d.versions) ? d.versions.length : 0;
      const rest = { ...d };
      delete rest.versions;
      return { ...rest, versionCount };
    });

    return NextResponse.json(serialized);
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

    const parsed = createDocSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid document data" },
        { status: 400 }
      );
    }

    const projectId = toObjectIdOrNull(parsed.data.projectId);
    const listId = projectId ? toObjectIdOrNull(parsed.data.listId) : null;
    const taskId = listId ? toObjectIdOrNull(parsed.data.taskId) : null;

    const created = await WorkspaceDoc.create({
      title: parsed.data.title,
      contentMd: parsed.data.contentMd,
      projectId,
      listId,
      taskId,
      authorId: user.id,
      updatedBy: user.id,
    });

    const populated = await WorkspaceDoc.findById(created._id)
      .populate("authorId", "name")
      .populate("updatedBy", "name")
      .populate("versions.savedBy", "name")
      .populate("linkedTasks.createdBy", "name")
      .lean();

    return NextResponse.json(populated, { status: 201 });
  } catch (error) {
    const status = authErrorStatus(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: status === 500 ? 400 : status }
    );
  }
}
