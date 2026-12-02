import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic gate: only checks that a session cookie exists.
 * Every API route still validates the session itself.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  // No session yet: the newcomer starts as a guest and goes to the companion.
  const url = new URL("/start", request.url);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api|sign-in|start|admin|enter|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|webmanifest)$).*)"],
};
