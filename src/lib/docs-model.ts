import { Schema, models, model } from "mongoose";

const docVersionSchema = new Schema(
  {
    title: { type: String, trim: true },
    contentMd: { type: String, default: "" },
    savedBy: { type: Schema.Types.ObjectId, ref: "User" },
    note: { type: String, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const linkedTaskSchema = new Schema(
  {
    taskId: { type: Schema.Types.ObjectId, required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    listId: { type: Schema.Types.ObjectId, required: true },
    taskCode: { type: String, default: "" },
    title: { type: String, required: true, trim: true },
    excerpt: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const docSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    contentMd: { type: String, default: "" },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", default: null },
    listId: { type: Schema.Types.ObjectId, default: null },
    taskId: { type: Schema.Types.ObjectId, default: null },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    versions: { type: [docVersionSchema], default: [] },
    linkedTasks: { type: [linkedTaskSchema], default: [] },
  },
  { timestamps: true }
);

docSchema.index({ title: "text", contentMd: "text" });
docSchema.index({ projectId: 1, updatedAt: -1 });

export const WorkspaceDoc =
  models.WorkspaceDoc || model("WorkspaceDoc", docSchema);
