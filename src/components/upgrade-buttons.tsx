"use client";

import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

type PaddleGlobal = {
  Environment: { set: (env: string) => void };
  Initialize: (o: { token: string; eventCallback?: (e: { name?: string }) => void }) => void;
  Checkout: { open: (o: { items: { priceId: string; quantity: number }[]; customer?: { email: string }; customData?: Record<string, string> }) => void };
};
declare global {
  interface Window {
    Paddle?: PaddleGlobal;
  }
}

/** Opens Paddle's checkout overlay for the monthly or yearly Pro price. */
export function UpgradeButtons({
  config,
  user,
  labels,
}: {
  config: { env: string; clientToken: string; priceMonthly: string; priceYearly: string } | null;
  user: { id: string; email: string };
  labels: { monthly: string; yearly: string };
}) {
  const t = useT();
  const router = useRouter();
  const [ready, setReady] = useState(false);

  function init() {
    if (!config || !window.Paddle) return;
    if (config.env !== "production") window.Paddle.Environment.set("sandbox");
    window.Paddle.Initialize({
      token: config.clientToken,
      eventCallback: (e) => {
        if (e.name === "checkout.completed") setTimeout(() => router.push("/plan?success=1"), 1500);
      },
    });
    setReady(true);
  }
  function open(priceId: string) {
    window.Paddle?.Checkout.open({ items: [{ priceId, quantity: 1 }], customer: { email: user.email }, customData: { userId: user.id } });
  }

  if (!config) {
    return <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("Payments are being set up. You'll be able to upgrade here very soon.")}</p>;
  }
  return (
    <>
      <Script src="https://cdn.paddle.com/paddle/v2/paddle.js" onReady={init} />
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={!ready} onClick={() => open(config.priceMonthly)} className="btn-secondary justify-center py-2.5">
          {labels.monthly}
        </button>
        <button type="button" disabled={!ready} onClick={() => open(config.priceYearly)} className="btn-primary justify-center py-2.5">
          {labels.yearly}
        </button>
      </div>
    </>
  );
}
