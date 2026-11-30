/**
 * Parents (licensing phase 7, ADR-0030). A parent or guardian has their own
 * login (role GUARDIAN), linked to one or more children. They see each
 * child's attendance, results, fees and receipts, book parent–teacher
 * meetings and ask for leave, and get the important news about their child.
 */

export const GUARDIAN_RELATIONS = [
  { key: "MOTHER", label: "Mother" },
  { key: "FATHER", label: "Father" },
  { key: "GUARDIAN", label: "Guardian" },
  { key: "OTHER", label: "Other" },
] as const;
export type GuardianRelation = (typeof GUARDIAN_RELATIONS)[number]["key"];

export interface ParentChildSummary {
  id: string;
  name: string;
  firstName: string;
  instituteName: string | null;
  batches: string[];
  relation: GuardianRelation;
  /** Present or late, out of marked classes in the last 30 days; null if none. */
  attendanceRate: number | null;
  /** Absences in the last 7 days. */
  recentAbsences: number;
  latestResult: { title: string; percentage: number; at: string } | null;
  /** Null when the client has no fees module or the child has no fee. */
  fees: {
    balance: number;
    overdue: number;
    nextDue: { date: string; amount: number } | null;
  } | null;
  /** The next booked parent–teacher meeting. */
  nextMeeting: { date: string; time: string; hostName: string } | null;
  /** Upcoming PTMs open for booking with nothing booked yet. */
  meetingsToBook: number;
  pendingLeave: number;
}

export interface ParentChildView extends ParentChildSummary {
  mentors: { name: string; batch: string }[];
  /** The last 30 days of marked classes, newest first. */
  attendance: { date: string; batch: string; time: string; status: string; topic: string | null }[];
  /** The last 10 submitted tests and quizzes. */
  results: { title: string; percentage: number; passed: boolean | null; at: string }[];
}

/** Licensed extras the parent pages can show. */
export interface ParentHomeView {
  children: ParentChildSummary[];
  modules: { fees: boolean; ptm: boolean };
}

// ------------------------------------------------------------ staff side

export interface ParentLinkRow {
  student: {
    id: string;
    name: string;
    email: string;
    batches: string[];
    instituteName: string | null;
    /** What the student's profile says about their guardian, to pre-fill. */
    guardianName: string | null;
    guardianEmail: string | null;
    guardianPhone: string | null;
  };
  parents: {
    linkId: string;
    id: string;
    name: string;
    email: string;
    phone: string | null;
    relation: GuardianRelation;
    status: string;
    /** Other children of theirs. */
    otherChildren: string[];
  }[];
  /** The code families can still join with, if any (phase 12). */
  invite: ParentInviteState | null;
}

export interface ParentAddInput {
  studentId: string;
  email: string;
  firstName: string;
  lastName?: string | null;
  phone?: string | null;
  relation: GuardianRelation;
  /** For a new account; ignored when the email already belongs to a parent here. */
  password?: string | null;
}

export interface ParentAddResult {
  parentId: string;
  /** False when an existing parent account was linked. */
  created: boolean;
}

// ------------------------------------------------- parent invites (phase 12)

/** Days a parent invite code works for. */
export const PARENT_INVITE_DAYS = 30;

/** A freshly made code: the only time it is shown. */
export interface ParentInviteCode {
  studentId: string;
  studentName: string;
  batches: string[];
  instituteName: string;
  code: string;
  expiresAt: string;
}

/** What a coordinator sees about a student's current code. */
export interface ParentInviteState {
  hint: string;
  expiresAt: string;
  uses: number;
  maxUses: number;
}

/** What a code tells the family before they sign up (no more than they need). */
export interface ParentInviteCheck {
  /** "Kavya M." */
  child: string;
  centre: string;
  organisation: string;
  /** Joining links this many more parents. */
  placesLeft: number;
}

export interface ParentJoinInput {
  code: string;
  firstName: string;
  lastName?: string | null;
  email: string;
  phone?: string | null;
  relation: GuardianRelation;
  password: string;
}

export interface ParentJoinResult {
  email: string;
  child: string;
}
