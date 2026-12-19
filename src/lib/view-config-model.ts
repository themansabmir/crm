import { Schema, models, model } from "mongoose";

const viewConfigSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  scopeType: { type: String, enum: ["project", "list", "crm_deals"], required: true },
  scopeId: { type: String, required: true, default: "" },
  activeView: { type: String, enum: ["List", "Kanban", "Table", "Gantt"], default: "List" },
  filters: { type: Schema.Types.Mixed, default: {} },
  sort: { type: Schema.Types.Mixed, default: [] },
  columns: { type: Schema.Types.Mixed, default: [] },
}, { timestamps: true });
viewConfigSchema.index({ userId: 1, scopeType: 1, scopeId: 1 }, { unique: true });

export const ViewConfig = models.ViewConfig || model("ViewConfig", viewConfigSchema);
