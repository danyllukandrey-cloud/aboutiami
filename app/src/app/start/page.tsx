import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/server/auth";
import { StartAsGuest } from "./StartAsGuest";

async function Start() {
  // Someone who already has a session must not be turned into a new guest.
  if (await getUserId(await headers())) redirect("/plan");
  return <StartAsGuest />;
}

/** The front door: a newcomer becomes a guest here and goes straight to the companion. */
export default function StartPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-3xl font-medium">AboutIAmI</h1>
      <Suspense>
        <Start />
      </Suspense>
    </main>
  );
}
