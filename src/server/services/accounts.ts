import { and, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { CANCELLABLE_ORDER_STATUSES, canRequestReturn } from "../../shared/order-rules";
import type { AccountOrderSummary, AccountUser } from "../../shared/dto";
import type { Database } from "../db/client";
import { orders, passwordResets, userSessions, users } from "../db/schema";
import { utf8 } from "../lib/crypto";
import { HttpError, isUniqueViolation } from "../lib/errors";
import { hashPassword, verifyPassword } from "../lib/password";
import { nowIso } from "../lib/time";
import { loadLatestReturns } from "./returns";

const SESSION_TOKEN_BYTES = 32;
export const PASSWORD_RESET_MINUTES = 30;

interface BatchStatementResult {
  meta?: { changes?: number };
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SESSION_TOKEN_BYTES));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Session and reset tokens are stored as SHA-256 digests, never in clear text. */
async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", utf8(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toAccountUser(row: typeof users.$inferSelect): AccountUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    contactNumber: row.contactNumber,
    deliveryCountry: row.deliveryCountry,
    deliveryAddress: row.deliveryAddress,
    createdAt: row.createdAt,
  };
}

export async function findUserByEmail(db: Database, email: string): Promise<typeof users.$inferSelect | null> {
  const [row] = await db.select().from(users).where(eq(users.emailNormalized, email.trim().toLowerCase())).limit(1);
  return row ?? null;
}

export async function registerUser(
  db: Database,
  input: {
    name: string;
    email: string;
    password: string;
    contactNumber?: string;
    deliveryCountry?: string;
    deliveryAddress?: string;
  },
): Promise<AccountUser> {
  const email = input.email.trim();
  const timestamp = nowIso();
  const passwordHash = await hashPassword(input.password);

  try {
    const [row] = await db
      .insert(users)
      .values({
        name: input.name.trim(),
        email,
        emailNormalized: email.toLowerCase(),
        passwordHash,
        contactNumber: input.contactNumber?.trim() || null,
        deliveryCountry: input.deliveryCountry?.trim().toUpperCase() || null,
        deliveryAddress: input.deliveryAddress?.trim() || null,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning();
    if (!row) {
      throw new HttpError(500, "The account could not be created.", { code: "ACCOUNT_CREATE_FAILED" });
    }
    return toAccountUser(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "An account with that email already exists.", { code: "EMAIL_TAKEN" });
    }
    throw error;
  }
}

export async function authenticate(db: Database, email: string, password: string): Promise<AccountUser> {
  const row = await findUserByEmail(db, email);
  // Always run the hash comparison so a missing account and a wrong password cost the same.
  const stored =
    row?.passwordHash ?? "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
  const matches = await verifyPassword(password, stored);
  if (!row || !matches) {
    throw new HttpError(401, "Email or password is incorrect.", { code: "INVALID_CREDENTIALS" });
  }
  return toAccountUser(row);
}

export interface IssuedSession {
  token: string;
  maxAgeSeconds: number;
}

export async function createSession(db: Database, userId: number, remember: boolean): Promise<IssuedSession> {
  const token = randomToken();
  const maxAgeSeconds = remember ? 30 * 24 * 60 * 60 : 12 * 60 * 60;
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();
  await db.insert(userSessions).values({
    id: await sha256Hex(token),
    userId,
    expiresAt,
    remember,
    createdAt: nowIso(),
  });
  // Opportunistic cleanup keeps the table small without a scheduled job.
  await db.delete(userSessions).where(sql`${userSessions.expiresAt} <= ${nowIso()}`);
  return { token, maxAgeSeconds };
}

export async function resolveSession(db: Database, token: string | undefined): Promise<AccountUser | null> {
  if (!token || token.length > 200) {
    return null;
  }
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      contactNumber: users.contactNumber,
      deliveryCountry: users.deliveryCountry,
      deliveryAddress: users.deliveryAddress,
      createdAt: users.createdAt,
      expiresAt: userSessions.expiresAt,
    })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .where(and(eq(userSessions.id, await sha256Hex(token)), gt(userSessions.expiresAt, nowIso())))
    .limit(1);

  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    contactNumber: row.contactNumber,
    deliveryCountry: row.deliveryCountry,
    deliveryAddress: row.deliveryAddress,
    createdAt: row.createdAt,
  };
}

export async function destroySession(db: Database, token: string | undefined): Promise<void> {
  if (!token) return;
  await db.delete(userSessions).where(eq(userSessions.id, await sha256Hex(token)));
}

export async function updateProfile(
  db: Database,
  userId: number,
  input: { name?: string; contactNumber?: string; deliveryCountry?: string; deliveryAddress?: string },
): Promise<AccountUser> {
  const patch: Record<string, string | null> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.contactNumber !== undefined) patch.contactNumber = input.contactNumber.trim() || null;
  if (input.deliveryCountry !== undefined) patch.deliveryCountry = input.deliveryCountry.trim().toUpperCase() || null;
  if (input.deliveryAddress !== undefined) patch.deliveryAddress = input.deliveryAddress.trim() || null;
  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, "Provide at least one field to update.", { code: "NO_CHANGES" });
  }
  patch.updatedAt = nowIso();

  const [row] = await db.update(users).set(patch).where(eq(users.id, userId)).returning();
  if (!row) {
    throw new HttpError(404, "Account not found.", { code: "NOT_FOUND" });
  }
  return toAccountUser(row);
}

