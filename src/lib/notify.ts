import { db } from "@/lib/db";

// Instant Telegram alerts for new class bookings.
//
// The moment a student books class hours, the teacher gets ONE plain, human
// message on Telegram: warm wording, no robotic phrases, and every time
// written in 12-hour AM/PM form in center time (GMT+8, fixed, no DST).
//
// Best-effort by design: if Telegram is not configured yet, or the API is
// unreachable, the booking itself must still succeed. Every failure is
// logged and swallowed here, never propagated to the booking request.
//
// The bot token and chat id live in the NotifyConfig table (fixed row id
// "booking"), stored once by the Admin through /api/admin/notify-config.

const SITE_URL = "https://shining-steps-fluency-ladder.vercel.app";
const CENTER_OFFSET_MIN = 8 * 60; // center time = GMT+8 (Philippines)

// One-time self-heal: if the NotifyConfig table is not in the database yet
// (the build-time schema push can be skipped when the direct database URL is
// unavailable), create it with exactly the shape of the Prisma model. Single
// plain statement, safe on the pooled Postgres connection.
let notifyTableReady = false;
export async function ensureNotifyTable(): Promise<void> {
  if (notifyTableReady) return;
  try {
    await db.notifyConfig.findUnique({ where: { id: "booking" } });
    notifyTableReady = true;
    return;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== "P2021") throw err; // P2021 = table does not exist
  }
  await db.$executeRawUnsafe(
    'CREATE TABLE IF NOT EXISTS "NotifyConfig" ("id" TEXT NOT NULL, "botToken" TEXT NOT NULL, "chatId" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "NotifyConfig_pkey" PRIMARY KEY ("id"))'
  );
  notifyTableReady = true;
  console.log("[notify] NotifyConfig table created on the fly");
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// 12-hour clock the way people say it: "7:00 PM", "12:30 AM"
function clockLabel(m: number): string {
  const h24 = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  const ampm = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
}

// "Monday, 28 December from 5:00 PM to 6:00 PM (Philippines time)"
export function humanSlot(d: Date): string {
  const t = new Date(d.getTime() + CENTER_OFFSET_MIN * 60 * 1000);
  const start = t.getUTCHours() * 60 + t.getUTCMinutes();
  return `${DAYS[t.getUTCDay()]}, ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} from ${clockLabel(start)} to ${clockLabel(start + 60)} (Philippines time)`;
}

function buildBookingMessage(studentName: string, teacherName: string, slots: Date[]): string {
  const list = [...slots].sort((a, b) => a.getTime() - b.getTime());
  if (list.length === 1) {
    return `Hello ${teacherName}!\n\n${studentName} has just booked a class with you for ${humanSlot(list[0])}.\n\nPlease open your Teacher Desk to confirm it:\n${SITE_URL}`;
  }
  const shown = list.slice(0, 10);
  const lines = shown.map((d, i) => `${i + 1}. ${humanSlot(d)}`);
  const extra = list.length > shown.length ? `\n(and ${list.length - shown.length} more hours, all visible in your Teacher Desk)` : "";
  return `Hello ${teacherName}!\n\n${studentName} has just booked ${list.length} class hours with you:\n\n${lines.join("\n")}${extra}\n\nPlease open your Teacher Desk to confirm them:\n${SITE_URL}`;
}

async function sendTelegram(botToken: string, chatId: string, text: string): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
  });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
  if (!res.ok || !body || body.ok !== true) {
    throw new Error(body?.description ? `Telegram says: ${body.description}` : `Telegram HTTP ${res.status}`);
  }
}

// Called from the booking endpoints right after new hours are created.
export async function notifyTeacherOfBookings(studentName: string, teacherId: string, slots: Date[]): Promise<void> {
  try {
    if (slots.length === 0) return;
    await ensureNotifyTable();
    const cfg = await db.notifyConfig.findUnique({ where: { id: "booking" } });
    if (!cfg) {
      console.log("[notify] Telegram alert skipped: not configured yet");
      return;
    }
    const teacher = await db.user.findUnique({ where: { id: teacherId }, select: { name: true } });
    const text = buildBookingMessage(studentName, teacher?.name || "Teacher", slots);
    await sendTelegram(cfg.botToken, cfg.chatId, text);
    console.log(`[notify] booking alert delivered to Telegram chat ${cfg.chatId} (${slots.length} hour${slots.length === 1 ? "" : "s"})`);
  } catch (err) {
    console.error("[notify] booking alert not delivered:", err instanceof Error ? err.message : err);
  }
}

// Admin "send a test alert" action: proves the whole delivery path works
// without touching any real booking data.
export async function sendTestAlert(): Promise<{ ok: boolean; error?: string }> {
  await ensureNotifyTable();
  const cfg = await db.notifyConfig.findUnique({ where: { id: "booking" } });
  if (!cfg) return { ok: false, error: "Telegram is not configured yet" };
  try {
    await sendTelegram(cfg.botToken, cfg.chatId, "Hello! This is a test of your Shining Steps booking alert. From now on, every new class booking arrives here instantly, written in plain English with times like 7:00 PM (Philippines time).");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
