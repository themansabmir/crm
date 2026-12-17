import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["Super Admin", "Member"], default: "Member" },
  isActive: { type: Boolean, default: true },
  mustChangePassword: { type: Boolean, default: false },
}, { timestamps: true, collection: "users" });
const User = mongoose.models.User || mongoose.model("User", userSchema);

async function seed() {
  const { MONGODB_URI, INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD, INITIAL_ADMIN_NAME } = process.env;
  if (!MONGODB_URI) throw new Error("Set MONGODB_URI in .env.local before seeding.");
  if (!INITIAL_ADMIN_EMAIL || !INITIAL_ADMIN_PASSWORD) throw new Error("Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD before seeding.");
  if (INITIAL_ADMIN_PASSWORD.length < 12) throw new Error("INITIAL_ADMIN_PASSWORD must be at least 12 characters.");

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  const email = INITIAL_ADMIN_EMAIL.toLowerCase();
  if (await User.exists({ email })) {
    console.log("Initial admin already exists; no changes made.");
    return;
  }
  await User.create({
    name: INITIAL_ADMIN_NAME || "ElqoraLabs Admin",
    email,
    passwordHash: await bcrypt.hash(INITIAL_ADMIN_PASSWORD, 12),
    role: "Super Admin",
    isActive: true,
    mustChangePassword: true,
  });
  console.log("Initial Super Admin created. Sign in and change the password.");
}

seed()
  .catch((error) => { console.error(error.message || error); process.exitCode = 1; })
  .finally(async () => { await mongoose.disconnect(); });
