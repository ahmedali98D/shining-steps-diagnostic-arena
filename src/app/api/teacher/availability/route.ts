import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireCertifiedTeacher } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// Weekly availability of the signed-in teacher. The student booking popup
// dims every slot outside these windows with "your teacher is not available".

const DAY_MIN = 6 * 60; // 06:00 earliest bookable slot
const NIGHT_MIN = 22 * 60; // 22:00 latest slot end

export async function GET() {
  try {
    const user = await requireCertifiedTeacher();
    const rows = await db.teacherAvailability.findMany({
      where: { teacherId: user.id },
      orderBy: { weekday: "asc" },
    });
    return ok(
      rows
        .filter((r) => r.endMin > r.startMin)
        .map((r) => ({ weekday: r.weekday, startMin: r.startMin, endMin: r.endMin }))
    );
  } catch (err) {
    return handleError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireCertifiedTeacher();
    // The center admin may teach private students too, so the admin edits
    // their own weekly hours here exactly like a teacher does.
    if (user.role === "STUDENT") return fail("Only teachers edit their own availability", 400);
    const body = await req.json();
    const slots: { weekday: number; startMin: number; endMin: number }[] = Array.isArray(body?.slots) ? body.slots : [];

    const clean: { weekday: number; startMin: number; endMin: number }[] = [];
    for (const s of slots) {
      const weekday = Math.round(Number(s.weekday));
      const startMin = Math.round(Number(s.startMin));
      const endMin = Math.round(Number(s.endMin));
      if (!(weekday >= 0 && weekday <= 6)) return fail("Weekday must be 0 (Sunday) to 6 (Saturday)");
      if (!(Number.isFinite(startMin) && Number.isFinite(endMin))) return fail("Times are not valid");
      if (endMin <= startMin) continue; // an empty or backwards window means "not available"
      if (startMin < DAY_MIN || endMin > NIGHT_MIN) return fail("Slots must stay between 06:00 and 22:00");
      clean.push({ weekday, startMin, endMin });
    }
    const seen = new Set<number>();
    for (const c of clean) {
      if (seen.has(c.weekday)) return fail("Only one window per day is supported");
      seen.add(c.weekday);
    }

    // No $transaction here: on pooled Postgres connections the per-row creates
    // inside a transaction have shown partial, inconsistent results. Two plain
    // statements are safe: removing only the affected weekdays keeps the rest.
    await db.teacherAvailability.deleteMany({
      where: { teacherId: user.id, weekday: { in: clean.map((c) => c.weekday) } },
    });
    if (clean.length > 0) {
      await db.teacherAvailability.createMany({
        data: clean.map((c) => ({
          teacherId: user.id,
          weekday: c.weekday,
          startMin: c.startMin,
          endMin: c.endMin,
        })),
      });
    }
    return ok({ saved: clean.length });
  } catch (err) {
    return handleError(err);
  }
}
