/**
 * The database connection string. Vercel's Neon integration sets DATABASE_URL (or POSTGRES_URL
 * on older setups); local development uses DATABASE_URL from .env.
 * Migrations prefer the direct (unpooled) connection when one is available.
 */
export function databaseUrl(opts: { direct?: boolean } = {}) {
  const env = process.env;
  const candidates = opts.direct
    ? [env.DATABASE_URL_UNPOOLED, env.POSTGRES_URL_NON_POOLING, env.DATABASE_URL, env.POSTGRES_URL]
    : [env.DATABASE_URL, env.POSTGRES_URL, env.DATABASE_URL_UNPOOLED, env.POSTGRES_URL_NON_POOLING];
  const url = candidates.find(Boolean);
  if (!url) {
    const seen = Object.keys(env).filter((k) => /(DATABASE|POSTGRES|PG|NEON)/i.test(k));
    throw new Error(
      `No database connection string found. Set DATABASE_URL. Database-related variables present: ${seen.join(", ") || "none"}`,
    );
  }
  return url;
}
