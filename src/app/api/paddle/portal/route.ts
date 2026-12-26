import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getOptionalUser } from "@/lib/auth";
import { paddleConfig } from "@/lib/paddle";

/** Opens Paddle's customer portal (change card, switch plan, cancel, invoices). */
export async function GET(req: NextRequest) {
  const user = await getOptionalUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const [row] = await db.select({ customer: users.paddleCustomerId, sub: users.paddleSubscriptionId }).from(users).where(eq(users.id, user.id));
  const c = paddleConfig();
  if (!row?.customer || !c.apiKey) return NextResponse.redirect(new URL("/plan?error=portal", req.url));
  const res = await fetch(`${c.apiBase}/customers/${encodeURIComponent(row.customer)}/portal-sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(row.sub ? { subscription_ids: [row.sub] } : {}),
  });
  const json = (await res.json().catch(() => null)) as { data?: { urls?: { general?: { overview?: string } } } } | null;
  const url = json?.data?.urls?.general?.overview;
  if (!res.ok || !url) return NextResponse.redirect(new URL("/plan?error=portal", req.url));
  return NextResponse.redirect(url);
}
