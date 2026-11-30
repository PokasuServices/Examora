/**
 * Family messages (licensing phase 11, ADR-0034): a parent writes to the
 * centre about one child; the child's mentors and the centre's coordinators
 * answer.
 */

export type FamilyThreadStatus = "OPEN" | "CLOSED";

export interface FamilyMessageView {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string; isParent: boolean; role: string | null };
  /** Written by whoever is looking. */
  mine: boolean;
}

export interface FamilyThreadSummary {
  id: string;
  subject: string;
  status: FamilyThreadStatus;
  student: { id: string; name: string };
  parent: { id: string; name: string };
  instituteName: string;
  lastMessageAt: string;
  /** The latest message, shortened. */
  preview: string;
  lastAuthorName: string | null;
  /** Something new from the other side since this person last read it. */
  unread: boolean;
  messageCount: number;
}

export interface FamilyThreadView extends FamilyThreadSummary {
  messages: FamilyMessageView[];
  /** Who answers on the centre's side: the child's mentors and the centre's coordinators. */
  centreSide: { id: string; name: string; role: string }[];
}

export interface FamilyThreadInput {
  subject: string;
  body: string;
}

export interface FamilyReplyInput {
  body: string;
}

export interface FamilyInbox {
  threads: FamilyThreadSummary[];
  unread: number;
}
