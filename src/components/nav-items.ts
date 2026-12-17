import { Building2, CheckSquare, Handshake, Home, LogIn, Settings, SlidersHorizontal, Sparkles, Users, Activity, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  /** Shown in the phone's bottom tab bar (F-061). */
  tab?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Summary", icon: Home, tab: true },
  { href: "/leads", label: "Leads", icon: Sparkles, tab: true },
  { href: "/deals", label: "Deals", icon: Handshake, tab: true },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/tasks", label: "Tasks", icon: CheckSquare, tab: true },
  { href: "/activities", label: "Activities", icon: Activity },
  { href: "/options", label: "Miscellaneous options", icon: SlidersHorizontal, adminOnly: true },
  { href: "/sign-ins", label: "Sign-ins", icon: LogIn, adminOnly: true },
  { href: "/settings", label: "Settings", icon: Settings, adminOnly: true },
];
