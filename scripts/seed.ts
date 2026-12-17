import bcrypt from "bcryptjs";
import { connectDB } from "../src/lib/db";
import { User } from "../src/lib/models";

async function seed() {
  const email = process.env.INITIAL_ADMIN_EMAIL;
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD before seeding.");
  if (password.length < 12) throw new Error("INITIAL_ADMIN_PASSWORD must be at least 12 characters.");
  await connectDB();
  const exists = await User.exists({ email: email.toLowerCase() });
  if (exists) { console.log("Initial admin already exists; no changes made."); return; }
  await User.create({ name: process.env.INITIAL_ADMIN_NAME || "ElqoraLabs Admin", email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12), role: "Super Admin", isActive: true, mustChangePassword: true });
  console.log(`Created initial Super Admin: ${email}`);
}

seed().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { const mongoose = await import("mongoose"); await mongoose.default.disconnect(); });
