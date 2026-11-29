import type { LicenceModuleKey, PermissionCode } from "@examora/types";
import {
  BarChart3,
  Bell,
  BookOpen,
  Brush,
  CalendarCheck,
  CalendarOff,
  UserRound,
  GraduationCap,
  Handshake,
  Landmark,
  Trophy,
  ClipboardList,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/**
 * Sidebar menu definition — same data model as the TMS AppSidebar's
 * `menuGroups` (group → item → optional subItems, each gated by access),
 * with Examora permission codes in place of TMS `userTypes`.
 */
export interface MenuSubItem {
  name: string;
  path: string;
  permission?: PermissionCode;
  /** Only an exact pathname match counts as active (e.g. a section root). */
  exact?: boolean;
  /** Opens in a new tab (cross-app link). */
  external?: boolean;
  /** Licensed add-on this screen belongs to; hidden when the client's plan lacks it. */
  module?: LicenceModuleKey;
}

export interface MenuItem {
  name: string;
  icon: LucideIcon;
  path?: string;
  /** Other route prefixes that belong to this item (they highlight it too). */
  also?: string[];
  permission?: PermissionCode;
  exact?: boolean;
  external?: boolean;
  subItems?: MenuSubItem[];
  /** Licensed add-on this screen belongs to; hidden when the client's plan lacks it. */
  module?: LicenceModuleKey;
  /** Shown only when the plan lacks this module (a stand-in for the screen it replaces). */
  withoutModule?: LicenceModuleKey;
}

export interface MenuGroup {
  title: string;
  permission?: PermissionCode;
  items: MenuItem[];
}

// Ordered by frequency of use — Dashboard/My Courses are daily habits,
// Analytics/Recommendations are consulted, not lived in.
export const MENU_GROUPS: MenuGroup[] = [
  {
    title: "Menu",
    items: [
      { name: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
      { name: "My Courses", icon: BookOpen, path: "/courses" },
      { name: "Quizzes", icon: ListChecks, path: "/quizzes" },
      { name: "Assignments", icon: ClipboardList, path: "/assignments", module: "assignments" },
      { name: "Community", icon: MessageSquare, path: "/community", module: "community" },
      { name: "My Purchases", icon: ShoppingBag, path: "/orders", module: "commerce" },
      { name: "Recommendations", icon: Sparkles, path: "/recommendations" },
      { name: "Analytics", icon: BarChart3, path: "/analytics" },
    ],
  },
  {
    // mentor:workflow — MENTOR + ADMINISTRATOR, the same permission the
    // backend requires on every mentor-workflow endpoint.
    title: "Mentoring",
    permission: "mentor:workflow",
    items: [
      {
        name: "Mentoring",
        icon: Users,
        subItems: [
          { name: "Mentor Dashboard", path: "/mentor/dashboard" },
          { name: "My Students", path: "/mentor/students" },
          { name: "Course Progress", path: "/mentor/courses" },
          { name: "Mentor Analytics", path: "/mentor/analytics" },
        ],
      },
    ],
  },
  {
    // analytics:admin — ADMINISTRATOR only.
    title: "Administration",
    permission: "analytics:admin",
    items: [
      {
        name: "Manage Platform",
        icon: ShieldCheck,
        subItems: [
          { name: "Admin Dashboard", path: "/admin", exact: true },
          { name: "User Management", path: "/admin/users" },
          { name: "Content", path: "/admin/content" },
          { name: "CMS", path: "/admin/cms" },
          { name: "Admin Analytics", path: "/admin/analytics" },
          { name: "Reports", path: "/admin/reports", module: "reports" },
          { name: "Broadcasts", path: "/notifications/broadcasts" },
        ],
      },
    ],
  },
  {
    title: "Others",
    items: [
      { name: "Settings", icon: Settings, path: "/profile" },
      { name: "Help", icon: HelpCircle, path: "/faq" },
    ],
  },
];

/** A parent's menu (phase 7, ADR-0030): their children, and their account. */
export const PARENT_MENU_GROUPS: MenuGroup[] = [
  {
    title: "Family",
    items: [{ name: "My children", icon: Users, path: "/parent", permission: "parent:access" }],
  },
  {
    title: "Me",
    items: [
      { name: "Notifications", icon: Bell, path: "/notifications" },
      { name: "Settings", icon: Settings, path: "/profile" },
      { name: "Help", icon: HelpCircle, path: "/faq" },
    ],
  },
];

/**
 * Student menu (student module redesign). Same shell and components as the
 * rest of Examora, with the student's own groups. Quizzes,
 * Analytics, Notifications and Recommendations live in the account menu.
 */
export const STUDENT_MENU_GROUPS: MenuGroup[] = [
  {
    title: "Study",
    items: [
      { name: "Learn", icon: GraduationCap, path: "/learn", also: ["/courses"] },
      {
        name: "Practice",
        icon: ListChecks,
        path: "/practice",
        also: ["/quizzes"],
        module: "practice",
      },
      // Without the practice library, quizzes are still part of every plan.
      { name: "Quizzes", icon: ListChecks, path: "/quizzes", withoutModule: "practice" },
      { name: "Daily Quiz", icon: CalendarCheck, path: "/daily-quiz" },
      { name: "Assignments", icon: ClipboardList, path: "/assignments", module: "assignments" },
      { name: "Discuss", icon: MessageSquare, path: "/community", module: "community" },
    ],
  },
  {
    title: "Explore",
    items: [
      {
        name: "Colleges",
        icon: Landmark,
        path: "/colleges",
        also: ["/webinars"],
        module: "colleges",
      },
    ],
  },
  {
    title: "Me",
    items: [
      { name: "My profile", icon: UserRound, path: "/me" },
      { name: "Leave", icon: CalendarOff, path: "/leave", permission: "leave:request" },
      {
        name: "Fees",
        icon: Wallet,
        path: "/fees",
        permission: "fees:read:own",
        module: "fees",
      },
      {
        name: "Parent meetings",
        icon: Handshake,
        path: "/ptm",
        permission: "ptm:book",
        module: "ptm",
      },
      { name: "My sketches", icon: Brush, path: "/sketches" },
      { name: "Rewards", icon: Trophy, path: "/rewards" },
      { name: "Settings", icon: Settings, path: "/profile" },
      { name: "Help", icon: HelpCircle, path: "/faq" },
    ],
  },
];
