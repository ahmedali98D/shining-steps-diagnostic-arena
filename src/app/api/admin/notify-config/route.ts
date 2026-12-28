import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";
import { sendTestAlert, ensureNotifyTable } from "@/lib/notify";

// Telegram booking alert configuration. The Sole Admin stores the alert bot
// token and the chat id once; from then on the booking endpoints send the
// teacher an instant Telegram message the second a student books a class.
// The full token is never returned by GET, only a short hint.

export async function GET() {
  try {
    await requireRole("ADMIN");
    await ensureNotifyTable();
    const cfg = await db.notifyConfig.findUnique({ where: { id: "booking" } });
    if (!cfg) return ok({ configured: false });
    return ok({
      configured: true,
      chatId: cfg.chatId,
      tokenHint: cfg.botToken.slice(0, 10) + "...",
      updatedAt: cfg.updatedAt,
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole("ADMIN");
    const body = await req.json();

    // Send a test message with the stored settings, without saving anything.
    if (String(body?.action || "").toLowerCase() === "test") {
      const result = await sendTestAlert();
      return result.ok ? ok({ sent: true }) : fail(result.error || "The test message could not be delivered");
    }

    const botToken = String(body?.botToken || "").trim();
    const chatId = String(body?.chatId || "").trim();
    if (!/^\d{6,}:[A-Za-z0-9_-]{20,}$/.test(botToken)) {
      return fail("That does not look like a Telegram bot token. Copy it exactly as BotFather gave it.");
    }
    if (!/^-?\d{3,}$/.test(chatId) && !chatId.startsWith("@")) {
      return fail("The chat id should be a number, or @channelname for a channel");
    }

    await ensureNotifyTable();
    await db.notifyConfig.upsert({
      where: { id: "booking" },
      create: { id: "booking", botToken, chatId },
      update: { botToken, chatId },
    });
    return ok({ saved: true });
  } catch (err) {
    return handleError(err);
  }
}
