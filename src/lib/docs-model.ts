import { Schema, models, model } from "mongoose";

const docVersionSchema = new Schema({ contentMd: { type: String, default: "" }, savedBy: { type: Schema.Types.ObjectId, ref: "User" }, createdAt: { type: Date, default: Date.now } }, { _id: true });
const docSchema = new Schema({ title: { type: String, required: true, trim: true }, contentMd: { type: String, default: "" }, projectId: { type: Schema.Types.ObjectId, ref: "Project", default: null }, listId: { type: Schema.Types.ObjectId, default: null }, taskId: { type: Schema.Types.ObjectId, default: null }, authorId: { type: Schema.Types.ObjectId, ref: "User", required: true }, updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }, versions: { type: [docVersionSchema], default: [] } }, { timestamps: true });
docSchema.index({ title: "text", contentMd: "text" });

export const WorkspaceDoc = models.WorkspaceDoc || model("WorkspaceDoc", docSchema);
