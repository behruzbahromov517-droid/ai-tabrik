import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "crypto";

function webhookSecret(telegramApiKey: string): string {
  return createHash("sha256").update(`telegram-webhook:${telegramApiKey}`).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const telegramApiKey = process.env["TELEGRAM_API_KEY"];
        if (!telegramApiKey) return new Response("Not configured", { status: 500 });

        const actual = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!safeEqual(actual, webhookSecret(telegramApiKey))) {
          return new Response("Unauthorized", { status: 401 });
        }

        let update: unknown;
        try {
          update = await request.json();
        } catch {
          return new Response("Bad request", { status: 400 });
        }
        if (typeof update !== "object" || update === null || typeof (update as { update_id?: unknown }).update_id !== "number") {
          return Response.json({ ok: true, ignored: true });
        }

        try {
          const { handleUpdate } = await import("@/lib/bot/handler.server");
          await handleUpdate(update as Parameters<typeof handleUpdate>[0]);
        } catch (error) {
          // 200 qaytaramiz: aks holda Telegram shu xabarni qayta-qayta yuboradi.
          console.error("[webhook] failed:", error instanceof Error ? error.message : error);
        }
        return Response.json({ ok: true });
      },
    },
  },
});
