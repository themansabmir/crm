import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import { User } from "@/lib/models";
import { connectDB } from "@/lib/db";

const key = () => {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) {
    throw new Error("AUTH_SECRET must contain at least 32 characters");
  }
  return value;
};

export function sign(payload: string) {
  return createHmac("sha256", key()).update(payload).digest("base64url");
}

export async function setSession(
  user: { _id: unknown; role: string },
  isHttps = false
) {
  const body = Buffer.from(
    JSON.stringify({
      id: String(user._id),
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    })
  ).toString("base64url");

  const useSecureCookie =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.COOKIE_SECURE !== "false" && isHttps);

  (await cookies()).set("elq_session", `${body}.${sign(body)}`, {
    httpOnly: true,
    secure: useSecureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getSession() {
  const token = (await cookies()).get("elq_session")?.value;
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  ) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString());
    if (data.exp < Date.now()) return null;
    await connectDB();
    const user = await User.findOne({ _id: data.id, isActive: true })
      .select("name email role mustChangePassword")
      .lean();
    return user
      ? {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
          mustChangePassword: user.mustChangePassword,
        }
      : null;
  } catch {
    return null;
  }
}

export async function requireUser(roles?: string[]) {
  const user = await getSession();
  if (!user) throw new Error("UNAUTHORIZED");
  if (user.mustChangePassword) throw new Error("PASSWORD_CHANGE_REQUIRED");
  if (roles && !roles.includes(user.role)) throw new Error("FORBIDDEN");
  return user;
}
