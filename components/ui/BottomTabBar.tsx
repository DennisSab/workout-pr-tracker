"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, showsTabBar, type NavItem } from "@/lib/navigation";

// Dims the tapped tab's icon while its page loads, so a tap mid-workout
// visibly registered even on a slow connection.
function TabIcon({ icon: Icon }: { icon: NavItem["icon"] }) {
  const { pending } = useLinkStatus();
  return (
    <Icon
      aria-hidden="true"
      size={22}
      strokeWidth={1.5}
      className={pending ? "animate-pulse opacity-60" : undefined}
    />
  );
}

/** Mobile-only primary navigation, fixed to the bottom of the screen. */
export default function BottomTabBar() {
  const pathname = usePathname();
  if (!showsTabBar(pathname)) return null;

  return (
    <nav
      aria-label="Primary"
      data-bottom-tab-bar=""
      className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-800 bg-gray-950 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 w-full flex-col items-center justify-center gap-1 text-[11px] leading-none font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-400 ${
                  active ? "text-blue-400" : "text-gray-400 hover:text-gray-200"
                }`}
              >
                <TabIcon icon={item.icon} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
