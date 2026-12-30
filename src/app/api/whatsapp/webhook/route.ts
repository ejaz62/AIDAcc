import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { applyReceipts } from "@/features/questionnaire/delivery";
import { readReceipts, receiptsConfigured, validSignature } from "@/features/questionnaire/whatsapp";

/** WhatsApp's delivery receipts (sent, delivered, read, failed). Closed until its two secrets are set. */
const same = (a: string, b: string) => {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
};

/** Meta's one-time check that this address belongs to AIDA. */
export async function GET(request: Request) {
  await connection();
  const q = new URL(request.url).searchParams;
  if (!receiptsConfigured() || q.get("hub.mode") !== "subscribe" || !same(q.get("hub.verify_token") ?? "", process.env.WHATSAPP_VERIFY_TOKEN!)) return new Response("Forbidden", { status: 403 });
  return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}

export async function POST(request: Request) {
  await connection();
  const raw = await request.text();
  if (!receiptsConfigured() || !validSignature(raw, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET!)) return new Response("Forbidden", { status: 403 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Invalid", { status: 400 });
  }
  try {
    await applyReceipts(getDb(), readReceipts(body));
  } catch (err) {
    // Meta sends the receipt again when it does not get a 200.
    console.error("[whatsapp] receipt not saved:", err instanceof Error ? err.message : err);
    return new Response("Try again", { status: 500 });
  }
  return new Response("OK");
}
