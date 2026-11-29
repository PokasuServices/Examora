/**
 * Coordinator tools (licensing phase 4, ADR-0027): admissions, timetable,
 * attendance overview, leave requests and centre notices.
 */

// ---------------------------------------------------------------- admissions

export const ENQUIRY_SOURCES = [
  { key: "WEBSITE", label: "Website" },
  { key: "WALK_IN", label: "Walk-in" },
  { key: "PHONE", label: "Phone call" },
  { key: "REFERRAL", label: "Referral" },
  { key: "SOCIAL", label: "Social media" },
  { key: "OTHER", label: "Other" },
] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number]["key"];

/** The order an enquiry moves through; ADMITTED and LOST are the ends. */
export const ENQUIRY_STATUSES = [
  { key: "NEW", label: "New" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "VISITED", label: "Visited / counselled" },
  { key: "ADMITTED", label: "Admitted" },
  { key: "LOST", label: "Not joining" },
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number]["key"];

export interface EnquiryView {
  id: string;
  instituteId: string;
  instituteName: string;
  name: string;
  phone: string;
  email: string | null;
  interest: string | null;
  examYear: number | null;
  source: EnquirySource;
  status: EnquiryStatus;
  followUpAt: string | null;
  notes: string | null;
  assignedTo: { id: string; name: string } | null;
  student: { id: string; name: string; email: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryInput {
  instituteId?: string;
  name: string;
  phone: string;
  email?: string | null;
  interest?: string | null;
  examYear?: number | null;
  source?: EnquirySource;
  status?: EnquiryStatus;
  followUpAt?: string | null;
  notes?: string | null;
  assignedToId?: string | null;
}

/** From the client's website (signed out). */
export interface PublicEnquiryInput {
  name: string;
  phone: string;
  email?: string | null;
  interest?: string | null;
  examYear?: number | null;
  instituteId?: string | null;
  message?: string | null;
}

export interface AdmitInput {
  email: string;
  /** Initial password for the new account (ignored when the account exists). */
  password: string;
  cohortId?: string | null;
}

export interface AdmitResult {
  enquiry: EnquiryView;
  /** True when a new account was made (false: an existing one was linked). */
  created: boolean;
  batch: string | null;
}

export interface EnquiryCounts {
  NEW: number;
  CONTACTED: number;
  VISITED: number;
  ADMITTED: number;
  LOST: number;
  /** Follow-ups due today or overdue, still open. */
  dueFollowUps: number;
}

export interface PublicCentre {
  id: string;
  name: string;
  city: string | null;
}

// ----------------------------------------------------------------- timetable

export interface TimetableSession {
  id: string;
  date: string;
  start: string;
  end: string;
  mode: string;
  topic: string | null;
  cancelled: boolean;
  cohort: { id: string; name: string };
  /** The batch's own mentors. */
  mentors: { id: string; name: string }[];
  /** A mentor covering just this class, if any. */
  cover: { id: string; name: string } | null;
  /** Attendance marked / students in the batch (past classes). */
  marked: number;
  students: number;
  /** Students with approved leave that day. */
  onLeave: number;
}

export interface TimetableView {
  from: string;
  to: string;
  sessions: TimetableSession[];
  /** Mentors who can cover a class here. */
  mentors: { id: string; name: string }[];
}

export interface SessionChangeInput {
  cancelled?: boolean;
  topic?: string | null;
  coverMentorId?: string | null;
}

// --------------------------------------------------------------- attendance

export interface CentreAttendanceBatch {
  id: string;
  name: string;
  classes: number;
  /** Present or late, as a share of marks, over the last 30 days (null = nothing marked). */
  rate: number | null;
}

export interface CentreAttendanceStudent {
  id: string;
  name: string;
  email: string;
  batch: string;
  rate: number;
  /** Absences in a row up to the latest class. */
  absentStreak: number;
  lastPresent: string | null;
}

export interface CentreAttendanceView {
  /** Last 30 days. */
  from: string;
  to: string;
  overallRate: number | null;
  batches: CentreAttendanceBatch[];
  /** Under 75 % or absent three classes in a row. */
  concerns: CentreAttendanceStudent[];
  /** Past classes nobody has marked yet. */
  unmarked: { id: string; date: string; start: string; batch: string }[];
}

// -------------------------------------------------------------------- leave

export const LEAVE_TYPES = [
  { key: "SICK", label: "Unwell" },
  { key: "FAMILY", label: "Family" },
  { key: "EXAM", label: "School / college exam" },
  { key: "TRAVEL", label: "Travel" },
  { key: "OTHER", label: "Other" },
] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number]["key"];
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface LeaveView {
  id: string;
  user: { id: string; name: string; email: string; roles: string[] };
  instituteName: string;
  type: LeaveType;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  decidedBy: { id: string; name: string } | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  /** Classes the person would miss (students: their batches; mentors: batches they teach). */
  classesAffected: number;
  /** A parent who asked on the person's behalf (phase 7). */
  requestedBy: { id: string; name: string } | null;
}

export interface LeaveInput {
  type: LeaveType;
  fromDate: string;
  toDate: string;
  reason: string;
}

export interface LeaveDecisionInput {
  note?: string | null;
}

// ------------------------------------------------------------------ notices

export type NoticeAudienceKind = "centre" | "batches" | "people";

export interface NoticeInput {
  title: string;
  body: string;
  audience: {
    kind: NoticeAudienceKind;
    cohortIds?: string[];
    userIds?: string[];
    /** With "centre" or "batches": also the staff (mentors, coordinators). */
    includeStaff?: boolean;
    /** Also the students' parents (phase 7). */
    includeParents?: boolean;
    /** Head-office admins: the centre to write to (default: the head office)… */
    instituteId?: string;
    /** …or every centre. */
    allCentres?: boolean;
  };
  /** Also send by email (in-app always). */
  email?: boolean;
}

export interface NoticeView {
  id: string;
  title: string;
  body: string;
  audienceLabel: string;
  recipientCount: number;
  sentBy: { id: string; name: string };
  instituteName: string | null;
  createdAt: string;
}

// ------------------------------------------------------------- centre today

export interface CentreTodayView {
  centre: { id: string; name: string } | null;
  today: TimetableSession[];
  pendingLeave: number;
  enquiries: EnquiryCounts;
  concerns: number;
  unmarked: number;
}
