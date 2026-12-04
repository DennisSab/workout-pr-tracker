// The app's primary navigation, shared by the desktop top nav and the mobile
// bottom tab bar so both always point at the same routes.
import { Dumbbell, History, House, TrendingUp, User, type LucideIcon } from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Whether this tab is the current one for a pathname. */
  match: (pathname: string) => boolean;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Today", href: "/", icon: House, match: (p) => p === "/" },
  { label: "Log", href: "/workouts/new", icon: Dumbbell, match: (p) => p === "/workouts/new" },
  {
    label: "History",
    href: "/workouts",
    icon: History,
    match: (p) => p === "/workouts" || /^\/workouts\/[^/]+\/edit\/?$/.test(p),
  },
  {
    label: "Progress",
    href: "/progress",
    icon: TrendingUp,
    match: (p) => p === "/progress" || /^\/exercises\/[^/]+\/?$/.test(p),
  },
  { label: "Profile", href: "/account", icon: User, match: (p) => p === "/account" },
];

/** Pages people see before signing in have no tab bar. */
const ROUTES_WITHOUT_TABS = ["/login", "/privacy"];

export function showsTabBar(pathname: string): boolean {
  return !ROUTES_WITHOUT_TABS.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}
