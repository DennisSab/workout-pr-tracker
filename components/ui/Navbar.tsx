import { auth, signOut } from "@/auth";
import NavigationLinks from "@/components/ui/NavigationLinks";
import SubmitButton from "@/components/ui/SubmitButton";
import Link from "next/link";

export default async function Navbar() {
  const session = await auth();

  return (
    <header className="border-b border-gray-800 bg-gray-950 px-4 py-3 sm:px-6 sm:py-4">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Link href="/" className="order-1 text-base font-bold text-white sm:text-xl">
          Workout PR Tracker
        </Link>

        <div className="order-3 w-full sm:order-2 sm:w-auto">
          <NavigationLinks />
        </div>

        {session?.user ? (
          <div className="order-2 flex items-center gap-1 text-sm sm:order-3 sm:gap-3">
            <span className="hidden max-w-48 truncate text-gray-300 sm:inline">
              {session.user.name ?? session.user.email ?? "Signed in"}
            </span>
            <Link
              href="/account"
              className="flex min-h-11 items-center rounded-lg px-2 font-medium text-gray-300 transition hover:text-white"
            >
              Account
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <SubmitButton
                pendingLabel="Signing out..."
                className="min-h-11 rounded-lg border border-gray-700 px-3 font-medium text-gray-200 transition hover:bg-gray-800"
              >
                Sign out
              </SubmitButton>
            </form>
          </div>
        ) : null}
      </div>
    </header>
  );
}
