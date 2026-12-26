import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { paddleConfig } from "@/lib/paddle";

const GRACE_MS = 3 * 86_400_000;

/** Paddle-Signature: ts=<unix>;h1=<hex HMAC-SHA256 of "ts:rawBody">. */
function verify(header: string | null, body: string, secret: string) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(";").map((p) => p.split("=") as [string, string]));
  const ts = Number(parts.ts);
  if (!ts || !parts.h1 || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${parts.ts}:${body}`).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(parts.h1, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

type SubscriptionEvent = {
  event_type: string;
  occurred_at: string;
  data: {
    id: string;
    status: string;
    customer_id: string;
    custom_data?: { userId?: string } | null;
    current_billing_period?: { ends_at: string } | null;
    scheduled_change?: { action: string; effective_at: string } | null;
    canceled_at?: string | null;
  };
};

/** Paddle tells us about subscription changes here; Pro access follows the subscription. */
export async function POST(req: NextRequest) {
  const body = await req.text();
  if (!verify(req.headers.get("paddle-signature"), body, paddleConfig().webhookSecret)) {
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  }
  const event = JSON.parse(body) as SubscriptionEvent;
  if (!event.event_type?.startsWith("subscription.")) return NextResponse.json({ ok: true });

  const sub = event.data;
  const periodEnd = sub.current_billing_period?.ends_at ? new Date(sub.current_billing_period.ends_at) : null;
  let proUntil: Date | null;
  if (["active", "trialing", "past_due"].includes(sub.status)) {
    proUntil = periodEnd ? new Date(periodEnd.getTime() + GRACE_MS) : new Date(Date.now() + 35 * 86_400_000);
  } else {
    // canceled or paused: access ends now (a cancel at period end arrives as "active" with a scheduled change).
    proUntil = new Date();
  }

  const occurredAt = new Date(event.occurred_at);
  const userId = sub.custom_data?.userId;
  const who = userId && /^[0-9a-f-]{36}$/i.test(userId) ? eq(users.id, userId) : eq(users.paddleCustomerId, sub.customer_id);
  await db
    .update(users)
    .set({
      proUntil,
      paddleCustomerId: sub.customer_id,
      paddleSubscriptionId: sub.id,
      subscriptionStatus: sub.scheduled_change?.action === "cancel" ? "canceling" : sub.status,
      paddleEventAt: occurredAt,
    })
    .where(and(who, or(isNull(users.paddleEventAt), lt(users.paddleEventAt, occurredAt))));
  return NextResponse.json({ ok: true });
}
