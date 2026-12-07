import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// Student inbox: pending requests from the center pop up on the student's
// dashboard. The client polls this endpoint, so a request the admin sends
// appears within seconds of the student opening (or using) their account.
// The inbox also carries the class teacher's weekly availability so the
// booking popup can dim the slots where the teacher is not available.

const SLOT_START = 7 * 60; // 07:00
const SLOT_END = 21 * 60; // 21:00 last slot start
const CENTER_OFFSET_MIN = 8 * 60; // center time = GMT+8

export async function GET() {
  try {
    const student = await requireRole("STUDENT");

    const [fr, sr, enrollment] = await Promise.all([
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
        include: { class: { select: { id: true, teacherId: true } } },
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
      availability: availability.filter((a) => a.endMin > a.startMin),
      slotStart: SLOT_START,
      slotEnd: SLOT_END,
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

      await db.$transaction([
        db.feedbackResponse.create({
          data: {
            requestId: fr.id,
            studentId: student.id,
            teacherScore,
            curriculumScore,
            atmosphereScore,
            comment: comment.slice(0, 2000),
          },
        }),
        db.feedbackRequest.update({ where: { id: fr.id }, data: { status: "DONE" } }),
      ]);
      return ok({ submitted: true });
    }

    if (type === "SESSION") {
      const requestId = String(body?.requestId || "").trim();
      const sr = await db.sessionRequest.findUnique({ where: { id: requestId } });
      if (!sr || sr.studentId !== student.id) return fail("This request was not found");
      if (sr.status !== "PENDING") return fail("This request was already answered");

      const slotIso = String(body?.slot || "");
      const when = new Date(slotIso);
      if (!slotIso || Number.isNaN(when.getTime())) return fail("Pick a date and a time slot");
      if (when.getTime() < Date.now() - 60 * 1000) return fail("That time is in the past");

      // Server-side guard: the chosen slot must sit inside the teacher's
      // availability window for that weekday. Everything is measured in center
      // time (Philippines, GMT+8, fixed offset, no DST), never in server time.
      const wall = new Date(when.getTime() + CENTER_OFFSET_MIN * 60 * 1000);
      const weekday = wall.getUTCDay();
      const minutes = wall.getUTCHours() * 60 + wall.getUTCMinutes();
      const rows = await db.teacherAvailability.findMany({ where: { teacherId: sr.teacherId, weekday } });
      const inside = rows.some((a) => minutes >= a.startMin && minutes < a.endMin);
      if (!inside) return fail("Sorry, your teacher is not available at that time. Pick a lit slot instead.");

      const note = String(body?.note || "").trim();
      await db.sessionRequest.update({
        where: { id: sr.id },
        data: { status: "DONE", preferredAt: when, note: note.slice(0, 500) },
      });
      return ok({ submitted: true });
    }

    return fail("Unknown request type");
  } catch (err) {
    return handleError(err);
  }
}
