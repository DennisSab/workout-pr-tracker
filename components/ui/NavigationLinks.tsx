"use client";

import Link, { useLinkStatus } from "next/link";
import Spinner from "@/components/ui/Spinner";
import { usePathname } from "next/navigation";

const navigationLinks = [
  { href: "/", label: "Dashboard" },
  { href: "/workouts", label: "Workouts" },
  { href: "/progress", label: "Progress" },
];

// Shows on the tapped tab while its page is still loading.
function PendingSpinner() {
  const { pending } = useLinkStatus();
  return pending ? <Spinner /> : null;
}

export default function NavigationLinks() {
  const pathname = usePathname();

  return (
    <nav className="grid grid-cols-3 gap-2 sm:flex">
      {navigationLinks.map((link) => {
        const isActive =
          link.href === "/"
            ? pathname === "/"
            : pathname.startsWith(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium transition ${
              isActive
                ? "bg-blue-600 text-white"
                : "bg-gray-900 text-gray-300 hover:bg-gray-800 hover:text-white"
            }`}
          >
            {link.label}
            <PendingSpinner />
          </Link>
        );
      })}
    </nav>
  );
}
