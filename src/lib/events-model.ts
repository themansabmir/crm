import { Schema, models, model } from "mongoose";

const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", default: null },
    dealId: { type: Schema.Types.ObjectId, ref: "Lead", default: null },
    kind: { type: String, default: "Meeting", trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

eventSchema.index({ startAt: 1, ownerId: 1 });

export const WorkspaceEvent =
  models.WorkspaceEvent || model("WorkspaceEvent", eventSchema);
