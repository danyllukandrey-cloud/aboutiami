import { randomBytes } from "node:crypto";
import { and, eq, gt, or } from "drizzle-orm";
import { db } from "@/server/db";
import { telegramAccounts, user, verification } from "@/server/db/schema";
import { unite } from "@/server/identity";
import type { TelegramUser } from "./initData";

/**
 * Links a Telegram account to an app user and returns the user id that holds the link afterwards.
 * If this Telegram account already had a user of its own, the two are one person: they are merged
 * (see identity.ts), and the id that remains is returned. Two real accounts are not merged;
 * the link simply moves to the one asking.
 */
export async function linkTelegram(userId: string, tgUser: TelegramUser): Promise<string> {
  const owner = await userIdForTelegram(tgUser.id);
  // Of two users without a login, the Telegram one stays: it is the one the bot already talks to.
  const target = owner && owner !== userId ? ((await unite(userId, owner, owner)) ?? userId) : userId;
  await db.transaction(async (tx) => {
    await tx
      .delete(telegramAccounts)
      .where(or(eq(telegramAccounts.telegramId, tgUser.id), eq(telegramAccounts.userId, target)));
    await tx.insert(telegramAccounts).values({
      telegramId: tgUser.id,
      userId: target,
      username: tgUser.username ?? null,
      firstName: tgUser.first_name ?? null,
    });
  });
  return target;
}

/**
 * The app user of this Telegram account. Someone the bot has not met gets a user of their own
 * straight away — no sign-up: Telegram already says who they are. Such a user has no login yet
 * (is_anonymous), so signing in with Google later joins the two instead of making a second person.
 */
export async function ensureTelegramUser(tgUser: TelegramUser): Promise<string> {
  const known = await userIdForTelegram(tgUser.id);
  if (known) return known;
  const id = randomBytes(16).toString("hex");
  try {
    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id,
        name: tgUser.first_name?.trim() || tgUser.username || "Telegram",
        email: `tg-${tgUser.id}-${id.slice(0, 8)}@telegram.invalid`,
        isAnonymous: true,
      });
      await tx.insert(telegramAccounts).values({
        telegramId: tgUser.id,
        userId: id,
        username: tgUser.username ?? null,
        firstName: tgUser.first_name ?? null,
      });
    });
    return id;
  } catch (error) {
    // Two updates from the same newcomer at once: the other one made the user.
    const other = await userIdForTelegram(tgUser.id);
    if (other) return other;
    throw error;
  }
}

export async function userIdForTelegram(telegramId: number): Promise<string | null> {
  const [row] = await db
    .select({ userId: telegramAccounts.userId })
    .from(telegramAccounts)
    .where(eq(telegramAccounts.telegramId, telegramId));
  return row?.userId ?? null;
}

const LINK_PREFIX = "tg-link:";
const LINK_TTL_MS = 15 * 60 * 1000;

/** One-time token for the "t.me/<bot>?start=<token>" connect link. */
export async function createLinkToken(userId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await db.insert(verification).values({
    id: randomBytes(16).toString("hex"),
    identifier: LINK_PREFIX + token,
    value: userId,
    expiresAt: new Date(Date.now() + LINK_TTL_MS),
  });
  return token;
}

/** Spends the token and links the Telegram account. Returns the app user id, or null if the token is unknown or expired. */
export async function consumeLinkToken(token: string, tgUser: TelegramUser): Promise<string | null> {
  const [row] = await db
    .delete(verification)
    .where(and(eq(verification.identifier, LINK_PREFIX + token), gt(verification.expiresAt, new Date())))
    .returning({ userId: verification.value });
  if (!row) return null;
  return linkTelegram(row.userId, tgUser);
}

const ENTER_PREFIX = "tg-enter:";
const ENTER_TTL_MS = 15 * 60 * 1000;

/** One-time token that lets the person open the app in an ordinary browser as themselves. */
export async function createEnterToken(userId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await db.insert(verification).values({
    id: randomBytes(16).toString("hex"),
    identifier: ENTER_PREFIX + token,
    value: userId,
    expiresAt: new Date(Date.now() + ENTER_TTL_MS),
  });
  return token;
}

/** Spends the token. Returns the user it was made for, or null if it is unknown, used or expired. */
export async function consumeEnterToken(token: string): Promise<string | null> {
  const [row] = await db
    .delete(verification)
    .where(and(eq(verification.identifier, ENTER_PREFIX + token), gt(verification.expiresAt, new Date())))
    .returning({ userId: verification.value });
  return row?.userId ?? null;
}

export async function telegramOf(userId: string) {
  const [row] = await db
    .select({ username: telegramAccounts.username, firstName: telegramAccounts.firstName })
    .from(telegramAccounts)
    .where(eq(telegramAccounts.userId, userId));
  return row ?? null;
}

export async function unlinkTelegram(userId: string) {
  await db.delete(telegramAccounts).where(eq(telegramAccounts.userId, userId));
}
