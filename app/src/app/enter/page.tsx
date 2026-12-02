import type { Metadata } from "next";
import { Enter } from "./Enter";

export const metadata: Metadata = { title: "Вхід · AboutIAmI" };

export default function EnterPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-3xl font-medium">AboutIAmI</h1>
      <Enter />
    </main>
  );
}
