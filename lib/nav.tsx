import {
  BadgeCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  History,
  LayoutDashboard,
  Mic,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

export type NavGroup = "work" | "output" | "quality" | "system" | "home";

export const NAV = [
  { href: "/app", key: "overview", icon: LayoutDashboard, group: "home" as NavGroup },
  { href: "/app/tasks", key: "tasks", icon: ClipboardList, group: "home" as NavGroup },
  { href: "/app/copilot", key: "copilot", icon: Mic, group: "work" as NavGroup },
  { href: "/app/evidence", key: "evidence", icon: FileText, group: "work" as NavGroup },
  { href: "/app/validation", key: "validation", icon: ShieldCheck, group: "work" as NavGroup },
  { href: "/app/dossiers", key: "dossiers", icon: BadgeCheck, group: "output" as NavGroup },
  { href: "/app/review", key: "review", icon: Users, group: "output" as NavGroup },
  { href: "/app/evaluation", key: "evaluation", icon: FlaskConical, group: "quality" as NavGroup },
  { href: "/app/audit", key: "audit", icon: History, group: "quality" as NavGroup },
  { href: "/app/settings", key: "settings", icon: Settings, group: "system" as NavGroup },
] as const;

export const NAV_GROUPS: Array<{ id: NavGroup; label: string | null }> = [
  { id: "home", label: null },
  { id: "work", label: "Field work" },
  { id: "output", label: "Review" },
  { id: "quality", label: "Quality" },
  { id: "system", label: null },
];

export const MOBILE_NAV = [
  { href: "/app", key: "overview", icon: LayoutDashboard },
  { href: "/app/tasks", key: "tasks", icon: ClipboardList },
  { href: "/app/copilot", key: "copilot", icon: Mic },
  { href: "/app/validation", key: "validation", icon: ShieldCheck },
  { href: "/app/dossiers", key: "dossiers", icon: BadgeCheck },
] as const;
