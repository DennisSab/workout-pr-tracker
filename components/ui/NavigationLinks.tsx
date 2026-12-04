"use client";

import Link, { useLinkStatus } from "next/link";
import Spinner from "@/components/ui/Spinner";
import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "@/lib/navigation";

// Shows on the tapped tab while its page is still loading.
function PendingSpinner() {
  const { pending } = useLinkStatus();
  return pending ? <Spinner /> : null;
}

/** Desktop top navigation (the bottom tab bar covers phones). */
export default function NavigationLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="hidden gap-2 md:flex">
      {NAV_ITEMS.map((item) => {
        const active = item.match(pathname);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
              active
                ? "bg-blue-600 text-white"
                : "bg-gray-900 text-gray-300 hover:bg-gray-800 hover:text-white"
            }`}
          >
            {item.label}
            <PendingSpinner />
          </Link>
        );
      })}
    </nav>
  );
}