export async function changePassword(
  db: Database,
  userId: number,
  currentSessionToken: string,
  currentPassword: string,
  nextPassword: string,
): Promise<void> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!row) {
    throw new HttpError(404, "Account not found.", { code: "NOT_FOUND" });
  }
  if (!(await verifyPassword(currentPassword, row.passwordHash))) {
    throw new HttpError(400, "Your current password is incorrect.", { code: "INVALID_PASSWORD" });
  }

  const nextHash = await hashPassword(nextPassword);
  const currentSessionHash = await sha256Hex(currentSessionToken);
  const updatedAt = nowIso();
  // The session cleanup is guarded by the new hash so it only runs if the password update
  // applied, keeping both writes atomic in one D1 batch.
  const appliedPassword = sql`EXISTS (SELECT 1 FROM users WHERE id = ${userId} AND password_hash = ${nextHash})`;

  const statements: unknown[] = [
    db.update(users).set({ passwordHash: nextHash, updatedAt }).where(eq(users.id, userId)),
    db
      .delete(userSessions)
      .where(and(eq(userSessions.userId, userId), ne(userSessions.id, currentSessionHash), appliedPassword)),
  ];
  const results = (await db.batch(statements as never)) as unknown as BatchStatementResult[];
  if ((results[0]?.meta?.changes ?? 0) !== 1) {
    throw new HttpError(404, "Account not found.", { code: "NOT_FOUND" });
  }
}

export async function startPasswordReset(db: Database, email: string): Promise<{ token: string; name: string } | null> {
  const row = await findUserByEmail(db, email);
  if (!row) {
    // No enumeration: the route answers exactly as it would for a real account.
    return null;
  }

  const token = randomToken();
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_MINUTES * 60 * 1000).toISOString();
  await db.insert(passwordResets).values({
    tokenHash: await sha256Hex(token),
    userId: row.id,
    expiresAt,
    createdAt: nowIso(),
  });
  return { token, name: row.name };
}

export async function completePasswordReset(db: Database, token: string, password: string): Promise<void> {
  const tokenHash = await sha256Hex(token);
  const timestamp = nowIso();
  const [row] = await db
    .select({ userId: passwordResets.userId })
    .from(passwordResets)
    .where(
      and(
        eq(passwordResets.tokenHash, tokenHash),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, timestamp),
      ),
    )
    .limit(1);

  if (!row) {
    throw new HttpError(400, "This reset link is invalid or has expired.", { code: "RESET_INVALID" });
  }

  const passwordHash = await hashPassword(password);
  // The unique salted hash doubles as a marker proving this request's password update
  // applied, so a concurrent request that lost the token race cannot invalidate tokens or
  // sessions in the same batch.
  const validToken = sql`EXISTS (SELECT 1 FROM password_resets WHERE token_hash = ${tokenHash} AND used_at IS NULL AND expires_at > ${timestamp})`;
  const appliedPassword = sql`EXISTS (SELECT 1 FROM users WHERE id = ${row.userId} AND password_hash = ${passwordHash})`;

  const statements: unknown[] = [
    db
      .update(users)
      .set({ passwordHash, updatedAt: timestamp })
      .where(and(eq(users.id, row.userId), validToken)),
    db
      .update(passwordResets)
      .set({ usedAt: timestamp })
      .where(
        and(
          eq(passwordResets.tokenHash, tokenHash),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, timestamp),
        ),
      ),
    db
      .update(passwordResets)
      .set({ usedAt: timestamp })
      .where(and(eq(passwordResets.userId, row.userId), isNull(passwordResets.usedAt), appliedPassword)),
    db.delete(userSessions).where(and(eq(userSessions.userId, row.userId), appliedPassword)),
  ];
  const results = (await db.batch(statements as never)) as unknown as BatchStatementResult[];
  if ((results[0]?.meta?.changes ?? 0) !== 1 || (results[1]?.meta?.changes ?? 0) !== 1) {
    throw new HttpError(400, "This reset link is invalid or has expired.", { code: "RESET_INVALID" });
  }
}

export async function listAccountOrders(db: Database, userId: number): Promise<AccountOrderSummary[]> {
  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      totalCentavos: orders.totalCentavos,
      createdAt: orders.createdAt,
      itemCount: sql<number>`(SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = ${orders.id})`,
    })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt), desc(orders.id));

  const latestReturns = await loadLatestReturns(
    db,
    rows.map((row) => row.id),
  );

  return rows.map((row) => {
    const latest = latestReturns.get(row.id) ?? null;
    const status = row.status as AccountOrderSummary["status"];
    return {
      id: row.id,
      orderNumber: row.orderNumber,
      status,
      totalCentavos: row.totalCentavos,
      createdAt: row.createdAt,
      itemCount: Number(row.itemCount),
      canCancel: CANCELLABLE_ORDER_STATUSES.includes(status),
      canReturnRequest: canRequestReturn(status, latest?.status ?? null),
      latestReturnStatus: latest?.status ?? null,
    };
  });
}
