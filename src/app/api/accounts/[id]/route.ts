import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Account } from "@/lib/account-model";
import { User } from "@/lib/models";

type Context = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, context: Context) {
  try {
    await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid account" }, { status: 400 });
    const body = await req.json(); const account = await Account.findById(id);
    if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    if (body.name !== undefined) {
      const name = String(body.name).trim(); if (!name) return NextResponse.json({ error: "Account name is required" }, { status: 400 });
      const duplicate = await Account.findOne({ _id: { $ne: id }, name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } });
      if (duplicate) return NextResponse.json({ error: "An account with this name already exists" }, { status: 409 });
      account.name = name;
    }
    for (const field of ["industry", "website", "size", "notes"] as const) if (body[field] !== undefined) account[field] = String(body[field] || "").trim();
    if (body.ownerId !== undefined) {
      if (body.ownerId && !await User.exists({ _id: body.ownerId, isActive: true })) return NextResponse.json({ error: "Account owner is invalid" }, { status: 400 });
      account.ownerId = body.ownerId || undefined;
    }
    await account.save(); return NextResponse.json(account);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}

export async function DELETE(_req: Request, context: Context) {
  try {
    await requireUser(); await connectDB(); const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid account" }, { status: 400 });
    const removed = await Account.findByIdAndDelete(id); if (!removed) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 400 }); }
}
