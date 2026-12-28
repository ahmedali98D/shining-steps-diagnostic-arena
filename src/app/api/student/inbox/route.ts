import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";
import { notifyTeacherOfBookings } from "@/lib/notify";

// Student inbox: pending requests from the center pop up on the student's
// dashboard. The client polls this endpoint, so a request the admin sends
// appears within seconds of the student opening (or using) their account.
// The inbox also carries the class teacher's weekly availability plus the
// student's own booked classes, so they can book as many classes and hours
// as they need, from the popup or from their dashboard panel.

const SLOT_START = 7 * 60; // 07:00
const SLOT_END = 21 * 60; // 21:00 last slot start
const CENTER_OFFSET_MIN = 8 * 60; // center time = GMT+8
const MAX_SLOTS_PER_SUBMIT = 20;
const MAX_PENDING_PER_STUDENT = 60;

export async function GET() {
  try {
    const student = await requireRole("STUDENT");

    const [fr, sr, enrollment, bookings] = await Promise.all([
      db.feedbackRequest.findFirst({
        where: { studentId: student.id, status: "PENDING" },
        select: { id: true, message: true, createdAt: true },
      }),
      db.sessionRequest.findFirst({
        where: { studentId: student.id, status: "PENDING" },
        select: { id: true, note: true, createdAt: true, teacher: { select: { name: true } } },
      }),
      db.enrollment.findFirst({
        where: { studentId: student.id },
        include: { class: { select: { id: true, teacherId: true, teacher: { select: { name: true } } } } },
      }),
      db.bookingSlot.findMany({
        where: { studentId: student.id, status: "PENDING", preferredAt: { gte: new Date() } },
        orderBy: { preferredAt: "asc" },
        take: 60,
        select: { id: true, preferredAt: true, source: true },
      }),
    ]);

    const teacherId = enrollment?.class?.teacherId || null;
    const availability = teacherId
      ? await db.teacherAvailability.findMany({
          where: { teacherId },
          select: { weekday: true, startMin: true, endMin: true },
        })
      : [];

    return ok({
      feedbackReq: fr ? { id: fr.id, message: fr.message } : null,
      sessionReq: sr ? { id: sr.id, note: sr.note, teacherName: sr.teacher.name } : null,
      teacherName: enrollment?.class?.teacher?.name || null,
      availability: availability.filter((a) => a.endMin > a.startMin),
      slotStart: SLOT_START,
      slotEnd: SLOT_END,
      bookings: bookings.map((b) => ({ id: b.id, preferredAt: b.preferredAt, source: b.source })),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const student = await requireRole("STUDENT");
    const body = await req.json();
    const type = String(body?.type || "").toUpperCase();

    if (type === "FEEDBACK") {
      const requestId = String(body?.requestId || "").trim();
      const fr = await db.feedbackRequest.findUnique({ where: { id: requestId } });
      if (!fr || fr.studentId !== student.id) return fail("This request was not found");
      if (fr.status !== "PENDING") return fail("This request was already answered");

      const clamp = (v: unknown) => {
        const n = Math.round(Number(v));
        return n >= 1 && n <= 5 ? n : 0;
      };
      const teacherScore = clamp(body?.teacherScore);
      const curriculumScore = clamp(body?.curriculumScore);
      const atmosphereScore = clamp(body?.atmosphereScore);
      if (!teacherScore || !curriculumScore || !atmosphereScore) return fail("Rate all three with stars from 1 to 5");
      const comment = String(body?.comment || "").trim();
      if (comment.length < 3) return fail("Write a short note, a few words are enough");

      // Plain sequential statements, no $transaction (see availability route):
      // create the response first, then flag the request as answered.
      const already = await db.feedbackResponse.findFirst({ where: { requestId: fr.id } });
      if (already) return fail("This request was already answered");
      await db.feedbackResponse.create({
        data: {
          requestId: fr.id,
          studentId: student.id,
          teacherScore,
          curriculumScore,
          atmosphereScore,
          comment: comment.slice(0, 2000),
        },
      });
      await db.feedbackRequest.update({ where: { id: fr.id }, data: { status: "DONE" } });
      return ok({ submitted: true });
    }

    // The admin invited this student to book. One invite, many booked classes.
    if (type === "SESSION") {
      const requestId = String(body?.requestId || "").trim();
      const sr = await db.sessionRequest.findUnique({ where: { id: requestId } });
      if (!sr || sr.studentId !== student.id) return fail("This request was not found");
      if (sr.status !== "PENDING") return fail("This request was already answered");

      const slots = await validSlots(student.id, sr.teacherId, body?.slots);
      if (!slots.ok) return fail(slots.error);

      const note = String(body?.note || "").trim();
      // Plain statements again: book the hours first, then mark the invite
      // answered. A retried submit can never double-book the same hour.
      const booked = await saveFreshSlots(student.id, sr.teacherId, slots.list, "INVITE");
      await db.sessionRequest.update({
        where: { id: sr.id },
        data: { status: "DONE", preferredAt: slots.list[0] || null, note: note.slice(0, 500) },
      });
      if (booked.slots.length > 0) {
        await notifyTeacherOfBookings(student.name, sr.teacherId, booked.slots);
      }
      return ok({ submitted: true, booked: booked.count });
    }

    // Standing panel: the student books more classes any time, no invite needed.
    if (type === "BOOK") {
      const enrollment = await db.enrollment.findFirst({
        where: { studentId: student.id },
        include: { class: { select: { teacherId: true } } },
      });
      const teacherId = enrollment?.class?.teacherId;
      if (!teacherId) return fail("Join a class first. The Admin will place you in one soon.");

      const slots = await validSlots(student.id, teacherId, body?.slots);
      if (!slots.ok) return fail(slots.error);

      const booked = await saveFreshSlots(student.id, teacherId, slots.list, "STUDENT");
      if (booked.slots.length > 0) {
        await notifyTeacherOfBookings(student.name, teacherId, booked.slots);
      }
      return ok({ submitted: true, booked: booked.count });
    }

    return fail("Unknown request type");
  } catch (err) {
    return handleError(err);
  }
}

// Book the validated hours, skipping any hour the student already has
// pending, so a retried submit never double-books the same class.
// Returns both the count for the response and the exact hours that were
// created, so the Telegram alert only ever mentions genuinely new classes.
async function saveFreshSlots(studentId: string, teacherId: string, list: Date[], source: string): Promise<{ count: number; slots: Date[] }> {
  const existing = await db.bookingSlot.findMany({
    where: { studentId, status: "PENDING" },
    select: { preferredAt: true },
  });
  const have = new Set(existing.map((e) => e.preferredAt.getTime()));
  const fresh = list.filter((d) => !have.has(d.getTime()));
  if (fresh.length > 0) {
    await db.bookingSlot.createMany({
      data: fresh.map((when) => ({ studentId, teacherId, preferredAt: when, source })),
    });
  }
  return { count: fresh.length, slots: fresh };
}

// Validate every chosen slot server-side: future, inside the teacher's weekly
// availability window, not duplicated. Everything is measured in center time
// (Philippines, GMT+8, fixed offset, no DST), never in server time.
async function validSlots(
  studentId: string,
  teacherId: string,
  raw: unknown
): Promise<{ ok: true; list: Date[] } | { ok: false; error: string }> {
  const arr: unknown[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (arr.length === 0) return { ok: false, error: "Pick at least one class time" };
  if (arr.length > MAX_SLOTS_PER_SUBMIT) return { ok: false, error: `Choose up to ${MAX_SLOTS_PER_SUBMIT} classes at once` };

  const pendingCount = await db.bookingSlot.count({ where: { studentId, status: "PENDING" } });
  if (pendingCount + arr.length > MAX_PENDING_PER_STUDENT) {
    return { ok: false, error: "You already have many classes waiting. The Admin will confirm them first." };
  }

  const windows = await db.teacherAvailability.findMany({ where: { teacherId } });
  const seen = new Set<number>();
  const list: Date[] = [];
  for (const r of arr) {
    const when = new Date(String(r));
    if (Number.isNaN(when.getTime())) return { ok: false, error: "One of the times is not valid" };
    if (when.getTime() < Date.now() - 60 * 1000) return { ok: false, error: "One of the times is in the past" };

    const wall = new Date(when.getTime() + CENTER_OFFSET_MIN * 60 * 1000);
    const weekday = wall.getUTCDay();
    const minutes = wall.getUTCHours() * 60 + wall.getUTCMinutes();
    const inside = windows.some((a) => weekday === a.weekday && minutes >= a.startMin && minutes < a.endMin);
    if (!inside) return { ok: false, error: "Sorry, your teacher is not available at one of those times. Pick a lit slot instead." };
    if (seen.has(when.getTime())) continue;
    seen.add(when.getTime());
    list.push(when);
  }
  if (list.length === 0) return { ok: false, error: "Pick at least one class time" };
  return { ok: true, list };
}
