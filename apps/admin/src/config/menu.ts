import type { LicenceModuleKey, PermissionCode } from "@examora/types";
import {
  Activity,
  Building2,
  CalendarClock,
  CalendarOff,
  CalendarRange,
  HandCoins,
  Handshake,
  HeartHandshake,
  ReceiptIndianRupee,
  SlidersHorizontal,
  Wallet,
  CreditCard,
  Landmark,
  ClipboardCheck,
  Megaphone,
  PlaneTakeoff,
  Sun,
  UserPlus,
  Palette,
  Layers,
  Bell,
  BookOpen,
  ClipboardList,
  GraduationCap,
  Globe,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  MessagesSquare,
  Smartphone,
  ShieldCheck,
  ShoppingBag,
  UserCog,
  Library,
  PlusCircle,
  CalendarDays,
  Inbox,
  Users,
  type LucideIcon,
} from "lucide-react";

export const WEB_ORIGIN = process.env.NEXT_PUBLIC_WEB_ORIGIN ?? "http://localhost:3000";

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
  /** Opens in a new tab (cross-app link into apps/web). */
  external?: boolean;
  /** Hidden from anyone who holds this permission (e.g. mentor-only screens). */
  hideWith?: PermissionCode;
  /** Licensed add-on this screen belongs to; hidden when the client's plan lacks it. */
  module?: LicenceModuleKey;
}

export interface MenuItem {
  name: string;
  icon: LucideIcon;
  path?: string;
  /** Other paths (tabs of this screen) that light this item up. */
  also?: string[];
  permission?: PermissionCode;
  exact?: boolean;
  external?: boolean;
  subItems?: MenuSubItem[];
  hideWith?: PermissionCode;
  module?: LicenceModuleKey;
}

export interface MenuGroup {
  title: string;
  /** Only for people who run the whole client (not bound to one centre). */
  clientWideOnly?: boolean;
  /** "mentor": only a mentor's workspace; "admin": everyone else (admins, reviewers). */
  audience?: "mentor" | "admin";
  permission?: PermissionCode;
  hideWith?: PermissionCode;
  items: MenuItem[];
}

/**
 * Real apps/admin route inventory. "Platform" links out to apps/web's
 * native, more complete equivalents (search/filters/audit trail) rather
 * than duplicating them here; every other entry is an apps/admin-only page.
 */
