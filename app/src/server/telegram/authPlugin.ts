import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { unite } from "@/server/identity";
import { botToken } from "./api";
import { verifyInitData } from "./initData";
import { consumeEnterToken, ensureTelegramUser } from "./link";

/**
 * Signing in without a password, on Telegram's word.
 *
 * POST /api/auth/telegram/mini-app { initData }
 *   Inside the Mini App: Telegram's signed init data says who is here. Someone new
 *   gets a user straight away.
 *
 * POST /api/auth/telegram/enter { token }
 *   In an ordinary browser, by a one-time link made for a signed-in person
 *   (the bot's "open in a browser", or the Mini App sending them out to sign in with Google).
 *   A guest already in that browser is the same person: their draft joins the account.
 */
export const telegramMiniApp = () =>
  ({
    id: "telegram-mini-app",
    endpoints: {
      signInTelegramMiniApp: createAuthEndpoint(
        "/telegram/mini-app",
        { method: "POST", body: z.object({ initData: z.string().min(1) }) },
        async (ctx) => {
          if (!process.env.TELEGRAM_BOT_TOKEN) throw new APIError("NOT_FOUND", { message: "Telegram is off" });
          const tgUser = verifyInitData(ctx.body.initData, botToken());
          if (!tgUser) throw new APIError("UNAUTHORIZED", { message: "Invalid Telegram data" });
          const userId = await ensureTelegramUser(tgUser);
          const user = await ctx.context.internalAdapter.findUserById(userId);
          if (!user) throw new APIError("NOT_FOUND", { message: "not_linked" });
          const session = await ctx.context.internalAdapter.createSession(user.id);
          if (!session) throw new APIError("INTERNAL_SERVER_ERROR", { message: "Session failed" });
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ ok: true });
        },
      ),
      enterByLink: createAuthEndpoint(
        "/telegram/enter",
        { method: "POST", body: z.object({ token: z.string().min(16).max(64) }) },
        async (ctx) => {
          const invited = await consumeEnterToken(ctx.body.token);
          if (!invited) throw new APIError("NOT_FOUND", { message: "expired" });
          const here = await getSessionFromCtx(ctx);
          // Whoever sits in this browser already is the person the link was made for.
          const userId = here && here.user.id !== invited ? ((await unite(here.user.id, invited, invited)) ?? invited) : invited;
          const user = await ctx.context.internalAdapter.findUserById(userId);
          if (!user) throw new APIError("NOT_FOUND", { message: "expired" });
          const session = await ctx.context.internalAdapter.createSession(user.id);
          if (!session) throw new APIError("INTERNAL_SERVER_ERROR", { message: "Session failed" });
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ ok: true, guest: Boolean((user as { isAnonymous?: boolean | null }).isAnonymous) });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
