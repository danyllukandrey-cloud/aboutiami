import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { aiUsage, chatTurns, commandLog, completions, followups, goals, notes, resources, user, worldEntries } from "./db/schema";
import { demoIdOf } from "./demo/id";

/**
 * One person, one user. People arrive as a guest in a browser, through the Telegram bot,
 * or with Google, and each way in can start a user of its own. When a later step proves
 * two of them are the same person (they connect Telegram, they sign in with Google),
 * the two are merged here.
 *
 * A user "without a login of their own" (a browser guest, or one started from Telegram)
 * is marked is_anonymous. Merging is automatic only when at least one side is like that;
 * two accounts that each have their own login are never mixed by themselves.
 */

/** Plain moves: rows that only need a new owner. */
const MOVED = [goals, completions, notes, worldEntries, resources, commandLog, followups, chatTurns, aiUsage];

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function move(tx: Tx, from: string, into: string) {
  // Two merges of the same pair at once (a double tap, a retried webhook) must not interleave.
  for (const id of [from, into].sort()) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);

  // The source's demo sandbox is not worth keeping; the target has or gets its own.
  await tx.delete(user).where(eq(user.id, demoIdOf(from)));

  // Areas with the same name are the same area: its lists and resources go to the one that stays.
  await tx.execute(sql`
    update lists l set area_id = keep.id
    from areas dup join areas keep on keep.user_id = ${into} and lower(keep.name) = lower(dup.name)
    where dup.user_id = ${from} and l.area_id = dup.id`);
  await tx.execute(sql`
    update resources r set area_id = keep.id
    from areas dup join areas keep on keep.user_id = ${into} and lower(keep.name) = lower(dup.name)
    where dup.user_id = ${from} and r.area_id = dup.id`);
  await tx.execute(sql`
    delete from areas dup using areas keep
    where dup.user_id = ${from} and keep.user_id = ${into} and lower(keep.name) = lower(dup.name)`);
  await tx.execute(sql`update areas set user_id = ${into} where user_id = ${from}`);

  // The same for lists: the same Google Tasks list, or the same name in the same area.
  await tx.execute(sql`
    update tasks t set list_id = keep.id
    from lists dup join lists keep on keep.user_id = ${into}
      and (keep.external_id = dup.external_id or (lower(keep.name) = lower(dup.name) and keep.area_id is not distinct from dup.area_id))
    where dup.user_id = ${from} and t.list_id = dup.id`);
  await tx.execute(sql`
    delete from lists dup using lists keep
    where dup.user_id = ${from} and keep.user_id = ${into}
      and (keep.external_id = dup.external_id or (lower(keep.name) = lower(dup.name) and keep.area_id is not distinct from dup.area_id))`);
  await tx.execute(sql`update lists set user_id = ${into} where user_id = ${from}`);

  // A Google task imported on both sides stays once.
  await tx.execute(sql`
    delete from tasks dup using tasks keep
    where dup.user_id = ${from} and keep.user_id = ${into}
      and dup.source = 'google_tasks' and keep.source = 'google_tasks' and dup.external_id = keep.external_id`);
  await tx.execute(sql`update tasks set user_id = ${into} where user_id = ${from}`);

  for (const table of MOVED) await tx.execute(sql`update ${table} set user_id = ${into} where user_id = ${from}`);

  // One row per user in these: the target's own wins, and the source fills what the target lacks.
  await tx.execute(sql`
    update user_settings t set focus = coalesce(t.focus, s.focus), onboarded_at = coalesce(t.onboarded_at, s.onboarded_at)
    from user_settings s where t.user_id = ${into} and s.user_id = ${from}`);
  await tx.execute(sql`
    update user_settings set user_id = ${into}
    where user_id = ${from} and not exists (select 1 from user_settings where user_id = ${into})`);
  await tx.execute(sql`
    update telegram_accounts set user_id = ${into}
    where user_id = ${from} and not exists (select 1 from telegram_accounts where user_id = ${into})`);

  // Devices signed in as the source stay signed in, now as the merged user.
  await tx.execute(sql`update session set user_id = ${into} where user_id = ${from}`);
}

/**
 * Folds `from` into `into`: data, settings, the Telegram link and open sessions.
 * Nothing either of them made is dropped; duplicates by name are joined.
 * `keepSource` leaves the emptied source row for the caller to remove
 * (Better Auth deletes a guest itself after it signs in).
 */
export async function mergeUsers(from: string, into: string, options: { keepSource?: boolean } = {}): Promise<void> {
  if (from === into) return;
  await db.transaction(async (tx) => {
    await move(tx, from, into);
    if (!options.keepSource) await tx.delete(user).where(eq(user.id, from));
  });
}

/** True for a user without a login of their own: a browser guest or one started from Telegram. */
export async function isLight(userId: string): Promise<boolean> {
  const [row] = await db.select({ light: user.isAnonymous }).from(user).where(eq(user.id, userId));
  return Boolean(row?.light);
}

/**
 * Two users turned out to be one person. Returns the id that remains.
 * With one real account among them it is the one that stays; of two without a login, `preferred` stays.
 * Two real accounts are left as they are (returns null): mixing them is not for the app to decide.
 */
export async function unite(a: string, b: string, preferred: string): Promise<string | null> {
  if (a === b) return a;
  const [lightA, lightB] = await Promise.all([isLight(a), isLight(b)]);
  if (!lightA && !lightB) return null;
  const into = lightA && lightB ? preferred : lightA ? b : a;
  await mergeUsers(into === a ? b : a, into);
  return into;
}
