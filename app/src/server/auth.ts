import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { anonymous, username } from "better-auth/plugins";
import { telegramMiniApp } from "./telegram/authPlugin";
import { db } from "./db";
import { account, session, user, verification } from "./db/schema";
import { CALENDAR_SCOPE, googleConfigured } from "./google/api";
import { syncCalendar } from "./google/sync";
import { adoptGuestData } from "./guest";

const google = googleConfigured()
  ? {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        // Signing in with Google also connects the calendar: offline access keeps
        // the mirror working while the person is away, consent makes Google return a refresh token.
        scope: [CALENDAR_SCOPE],
        accessType: "offline" as const,
        prompt: "select_account consent" as const,
      },
    }
  : {};

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  socialProviders: { ...google },
  // Someone who signed up with a password can connect Google later, whatever the Google address is.
  account: { accountLinking: { enabled: true, trustedProviders: ["google"], allowDifferentEmails: true } },
  // Stay signed in: the session lasts a year and is extended on use (at most once a day).
  session: { expiresIn: 60 * 60 * 24 * 365, updateAge: 60 * 60 * 24 },
  // The Mini App runs inside Telegram (an iframe on Telegram Web), so over HTTPS
  // the session cookie must be allowed in a cross-site context.
  ...(process.env.BETTER_AUTH_URL?.startsWith("https://") && {
    advanced: { defaultCookieAttributes: { sameSite: "none" as const, secure: true } },
  }),
  // nextCookies must stay last.
  plugins: [
    username(),
    // People start as guests and go straight to the companion; signing in comes later
    // and takes along everything the guest has made.
    anonymous({
      generateName: () => "Гість",
      async onLinkAccount({ anonymousUser, newUser }) {
        try {
          await adoptGuestData(anonymousUser.user.id, newUser.user.id);
          // The guest's tasks are in the account now: show them in the calendar right away.
          void syncCalendar(newUser.user.id);
        } catch (error) {
          console.error("moving guest data failed", error);
        }
      },
    }),
    telegramMiniApp(),
    nextCookies(),
  ],
});

export const enabledSocialProviders = Object.keys(google);

/** Returns the signed-in user id, or null. */
export async function getUserId(headers: Headers): Promise<string | null> {
  const result = await auth.api.getSession({ headers });
  return result?.user.id ?? null;
}
