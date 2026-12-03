import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/ui/Navbar";
import DeleteAccountForm from "@/components/ui/account/DeleteAccountForm";
import { requirePageUserId } from "@/lib/auth-user";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Account | WorkoutPR" };

export default async function AccountPage() {
  await requirePageUserId();

  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-gray-900 px-4 py-6 text-white sm:p-6">
        <div className="mx-auto max-w-xl space-y-6">
          <h1 className="text-2xl font-bold sm:text-3xl">Account</h1>

          <section className="rounded-2xl bg-gray-800 p-4 sm:p-5">
            <h2 className="text-xl font-semibold">Your data</h2>
            <p className="mt-2 text-sm text-gray-400">
              Every workout and set, as a spreadsheet file (CSV).
            </p>
            {/* A plain link: the response is a file download, not a page. */}
            <a
              href="/api/account/export"
              download
              className="mt-4 flex min-h-11 items-center justify-center rounded-lg bg-blue-600 px-4 font-medium text-white transition hover:bg-blue-700"
            >
              Download my data
            </a>
          </section>

          <section className="rounded-2xl border border-red-500/40 bg-gray-800 p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-red-300">Delete account</h2>
            <p className="mt-2 text-sm text-gray-400">
              This permanently deletes your account, workouts and sets. It cannot
              be undone, so download your data first if you want to keep it.
            </p>
            <DeleteAccountForm />
          </section>

          <p className="text-sm text-gray-400">
            <Link href="/privacy" className="underline hover:text-white">
              Privacy Policy
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
