/**
 * Parent–teacher meetings (licensing phase 6, ADR-0029).
 *
 * A coordinator sets up a PTM day for some batches: who hosts (mentors,
 * coordinators), the hours and the slot length. Every host gets their own
 * slots. Once it is published, students book slots for their parents (or the
 * coordinator books when a parent calls); after the meeting the host marks
 * who came and writes notes, which can be shared with the student.
 */

export type PtmStatus = "DRAFT" | "PUBLISHED" | "CANCELLED";
export type PtmMode = "OFFLINE" | "ONLINE";
export type PtmOutcome = "ATTENDED" | "NO_SHOW";

export interface PtmBooking {
  student: { id: string; name: string; cohortName: string | null };
  attendees: string | null;
  agenda: string | null;
  bookedBy: { id: string; name: string } | null;
  bookedAt: string | null;
  /** Booked by the student themselves (not by staff). */
  bySelf: boolean;
}

export interface PtmSlotView {
  id: string;
  hostId: string;
  startsAt: string;
  endsAt: string;
  /** "16:15", India time. */
  time: string;
  blocked: boolean;
  booking: PtmBooking | null;
  outcome: PtmOutcome | null;
  hasNotes: boolean;
}

export interface PtmHostView {
  id: string;
  name: string;
  role: string;
  room: string | null;
  /** The event's batches this host teaches. */
  batches: string[];
  slots: PtmSlotView[];
  booked: number;
  free: number;
}

export interface PtmEventSummary {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  mode: PtmMode;
  location: string | null;
  meetingUrl: string | null;
  status: PtmStatus;
  instituteId: string;
  instituteName: string;
  cohorts: { id: string; name: string }[];
  hostCount: number;
  slotCount: number;
  booked: number;
  /** Students invited (members of its batches). */
  invited: number;
  /** Invited students with at least one booking. */
  families: number;
  bookingClosesAt: string;
  isPast: boolean;
}

export interface PtmEventView extends PtmEventSummary {
  description: string | null;
  cancelReason: string | null;
  hosts: PtmHostView[];
  /** Every invited student, for booking on a family's behalf. */
  invitedStudents: { id: string; name: string; cohortName: string | null }[];
  /** Invited students with no booking yet. */
  notBooked: { id: string; name: string; cohortName: string | null }[];
  attended: number;
  noShow: number;
}

export interface PtmEventInput {
  title: string;
  description?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  mode: PtmMode;
  location?: string | null;
  meetingUrl?: string | null;
  /** ISO moment; null = when the day starts. */
  bookingClosesAt?: string | null;
  cohortIds: string[];
  hosts: { userId: string; room?: string | null }[];
  /** Head office only: which centre. */
  instituteId?: string | null;
}

export interface PtmOptions {
  batches: { id: string; name: string; instituteId: string; students: number }[];
  staff: { id: string; name: string; role: string; instituteId: string | null }[];
  centres: { id: string; name: string }[];
}

/** A host's meeting, for their own list. */
export interface PtmMeetingView {
  slotId: string;
  event: {
    id: string;
    title: string;
    date: string;
    mode: PtmMode;
    location: string | null;
    meetingUrl: string | null;
    status: PtmStatus;
  };
  startsAt: string;
  endsAt: string;
  time: string;
  room: string | null;
  student: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    guardianName: string | null;
    guardianPhone: string | null;
    cohortName: string | null;
    /** Present or late, out of marked classes in the last 30 days; null if none. */
    attendanceRate: number | null;
  };
  attendees: string | null;
  agenda: string | null;
  outcome: PtmOutcome | null;
  notes: string | null;
  notesShared: boolean;
}

export interface PtmRecordInput {
  outcome?: PtmOutcome | null;
  notes?: string | null;
  notesShared?: boolean;
}

/** The student site: upcoming PTMs to book, and past meetings. */
export interface MyPtmView {
  upcoming: {
    event: PtmEventSummary & { description: string | null };
    canBook: boolean;
    hosts: {
      id: string;
      name: string;
      room: string | null;
      batches: string[];
      free: { id: string; time: string }[];
      mine: {
        slotId: string;
        time: string;
        attendees: string | null;
        agenda: string | null;
      } | null;
    }[];
  }[];
  past: {
    event: { id: string; title: string; date: string };
    meetings: {
      hostName: string;
      time: string;
      outcome: PtmOutcome | null;
      /** Only when the host shared them. */
      notes: string | null;
    }[];
  }[];
  /** For pre-filling who is coming. */
  guardianName: string | null;
}

export interface PtmBookInput {
  attendees?: string | null;
  agenda?: string | null;
}
