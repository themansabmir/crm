import { Schema, models, model } from "mongoose";

const accountSchema = new Schema({
  name: { type: String, required: true, trim: true },
  industry: { type: String, trim: true },
  website: { type: String, trim: true },
  location: { type: String, trim: true },
  sourceProspectId: { type: Schema.Types.ObjectId, ref: "Prospect", unique: true, sparse: true },
  size: { type: String, trim: true },
  ownerId: { type: Schema.Types.ObjectId, ref: "User" },
  notes: { type: String, trim: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

accountSchema.index({ name: 1 });
accountSchema.index({ name: "text", industry: "text", website: "text" });

export const Account = models.Account || model("Account", accountSchema);
