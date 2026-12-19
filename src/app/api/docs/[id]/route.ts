import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { WorkspaceDoc } from "@/lib/docs-model";

type Context = { params: Promise<{ id: string }> };

const patchDocSchema = z.object({
  action: z.enum(["update", "restoreVersion", "linkTask"]).optional(),
  title: z.string().trim().min(1, "Document title cannot be empty").max(200).optional(),
  contentMd: z.string().optional(),
  projectId: z.string().nullable().optional(),
  listId: z.string().nullable().optional(),
  taskId: z.string().nullable().optional(),
  saveMode: z.enum(["manual", "autosave"]).optional(),
  versionId: z.string().optional(),
  linkedTask: z
    .object({
      taskId: z.string(),
      projectId: z.string(),
      listId: z.string(),
      taskCode: z.string().optional().default(""),
      title: z.string().trim().min(1),
      excerpt: z.string().optional().default(""),
    })
    .optional(),
});

function authErrorStatus(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg === "UNAUTHORIZED") return 401;
  if (msg === "FORBIDDEN" || msg === "PASSWORD_CHANGE_REQUIRED") return 403;
  return 400;
}

async function loadPopulatedDoc(id: string) {
  const doc = await WorkspaceDoc.findById(id)
    .populate("authorId", "name email")
    .populate("updatedBy", "name email")
    .populate("versions.savedBy", "name email")
    .populate("linkedTasks.createdBy", "name")
    .lean();

  if (!doc) return null;

  const typed = doc as unknown as {
    versions?: Array<{ createdAt?: Date | string }>;
    [key: string]: unknown;
  };
  if (Array.isArray(typed.versions)) {
    typed.versions = [...typed.versions].sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    );
  }
  return typed;
}

export async function GET(_req: Request, context: Context) {
  try {
    await requireUser();
    await connectDB();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid document" }, { status: 400 });
    }
    const doc = await loadPopulatedDoc(id);
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    return NextResponse.json(doc);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: authErrorStatus(error) }
    );
  }
}

export async function PATCH(req: Request, context: Context) {
  try {
    const user = await requireUser();
    await connectDB();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid document" }, { status: 400 });
    }

    const parsed = patchDocSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const doc = await WorkspaceDoc.findById(id);
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    if (body.action === "restoreVersion") {
      if (!body.versionId || !mongoose.isValidObjectId(body.versionId)) {
        return NextResponse.json({ error: "Invalid version ID" }, { status: 400 });
      }
      const target = doc.versions.id(body.versionId);
      if (!target) {
        return NextResponse.json({ error: "Version snapshot not found" }, { status: 404 });
      }
      if (doc.contentMd !== target.contentMd && doc.contentMd.trim()) {
        doc.versions.push({
          title: doc.title,
          contentMd: doc.contentMd,
          savedBy: user.id,
          note: "Before restore",
          createdAt: new Date(),
        });
      }
      doc.contentMd = target.contentMd ?? "";
      if (target.title) {
        doc.title = target.title;
      }
      doc.updatedBy = new mongoose.Types.ObjectId(user.id);
      if (doc.versions.length > 60) {
        doc.versions = doc.versions.slice(-60);
      }
      await doc.save();
      const populated = await loadPopulatedDoc(id);
      return NextResponse.json(populated);
    }

    if (body.action === "linkTask" && body.linkedTask) {
      const { taskId, projectId, listId, taskCode, title, excerpt } =
        body.linkedTask;
      if (
        !mongoose.isValidObjectId(taskId) ||
        !mongoose.isValidObjectId(projectId) ||
        !mongoose.isValidObjectId(listId)
      ) {
        return NextResponse.json({ error: "Invalid task reference" }, { status: 400 });
      }
      const exists = doc.linkedTasks.some(
        (item: { taskId: unknown }) => String(item.taskId) === taskId
      );
      if (!exists) {
        doc.linkedTasks.push({
          taskId,
          projectId,
          listId,
          taskCode,
          title,
          excerpt,
          createdBy: user.id,
          createdAt: new Date(),
        });
      }
      doc.updatedBy = new mongoose.Types.ObjectId(user.id);
      await doc.save();
      const populated = await loadPopulatedDoc(id);
      return NextResponse.json(populated);
    }

    const nextContent =
      body.contentMd === undefined ? doc.contentMd : String(body.contentMd);
    const contentChanged = nextContent !== doc.contentMd;

    if (contentChanged && doc.contentMd.trim()) {
      const isAutosave = body.saveMode === "autosave";
      const lastVersion =
        doc.versions.length > 0
          ? doc.versions[doc.versions.length - 1]
          : null;
      const elapsedMs = lastVersion?.createdAt
        ? Date.now() - new Date(lastVersion.createdAt).getTime()
        : Infinity;

      if (!isAutosave || elapsedMs >= 120_000) {
        doc.versions.push({
          title: doc.title,
          contentMd: doc.contentMd,
          savedBy: user.id,
          note: isAutosave ? "Autosave snapshot" : "Manual save",
          createdAt: new Date(),
        });
      }
    }

    if (body.title !== undefined) {
      doc.title = body.title;
    }

    if (body.projectId !== undefined) {
      if (!body.projectId) {
        doc.projectId = null;
        doc.listId = null;
        doc.taskId = null;
      } else {
        if (!mongoose.isValidObjectId(body.projectId)) {
          return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
        }
        const changedProject = String(doc.projectId || "") !== body.projectId;
        doc.projectId = new mongoose.Types.ObjectId(body.projectId);
        if (changedProject && body.listId === undefined) {
          doc.listId = null;
          doc.taskId = null;
        }
      }
    }

    if (body.listId !== undefined) {
      if (!body.listId) {
        doc.listId = null;
        doc.taskId = null;
      } else {
        if (!mongoose.isValidObjectId(body.listId)) {
          return NextResponse.json({ error: "Invalid list ID" }, { status: 400 });
        }
        const changedList = String(doc.listId || "") !== body.listId;
        doc.listId = new mongoose.Types.ObjectId(body.listId);
        if (changedList && body.taskId === undefined) {
          doc.taskId = null;
        }
      }
    }

    if (body.taskId !== undefined) {
      if (!body.taskId) {
        doc.taskId = null;
      } else {
        if (!mongoose.isValidObjectId(body.taskId)) {
          return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
        }
        doc.taskId = new mongoose.Types.ObjectId(body.taskId);
      }
    }

    doc.contentMd = nextContent;
    doc.updatedBy = new mongoose.Types.ObjectId(user.id);
    if (doc.versions.length > 60) {
      doc.versions = doc.versions.slice(-60);
    }

    await doc.save();
    const populated = await loadPopulatedDoc(id);
    return NextResponse.json(populated);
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
      return NextResponse.json({ error: "Invalid document" }, { status: 400 });
    }
    const deleted = await WorkspaceDoc.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: authErrorStatus(error) }
    );
  }
}
