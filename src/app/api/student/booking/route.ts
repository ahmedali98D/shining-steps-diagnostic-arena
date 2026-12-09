import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// A student cancels one of their own booked classes. The Admin can also
// cancel any booking from the communication hub (see /api/admin/requests).

export async function PATCH(req: NextRequest) {
  try {
    const student = await requireRole("STUDENT");
    const body = await req.json();
    const id = String(body?.id || "").trim();
    if (!id) return fail("Missing booking id");

    const slot = await db.bookingSlot.findUnique({ where: { id } });
    if (!slot || slot.studentId !== student.id) return fail("Booking not found");
    if (slot.status !== "PENDING") return fail("That class was already cancelled");

    await db.bookingSlot.update({ where: { id }, data: { status: "CANCELLED" } });
    return ok({ cancelled: true });
  } catch (err) {
    return handleError(err);
  }
}
