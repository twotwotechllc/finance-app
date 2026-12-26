import "server-only";

/** Paddle settings from the environment. Checkout stays switched off until they are set. */
export function paddleConfig() {
  const env = process.env.PADDLE_ENV === "production" ? "production" : "sandbox";
  return {
    env,
    clientToken: process.env.PADDLE_CLIENT_TOKEN?.trim() ?? "",
    priceMonthly: process.env.PADDLE_PRICE_MONTHLY?.trim() ?? "",
    priceYearly: process.env.PADDLE_PRICE_YEARLY?.trim() ?? "",
    apiKey: process.env.PADDLE_API_KEY?.trim() ?? "",
    webhookSecret: process.env.PADDLE_WEBHOOK_SECRET?.trim() ?? "",
    apiBase: env === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com",
  } as const;
}

export const checkoutEnabled = () => {
  const c = paddleConfig();
  return Boolean(c.clientToken && c.priceMonthly && c.priceYearly);
};
