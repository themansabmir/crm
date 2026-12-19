import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { setSession } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const data = z
      .object({ email: z.email(), password: z.string().min(1) })
      .parse(await req.json());
    await connectDB();
    const user = await User.findOne({
      email: data.email.toLowerCase(),
    }).select("+passwordHash");
    if (
      !user ||
      !user.isActive ||
      !(await bcrypt.compare(data.password, user.passwordHash))
    ) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const forwardedProto = req.headers.get("x-forwarded-proto");
    const isHttps =
      forwardedProto === "https" ||
      new URL(req.url).protocol === "https:";
    await setSession(user, isHttps);

    return NextResponse.json({
      user: {
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid request" },
      { status: 400 }
    );
  }
}
