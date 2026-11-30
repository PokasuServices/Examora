/**
 * Permission codes seeded across sprints (DESIGN-03 §3 "Permissions Framework").
 * Each module adds its own codes here as it ships, following the
 * `resource:action[:scope]` convention.
 */
export const PERMISSION_CODES = [
  // Identity (Sprint 1)
  "profile:read:own",
  "profile:update:own",
  "sessions:manage:own",
  "users:manage",
  "roles:manage",
  "audit_logs:read",
  // Content management (Sprint 2). `content:manage` authors/edits the hierarchy;
  // `content:publish` gates the publish/archive status transitions (CMS-29 §7
  // separates Author from Publisher).
  "content:manage",
  "content:publish",
  // Learning engine (Sprint 3). `content:read` authorises reading PUBLISHED
  // content (every role); `progress:read` gates the admin read-only progress
  // dashboard (ADMINISTRATOR only). Own-progress endpoints are self-scoped and
  // need only authentication (ADR-0013).
  "content:read",
  "progress:read",
  // Assessment & Quiz Engine (Sprint 4, ADR-0014). `question:manage` authors
  // the question bank; `quiz:manage`/`quiz:publish` mirror the content
  // author/publisher split. `quiz:read` authorises browsing/attempting
  // PUBLISHED quizzes (every role, like content:read). `quiz:attempts:read`
  // gates admin attempt monitoring + result dashboards. Own-attempt endpoints
  // (start/resume/autosave/submit/history) are self-scoped and need only
  // authentication + quiz:read, matching the ADR-0013 own-progress precedent.
  "question:manage",
  "quiz:manage",
  "quiz:publish",
  "quiz:read",
  "quiz:attempts:read",
  // Creative Assignment Engine (Sprint 5, ADR-0015). `assignment:manage`
  // authors assignments/templates/rubrics and assigns reviewers;
  // `assignment:publish` mirrors the content/quiz author-publisher split.
  // `assignment:read` authorises browsing PUBLISHED assignments and
  // submitting to them (every role, like content:read/quiz:read — own-
  // submission endpoints are self-scoped per the ADR-0013 precedent).
  // `assignment:review` gates the reviewer dashboard and rubric review
  // actions (MENTOR + REVIEWER roles, not baseline).
  "assignment:manage",
  "assignment:publish",
  "assignment:read",
  "assignment:review",
  // Mentor Management (Sprint 6, ADR-0016). `mentor:manage` is ADMINISTRATOR-
  // only: mentor profile CRUD, mentor↔student assignment, workload dashboard.
  // `mentor:workflow` is the first permission to diverge MENTOR from REVIEWER
  // — it gates Student 360, notes, tasks, feedback and meetings for a
  // mentor's own assigned students (ownership enforced in the service layer,
  // since ADMINISTRATOR already holds every code and this guard is AND-only).
  "mentor:manage",
  "mentor:workflow",
  // Community & Discussion Module (Sprint 7, ADR-0017). `community:read` is
  // baseline: browsing forums/threads plus self-scoped writing (post a
  // thread/reply/question/answer, like, bookmark, follow, report), mirroring
  // the assignment:read/quiz:read precedent (ADR-0013). `community:manage`
  // is ADMINISTRATOR-only: forum category/board CRUD. `community:moderate`
  // is ADMINISTRATOR-only: hide/restore/delete, lock/unlock, pin/unpin, and
  // report-queue review. No dedicated MODERATOR role yet (TD-030).
  "community:read",
  "community:manage",
  "community:moderate",
  // Commerce, Enrollment & Payments (Sprint 8, ADR-0018). `commerce:read` is
  // baseline: browse course pricing (already public via the catalog),
  // purchase a course, view own enrollments/orders/payments/invoices, and
  // request a refund on your own order — mirroring the assignment:read/
  // quiz:read/community:read precedent (ADR-0013). `commerce:manage` is
  // ADMINISTRATOR-only: coupon CRUD, order/payment monitoring, refund
  // review, and manually granting/revoking enrollment.
  "commerce:read",
  "commerce:manage",
  // Notification, Communication & Engagement (Sprint 9, ADR-0019). `notification:read`
  // is baseline: read own notifications (Notification Center), own preferences,
  // manage own Web Push subscriptions — mirroring the commerce:read/community:read
  // precedent (ADR-0013). `notification:manage` is ADMINISTRATOR-only: template CRUD,
  // broadcast/announcement composition, delivery-tracking dashboard.
  "notification:read",
  "notification:manage",
  // Analytics & Reporting (Sprint 10, ADR-0020). `analytics:read:own` is baseline:
  // a student's own learning/quiz/assignment analytics dashboard — mirrors
  // profile:read:own. `analytics:mentor` is MENTOR-role-only, added alongside
  // mentor:workflow: a mentor's dashboard scoped to their own assigned students,
  // ownership enforced in the service layer (ADR-0016 precedent). `analytics:admin`
  // is ADMINISTRATOR-only: every cross-user/cross-course platform dashboard, the
  // report builder, exports, and scheduled reports.
  "analytics:read:own",
  "analytics:mentor",
  "analytics:admin",
  // AI Recommendation Engine (Sprint 11, ADR-0021). `recommendations:read:own`
  // is baseline: a student's own personalized recommendations (courses,
  // quizzes, assignments, learning path, continue learning, similar courses,
  // related discussions) — mirrors analytics:read:own. `recommendations:admin`
  // is ADMINISTRATOR-only: per-type feature-flag management.
  "recommendations:read:own",
  "recommendations:admin",
  // CMS & Publishing Workflow (Sprint 12, ADR-0022). Both ADMINISTRATOR-only —
  // no dedicated content-editor/reviewer role exists yet (TD-045). `cms:manage`
  // authors drafts, submits for review, and restores versions; `cms:publish`
  // approves, publishes, schedules, and archives — mirroring content:manage/
  // content:publish's Author/Publisher split (Sprint 2). Public reads of
  // PUBLISHED pages/FAQ/announcements/banners need no permission (@Public()).
  "cms:manage",
  "cms:publish",
  // Staff guard-rails (mentor module). Creating/deleting user accounts,
  // deleting records directly (mentors send a deletion request instead) and
  // deciding those requests are ADMINISTRATOR-only.
  "users:create",
  "users:delete",
  "deletion:direct",
  "deletion:request",
  "deletion:review",
  // Structure the admin owns (mentor module, Phase 1). `courses:manage`
  // creates/edits courses and categories (a mentor works inside courses but
  // never creates one); `colleges:manage` runs colleges, webinars and
  // enquiries; `practice:manage` configures a course's fixed practice library
  // (categories, checkpoints). `batches:read` lets a mentor see batches;
  // `batches:manage` (create, timetable, members, mentors) is the admin's.
  "courses:manage",
  "colleges:manage",
  "practice:manage",
  "batches:read",
  "batches:manage",
  // Licensing (phase 2, ADR-0025): the Examora owner's console — clients,
  // plans, licences. PLATFORM_OWNER only; never part of a client's admin role
  // (see CLIENT_ADMIN_PERMISSION_CODES).
  "platform:manage",
  // Licensing phase 3 (ADR-0026): a client's own organisation — its licence
  // and usage, centres (franchisees), moving people and batches between them,
  // centre staff and branding. Client-wide administrators only: an admin bound
  // to one centre holds the code but is refused (runs that centre only).
  "organisation:manage",
  // Coordinator tools (phase 4, ADR-0027). `admissions:manage`: enquiries and
  // admitting students; `leave:review`: approving leave; `leave:request`:
  // asking for leave (everyone with an account at a client).
  "admissions:manage",
  "leave:review",
  "leave:request",
  // Fees & payments (phase 5, ADR-0028). `fees:collect`: fee accounts, recording
  // payments, receipts, dues and reminders (coordinators and admins);
  // `fees:configure`: fee plans, custom fields, settings and voiding receipts
  // (admins only, so whoever takes cash can't also cancel its receipt);
  // `fees:read:own`: a student's own fees and receipts (baseline).
  "fees:collect",
  "fees:configure",
  "fees:read:own",
  // Parent–teacher meetings (phase 6, ADR-0029). `ptm:manage`: PTM days,
  // their slots and booking for families (coordinators and admins);
  // `ptm:host`: meeting families, outcomes and notes (mentors too);
  // `ptm:book`: a student booking slots for their parents (baseline).
  "ptm:manage",
  "ptm:host",
  "ptm:book",
  // Parents (phase 7, ADR-0030). `parent:access`: a parent's own children —
  // attendance, results, fees, meetings and leave (GUARDIAN only);
  // `parents:manage`: parent logins and linking them to students
  // (coordinators and admins).
  "parent:access",
  "parents:manage",
  // Family messages (phase 11, ADR-0034): answering parents' messages about
  // their child (mentors, coordinators, admins).
  "family:reply",
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

/**
 * Codes every role gets, seeded by `database/prisma/seed.ts` and mirrored by
 * `apps/api/test/support/seed-helpers.ts#ensureRolesAndPermissions` so e2e
 * specs are self-sufficient on a fresh database rather than depending on a
 * prior `db:seed` run. Keep this the single source of truth for "baseline" —
 * do not duplicate the list inline in either consumer.
 */
export const BASELINE_PERMISSION_CODES: PermissionCode[] = [
  "profile:read:own",
  "profile:update:own",
  "sessions:manage:own",
  "content:read",
  "quiz:read",
  "assignment:read",
  "community:read",
  "commerce:read",
  "notification:read",
  "analytics:read:own",
  "recommendations:read:own",
  "leave:request",
  "fees:read:own",
  "ptm:book",
];

/** Granted to MENTOR and REVIEWER in addition to the baseline (ADR-0015). */
export const REVIEWER_PERMISSION_CODES: PermissionCode[] = [
  ...BASELINE_PERMISSION_CODES,
  "assignment:review",
];

/**
 * MENTOR: an explicit allow-list (mentor module, Phase 1). A mentor is a
 * teacher and guide for the courses and batches the admin assigns: they mark
 * work, solve doubts, author quizzes, mock tests and assignments, analyse
 * their students and moderate discussions. Everything financial or about
 * accounts (users, roles, licences, orders, coupons, enrolments), platform
 * settings, CMS, notifications, colleges, course structure, batch setup and
 * deletion stays with the ADMINISTRATOR. `content:manage` without
 * `content:publish` keeps a mentor's lesson edits as drafts until an admin
 * publishes them. A plain REVIEWER still only reviews submissions.
 */
export const MENTOR_PERMISSION_CODES: PermissionCode[] = [
  ...REVIEWER_PERMISSION_CODES,
  "content:manage",
  "question:manage",
  "quiz:manage",
  "quiz:publish",
  "quiz:attempts:read",
  "assignment:manage",
  "assignment:publish",
  "mentor:workflow",
  "analytics:mentor",
  "community:moderate",
  "batches:read",
  "deletion:request",
  "ptm:host",
  "family:reply",
];

/**
 * GUARDIAN (a parent): their own account, notifications and their children,
 * read through `parent:access`. None of the student baseline (courses,
 * quizzes, community, store): a parent isn't a learner.
 */
export const GUARDIAN_PERMISSION_CODES: PermissionCode[] = [
  "profile:read:own",
  "profile:update:own",
  "sessions:manage:own",
  "notification:read",
  "parent:access",
];

/** Codes that belong to the Examora platform owner only, never to a client role. */
export const PLATFORM_PERMISSION_CODES: PermissionCode[] = ["platform:manage"];

/** ADMINISTRATOR (a client's admin): every code except the platform owner's. */
export const CLIENT_ADMIN_PERMISSION_CODES: PermissionCode[] = PERMISSION_CODES.filter(
  (code) => !PLATFORM_PERMISSION_CODES.includes(code),
);

/** PLATFORM_OWNER: their own account plus the owner console — no client content. */
export const PLATFORM_OWNER_PERMISSION_CODES: PermissionCode[] = [
  "profile:read:own",
  "profile:update:own",
  "sessions:manage:own",
  ...PLATFORM_PERMISSION_CODES,
];

/**
 * COORDINATOR (licensing plan, phase 4 builds on it): runs an institute day to
 * day — batches and timetable, attendance, notices, admissions enquiries and
 * progress, and collecting fees (phase 5). No accounts, roles, content, quizzes,
 * fee plans, voiding receipts or deletes.
 */
export const COORDINATOR_PERMISSION_CODES: PermissionCode[] = [
  ...BASELINE_PERMISSION_CODES,
  "batches:read",
  "batches:manage",
  "progress:read",
  "notification:manage",
  "colleges:manage",
  "admissions:manage",
  "leave:review",
  "fees:collect",
  "ptm:manage",
  "ptm:host",
  "parents:manage",
  "family:reply",
];
