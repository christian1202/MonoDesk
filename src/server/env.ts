export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD_HASH: string;
  SESSION_SECRET: string;
  LOGIN_RATE_LIMITER: RateLimit;
  ORDER_RATE_LIMITER: RateLimit;
}
