import type { Metadata } from "next";
import Link from "next/link";

// This page must stay public: Google reads it before allowing the OAuth app
// to be published, and people should be able to read it before signing in.
// Keep it free of session checks (enforced by scripts/privacy-page.test.mjs).

export const metadata: Metadata = {
  title: "Privacy Policy | WorkoutPR",
  description: "What WorkoutPR stores about you and why.",
};

const CONTACT_EMAIL = "sampanintenis@gmail.com";
const LAST_UPDATED = "9 December 2026";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      <div className="mt-3 space-y-3 text-gray-300">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-gray-950 px-5 py-12 text-white">
      <article className="mx-auto max-w-2xl">
        <p className="text-sm font-medium text-blue-400">WorkoutPR</p>
        <h1 className="mt-2 text-3xl font-bold">Privacy Policy</h1>
        <p className="mt-2 text-sm text-gray-500">Last updated: {LAST_UPDATED}</p>

        <p className="mt-6 text-gray-300">
          WorkoutPR is a small personal workout tracker. This page explains, in
          plain language, what it stores about you, why, and what you can do
          about it.
        </p>

        <Section title="What we store">
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong className="text-white">From your Google account</strong>,
              when you sign in: your name, email address and profile picture,
              plus the account identifier and sign-in tokens Google issues so we
              can recognise you next time.
            </li>
            <li>
              <strong className="text-white">What you log</strong>: your
              workouts, including dates, notes, exercises, sets, repetitions and
              weights, and any exercises you add yourself (only you can see
              those).
            </li>
            <li>
              <strong className="text-white">Your session</strong>: a record
              that keeps you signed in until it expires or you sign out.
            </li>
            <li>
              <strong className="text-white">Request counters</strong>: to
              stop abuse, we count requests for a few minutes at a time. For
              sign-in we key the count on a one-way hash of your IP address,
              never the address itself, and delete counters within about a
              day.
            </li>
          </ul>
        </Section>

        <Section title="Why we store it">
          <p>
            Only to sign you in and to show you your own workouts, progress and
            personal records. We do not use your data for advertising,
            profiling or anything else.
          </p>
        </Section>

        <Section title="Who else handles it">
          <p>We do not sell, rent or share your data. These services run the app:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong className="text-white">Google</strong>: handles sign-in.
            </li>
            <li>
              <strong className="text-white">Supabase</strong>: hosts the
              database, in the European Union (Paris region).
            </li>
            <li>
              <strong className="text-white">Vercel</strong>: hosts the website
              and may keep standard technical request logs, such as IP
              addresses.
            </li>
          </ul>
        </Section>

        <Section title="Cookies">
          <p>
            We use one essential cookie to keep you signed in. There are no
            advertising, analytics or tracking cookies.
          </p>
          <p className="mt-3">
            While you log a workout, an unsaved copy is kept in your browser&apos;s
            storage on your own device, so it isn&apos;t lost if your phone closes the
            app. It never leaves your device, and it is removed when you save or
            discard the workout, or when you delete your account. A copy older than
            three days is never restored.
          </p>
        </Section>

        <Section title="Your choices">
          <p>
            When signed in, the Account page lets you download your workouts as a
            spreadsheet file, or delete your account. Deleting removes your
            account, sign-in details, workouts, sets and your own exercises from the app&apos;s
            database right away. Copies in encrypted backups are not edited and
            are only used to recover from a failure.
          </p>
          <p>
            You can also remove WorkoutPR&apos;s access from your Google account
            settings. For anything else about your data, email{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-blue-400 underline hover:text-blue-300"
            >
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </Section>

        <Section title="Changes">
          <p>
            If this policy changes, this page will be updated and the date at
            the top will change.
          </p>
        </Section>

        <p className="mt-10">
          <Link href="/login" className="text-blue-400 underline hover:text-blue-300">
            Back to sign in
          </Link>
        </p>
      </article>
    </main>
  );
}
