import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { enabledSocialProviders } from "@/server/auth";
import { getViewer } from "@/server/space";
import { SignInForm } from "./SignInForm";

async function SignIn() {
  // Already signed in on this device: go straight to the app.
  const viewer = await getViewer(await headers());
  // A guest comes here to get an account; everyone else with a session is done already.
  if (viewer && !viewer.guest) redirect("/plan");
  return <SignInForm google={enabledSocialProviders.includes("google")} guest={Boolean(viewer?.guest)} />;
}

export default function SignInPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-3xl font-medium">AboutIAmI</h1>
      <p className="mb-6 text-sm text-muted-foreground">Нотатки, план, цілі та помічник в одному місці.</p>
      <Suspense>
        <SignIn />
      </Suspense>
    </main>
  );
}
