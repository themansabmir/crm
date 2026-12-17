import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";

function response(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const configuredToken = process.env.BOOTSTRAP_TOKEN;
  if (!configuredToken || configuredToken.length < 32) return response({ error: "Bootstrap is not configured" }, 503);

  const { token } = await params;
  const supplied = Buffer.from(token);
  const expected = Buffer.from(configuredToken);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return response({ error: "Not found" }, 404);

  const { INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD, INITIAL_ADMIN_NAME } = process.env;
  if (!INITIAL_ADMIN_EMAIL || !INITIAL_ADMIN_PASSWORD || INITIAL_ADMIN_PASSWORD.length < 12) {
    return response({ error: "Initial admin environment variables are missing or invalid" }, 503);
  }

  try {
    await connectDB();
    const email = INITIAL_ADMIN_EMAIL.toLowerCase();
    if (await User.exists({ email })) return response({ error: "Initial admin already exists" }, 409);
    const user = await User.create({
      name: INITIAL_ADMIN_NAME || "ElqoraLabs Admin",
      email,
      passwordHash: await bcrypt.hash(INITIAL_ADMIN_PASSWORD, 12),
      role: "Super Admin",
      isActive: true,
      mustChangePassword: true,
    });
    return response({ ok: true, message: "Initial Super Admin created", user: { name: user.name, email: user.email, role: user.role } }, 201);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return response({ error: "Initial admin already exists" }, 409);
    return response({ error: "Could not connect to the database or create the initial admin" }, 503);
  }
}
