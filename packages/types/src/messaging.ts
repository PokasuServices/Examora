/**
 * Text messages: SMS and WhatsApp alerts to parents and students (licensing
 * phase 9, ADR-0032). A client turns topics on per audience; each topic is a
 * set of notification event types that are also sent by text.
 */

export type TextChannel = "SMS" | "WHATSAPP";
export type MessageAudience = "parent" | "student";

export const MESSAGE_TOPICS = [
  {
    key: "absence",
    label: "Absent from class",
    hint: "When a class is marked and the student wasn't there",
    events: ["attendance.absent"],
    audiences: ["parent"],
  },
  {
    key: "fee_reminders",
    label: "Fee due and overdue",
    hint: "The morning reminders before and after a due date",
    events: ["fees.due_soon", "fees.overdue"],
    audiences: ["parent", "student"],
  },
  {
    key: "fee_receipts",
    label: "Fee received or receipt cancelled",
    hint: "With the receipt number",
    events: ["fees.payment_received", "fees.payment_voided"],
    audiences: ["parent", "student"],
  },
  {
    key: "meetings",
    label: "Parent–teacher meetings",
    hint: "Invitations, reminders to book, the evening before, cancellations, notes",
    events: [
      "ptm.invited",
      "ptm.book_reminder",
      "ptm.booked_for_you",
      "ptm.tomorrow",
      "ptm.cancelled",
      "ptm.notes_shared",
    ],
    audiences: ["parent", "student"],
  },
  {
    key: "leave",
    label: "Leave approved or not",
    hint: "The coordinator's decision",
    events: ["leave.approved", "leave.rejected"],
    audiences: ["parent", "student"],
  },
  {
    key: "family_replies",
    label: "Replies to their messages",
    hint: "When a mentor or the centre answers a parent's message",
    events: ["family.reply"],
    audiences: ["parent"],
  },
  {
    key: "notices",
    label: "Centre notices",
    hint: "Notices the centre sends to students (and their parents)",
    events: ["centre.notice"],
    audiences: ["parent", "student"],
  },
] as const satisfies readonly {
  key: string;
  label: string;
  hint: string;
  events: readonly string[];
  audiences: readonly MessageAudience[];
}[];

export type MessageTopic = (typeof MESSAGE_TOPICS)[number]["key"];

export const MESSAGE_TOPIC_KEYS: MessageTopic[] = MESSAGE_TOPICS.map((t) => t.key);

/** The topic an event belongs to, if it can go by text. */
export function messageTopicOf(eventType: string): MessageTopic | null {
  for (const t of MESSAGE_TOPICS) {
    if ((t.events as readonly string[]).includes(eventType)) return t.key;
  }
  return null;
}

export interface MessagingUsage {
  /** "2026-11" */
  month: string;
  /** Sent (or written to the log when no provider is connected). */
  sent: number;
  failed: number;
  /** Not sent: no phone number, or the monthly limit was reached. */
  skipped: number;
  /** From the licence; null = no limit. */
  limit: number | null;
}

export interface MessagingSettingsView {
  /** The client's plan includes text messages. */
  licensed: boolean;
  channel: TextChannel;
  parentTopics: MessageTopic[];
  studentTopics: MessageTopic[];
  /** The SMS / WhatsApp provider is connected on the server; otherwise messages are only logged. */
  providerReady: { sms: boolean; whatsapp: boolean };
  usage: MessagingUsage;
  /** Parents and students with no mobile number, who can't get texts. */
  withoutPhone: { parents: number; students: number };
}

export interface MessagingSettingsInput {
  channel?: TextChannel;
  parentTopics?: MessageTopic[];
  studentTopics?: MessageTopic[];
}

export type TextMessageStatus = "SENT" | "LOGGED" | "QUEUED" | "FAILED" | "SKIPPED";

export interface TextMessageRow {
  id: string;
  at: string;
  channel: TextChannel;
  status: TextMessageStatus;
  recipient: { id: string; name: string; isParent: boolean; phone: string | null };
  title: string;
  /** Why it failed or was skipped. */
  reason: string | null;
}

export interface TextMessageLog {
  rows: TextMessageRow[];
}
