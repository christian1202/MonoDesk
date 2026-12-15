export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD_HASH: string;
  SESSION_SECRET: string;
  LOGIN_RATE_LIMITER: RateLimit;
  ORDER_RATE_LIMITER: RateLimit;
  AUTH_RATE_LIMITER: RateLimit;
  /** Only the exact value "development" echoes password-reset links; leave unset in production. */
  APP_ENV?: string;
  APP_ORIGIN?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
}
