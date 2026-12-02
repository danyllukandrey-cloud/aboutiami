import type { Metadata } from "next";
import { AdminUsers } from "./AdminUsers";

export const metadata: Metadata = { title: "Адмінка · AboutIAmI" };

export default function AdminPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-5 py-6 lg:px-8">
      <AdminUsers />
    </main>
  );
}
