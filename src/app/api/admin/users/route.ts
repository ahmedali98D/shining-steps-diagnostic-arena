import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// The Sole Admin manages every account on the platform.
// Self-registration is permanently disabled (see /api/auth/signup);
// this is the only endpoint that creates users.

export async function GET() {
  try {
    await requireRole("ADMIN");
    const users = await db.user.findMany({
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        xp: true,
        streak: true,
        certPassed: true,
        certAttempts: true,
        enrollments: { select: { class: { select: { code: true, name: true } } } },
        classesTaught: { select: { code: true, name: true } },
      },
    });
    return ok(
      users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        xp: u.xp,
        streak: u.streak,
        certPassed: u.certPassed,
        certAttempts: u.certAttempts,
        classes:
          u.role === "STUDENT"
            ? u.enrollments.map((e) => e.class.code)
            : u.classesTaught.map((c) => c.code),
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole("ADMIN");
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = body.role === "TEACHER" ? "TEACHER" : "STUDENT";
    const classCode = String(body.classCode || "").trim().toUpperCase();

    if (name.length < 2) return fail("Please enter the full name");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Please enter a valid email address");
    if (password.length < 6) return fail("Password must be at least 6 characters");

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) return fail("An account with this email already exists");

    const user = await db.user.create({
      data: { name, email, passwordHash: hashPassword(password), role },
    });

    if (role === "STUDENT" && classCode) {
      const cls = await db.class.findUnique({ where: { code: classCode } });
      if (cls) {
        await db.enrollment.create({ data: { classId: cls.id, studentId: user.id } });
      }
    }

    return ok({ id: user.id, name: user.name, email: user.email, role: user.role });
  } catch (err) {
    return handleError(err);
  }
}