export const MENU_GROUPS: MenuGroup[] = [
  // The Examora owner's console (ADR-0025). Only the platform owner holds
  // platform:manage, and they see nothing else.
  {
    title: "Examora",
    permission: "platform:manage",
    items: [
      { name: "Clients", icon: Building2, path: "/platform/clients" },
      { name: "Plans", icon: Layers, path: "/platform/plans" },
    ],
  },
  // A mentor's workspace: a short menu, each item a screen with tabs. The
  // admin-style groups below are hidden for mentors (audience "admin").
  {
    title: "Home",
    audience: "mentor",
    items: [
      { name: "Dashboard", icon: LayoutDashboard, path: "/today", also: ["/mentor-dashboard"] },
      { name: "Create", icon: PlusCircle, path: "/create" },
    ],
  },
  {
    title: "Teaching",
    audience: "mentor",
    items: [
      {
        name: "My content",
        icon: Library,
        path: "/my-content",
        also: ["/assessment/questions", "/assessment/quizzes", "/assignments"],
      },
      { name: "Daily quiz", icon: CalendarDays, path: "/daily-quiz" },
    ],
  },
  {
    title: "My classes",
    audience: "mentor",
    items: [
      {
        name: "Batches",
        icon: GraduationCap,
        path: "/cohorts",
        also: ["/attendance", "/announcements"],
      },
      {
        name: "Students",
        icon: Users,
        path: "/students",
        also: ["/student-reports", "/shoutouts", "/mentor-analytics"],
      },
      {
        name: "Parent meetings",
        icon: Handshake,
        path: "/ptm",
        permission: "ptm:host",
        module: "ptm",
      },
      {
        name: "Family messages",
        icon: MessagesSquare,
        path: "/family-messages",
        permission: "family:reply",
        module: "parents",
      },
      { name: "My leave", icon: CalendarOff, path: "/leave", permission: "leave:request" },
    ],
  },
  {
    title: "To check",
    audience: "mentor",
    items: [
      {
        name: "Review",
        icon: Inbox,
        path: "/reviews",
        also: [
          "/doubts",
          "/assessment/sketches",
          "/assessment/sketch-reports",
          "/assessment/reports",
          "/assessment/attempts",
          "/assignments/reviewer",
          "/assignments/submissions",
          "/community/moderation",
        ],
      },
    ],
  },
  // Running a centre day to day (phase 4, ADR-0027): coordinators, and admins.
  {
    title: "Centre",
    audience: "admin",
    permission: "batches:manage",
    items: [
      { name: "Today", icon: Sun, path: "/centre", exact: true },
      {
        name: "Admissions",
        icon: UserPlus,
        path: "/centre/admissions",
        permission: "admissions:manage",
      },
      { name: "Timetable", icon: CalendarRange, path: "/centre/timetable" },
      {
        name: "Attendance",
        icon: ClipboardCheck,
        path: "/centre/attendance",
        also: ["/attendance"],
      },
      {
        name: "Leave requests",
        icon: PlaneTakeoff,
        path: "/centre/leave",
        permission: "leave:review",
      },
      {
        name: "Notices",
        icon: Megaphone,
        path: "/centre/notices",
        permission: "notification:manage",
        also: ["/announcements"],
      },
      {
        name: "Parent meetings",
        icon: Handshake,
        path: "/centre/ptm",
        permission: "ptm:manage",
        module: "ptm",
      },
      {
        name: "Parents",
        icon: HeartHandshake,
        path: "/centre/parents",
        permission: "parents:manage",
        module: "parents",
      },
      {
        name: "Family messages",
        icon: MessagesSquare,
        path: "/family-messages",
        permission: "family:reply",
        module: "parents",
      },
      {
        name: "My parent meetings",
        icon: Users,
        path: "/ptm",
        permission: "ptm:host",
        module: "ptm",
      },
      {
        name: "My leave",
        icon: CalendarOff,
        path: "/leave",
        permission: "leave:request",
        hideWith: "users:manage",
      },
    ],
  },
  // Fees & payments (phase 5, ADR-0028): coordinators collect, admins set up.
  {
    title: "Fees",
    audience: "admin",
    permission: "fees:collect",
    items: [
      { name: "Overview", icon: Wallet, path: "/fees", exact: true, module: "fees" },
      {
        name: "Student fees",
        icon: Users,
        path: "/fees/accounts",
        also: ["/fees/receipts"],
        module: "fees",
      },
      { name: "Dues", icon: CalendarClock, path: "/fees/dues", module: "fees" },
      {
        name: "Collection",
        icon: ReceiptIndianRupee,
        path: "/fees/payments",
        module: "fees",
      },
      { name: "Online payments", icon: CreditCard, path: "/fees/online", module: "fees" },
      { name: "GST report", icon: Landmark, path: "/fees/gst", module: "fees" },
      {
        name: "Fee plans",
        icon: HandCoins,
        path: "/fees/plans",
        permission: "fees:configure",
        module: "fees",
      },
      {
        name: "Fee settings",
        icon: SlidersHorizontal,
        path: "/fees/settings",
        permission: "fees:configure",
        module: "fees",
      },
    ],
  },
  // A client's own organisation (ADR-0026): head-office admins only.
  {
    title: "Organisation",
    audience: "admin",
    permission: "organisation:manage",
    clientWideOnly: true,
    items: [
      {
        name: "Licence & centres",
        icon: Building2,
        path: "/organisation",
        exact: true,
        also: ["/organisation/centres"],
      },
      { name: "Branding", icon: Palette, path: "/organisation/branding" },
      {
        name: "Text messages",
        icon: Smartphone,
        path: "/organisation/messages",
        module: "messaging",
      },
    ],
  },
  {
    title: "Menu",
    audience: "admin",
    items: [
      {
        name: "Dashboard",
        icon: LayoutDashboard,
        path: "/dashboard",
        exact: true,
        permission: "analytics:admin",
      },
      {
        name: "Approvals",
        icon: ShieldCheck,
        path: "/approvals",
        permission: "deletion:review",
      },
      {
        name: "Platform",
        icon: Globe,
        subItems: [
          {
            name: "Users",
            path: `${WEB_ORIGIN}/admin/users`,
            permission: "users:manage",
            external: true,
          },
          {
            name: "Content",
            path: `${WEB_ORIGIN}/admin/content`,
            permission: "courses:manage",
            external: true,
          },
          {
            name: "CMS",
            path: `${WEB_ORIGIN}/admin/cms`,
            permission: "cms:manage",
            external: true,
          },
          {
            name: "Analytics",
            path: `${WEB_ORIGIN}/admin/analytics`,
            permission: "analytics:admin",
            external: true,
          },
          {
            name: "Reports",
            path: `${WEB_ORIGIN}/admin/reports`,
            permission: "analytics:admin",
            module: "reports",
            external: true,
          },
        ],
      },
    ],
  },
  {
    title: "Manage",
    audience: "admin",
    items: [
      {
        name: "Assessment",
        icon: ListChecks,
        subItems: [
          { name: "Quizzes", path: "/assessment/quizzes", permission: "quiz:manage" },
          { name: "Questions", path: "/assessment/questions", permission: "question:manage" },
          { name: "Attempts", path: "/assessment/attempts", permission: "quiz:attempts:read" },
          { name: "Question reports", path: "/assessment/reports", permission: "question:manage" },
          { name: "Sketch review", path: "/assessment/sketches", permission: "assignment:review" },
          { name: "Rating sets", path: "/assessment/rating-sets", permission: "assignment:review" },
          {
            name: "Reported sketches",
            path: "/assessment/sketch-reports",
            permission: "assignment:review",
          },
        ],
      },
      {
        name: "Content",
        icon: BookOpen,
        subItems: [{ name: "Courses", path: "/content/courses", permission: "content:manage" }],
      },
      {
        name: "Students",
        icon: GraduationCap,
        subItems: [
          {
            name: "Colleges",
            path: "/colleges",
            permission: "colleges:manage",
            exact: true,
            module: "colleges",
          },
          {
            name: "Webinars",
            path: "/colleges/webinars",
            permission: "colleges:manage",
            module: "colleges",
          },
          {
            name: "Enquiries",
            path: "/colleges/enquiries",
            permission: "colleges:manage",
            module: "colleges",
          },
          { name: "Batches", path: "/cohorts", permission: "batches:manage" },
          { name: "Attendance", path: "/attendance", permission: "batches:manage" },
          { name: "Student reports", path: "/student-reports", permission: "batches:manage" },
          { name: "Daily quiz calendar", path: "/daily-quiz", permission: "batches:manage" },
        ],
      },
      {
        name: "Assignments",
        icon: ClipboardList,
        module: "assignments",
        subItems: [
          { name: "Assignments", path: "/assignments", permission: "assignment:manage" },
          { name: "Templates", path: "/assignments/templates", permission: "assignment:manage" },
          {
            name: "Submissions",
            path: "/assignments/submissions",
            permission: "assignment:manage",
          },
          {
            name: "Reviewer queue",
            path: "/assignments/reviewer",
            permission: "assignment:review",
          },
        ],
      },
      {
        name: "Mentoring",
        icon: UserCog,
        subItems: [
          { name: "Mentors", path: "/mentors", permission: "mentor:manage" },
          { name: "Mentor assignments", path: "/mentors/assignments", permission: "mentor:manage" },
          { name: "Workload", path: "/mentors/dashboard", permission: "mentor:manage" },
          { name: "Mentor performance", path: "/mentors/performance", permission: "mentor:manage" },
          // A mentor's view of their own students: people who manage mentors use Mentor performance.
          {
            name: "Mentor analytics",
            path: "/mentor-analytics",
            permission: "analytics:mentor",
            hideWith: "mentor:manage",
          },
        ],
      },
      {
        name: "Community",
        icon: MessageSquare,
        module: "community",
        subItems: [
          { name: "Forums", path: "/community/forums", permission: "community:manage" },
          { name: "Moderation", path: "/community/moderation", permission: "community:moderate" },
        ],
      },
      {
        name: "Commerce",
        icon: ShoppingBag,
        module: "commerce",
        subItems: [
          { name: "Orders", path: "/commerce/orders", permission: "commerce:manage" },
          { name: "Coupons", path: "/commerce/coupons", permission: "commerce:manage" },
          { name: "Refunds", path: "/commerce/refunds", permission: "commerce:manage" },
          { name: "Enrollments", path: "/commerce/enrollments", permission: "commerce:manage" },
        ],
      },
      {
        name: "Notifications",
        icon: Bell,
        subItems: [
          { name: "Deliveries", path: "/notifications", permission: "notification:manage" },
          {
            name: "Broadcast",
            path: "/notifications/broadcast",
            permission: "notification:manage",
          },
          {
            name: "Templates",
            path: "/notifications/templates",
            permission: "notification:manage",
          },
        ],
      },
      {
        name: "Insights",
        icon: Activity,
        subItems: [
          { name: "Progress", path: "/progress", permission: "progress:read" },
          { name: "Feature flags", path: "/feature-flags", permission: "recommendations:admin" },
        ],
      },
    ],
  },
];
