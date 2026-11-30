import { MESSAGE_TOPICS, messageTopicOf } from "@examora/types";
import { TEXT_MAX, textBody, toE164 } from "../notifications/text-format";
import { monthStartIndia } from "../notifications/text-message-policy.service";
import { cleanTopics, textStatusOf } from "./messaging.service";

describe("toE164", () => {
  it("reads Indian numbers however they were typed", () => {
    expect(toE164("+91 98220 41870")).toBe("+919822041870");
    expect(toE164("98220 41870")).toBe("+919822041870");
    expect(toE164("098220-41870")).toBe("+919822041870");
    expect(toE164("919822041870")).toBe("+919822041870");
    expect(toE164("+44 20 7946 0958")).toBe("+442079460958");
  });

  it("refuses what can't be a phone number", () => {
    expect(toE164(null)).toBeNull();
    expect(toE164("")).toBeNull();
    expect(toE164("12345")).toBeNull();
    expect(toE164("not a number")).toBeNull();
  });
});

describe("textBody", () => {
  it("starts with the sender and joins title and body", () => {
    expect(textBody("VDS", "Kavya: Fee overdue", "₹15,000 is overdue.")).toBe(
      "VDS: Kavya: Fee overdue. ₹15,000 is overdue.",
    );
  });

  it("keeps a text short", () => {
    const t = textBody("VDS", "Notice", "word ".repeat(200));
    expect(t.length).toBe(TEXT_MAX);
    expect(t.endsWith("…")).toBe(true);
  });
});

describe("topics", () => {
  it("maps every event to one topic", () => {
    const events = MESSAGE_TOPICS.flatMap((t) => t.events as readonly string[]);
    expect(new Set(events).size).toBe(events.length);
    expect(messageTopicOf("attendance.absent")).toBe("absence");
    expect(messageTopicOf("ptm.tomorrow")).toBe("meetings");
    expect(messageTopicOf("timetable.cover")).toBeNull();
  });

  it("keeps only topics offered to the audience, in catalogue order", () => {
    expect(cleanTopics("student", ["leave", "absence", "fee_reminders", "nope"])).toEqual([
      "fee_reminders",
      "leave",
    ]);
    expect(cleanTopics("parent", ["absence"])).toEqual(["absence"]);
  });
});

describe("textStatusOf", () => {
  it("tells sent, logged, queued, failed and skipped apart", () => {
    expect(textStatusOf({ status: "DELIVERED", providerMessageId: "SM123" })).toBe("SENT");
    expect(textStatusOf({ status: "DELIVERED", providerMessageId: "stub-1" })).toBe("LOGGED");
    expect(textStatusOf({ status: "RETRIED", providerMessageId: null })).toBe("QUEUED");
    expect(textStatusOf({ status: "FAILED", providerMessageId: null })).toBe("FAILED");
    expect(textStatusOf({ status: "SUPPRESSED", providerMessageId: null })).toBe("SKIPPED");
  });
});

describe("monthStartIndia", () => {
  it("is midnight on the 1st in India", () => {
    // 30 Nov 20:00 UTC is already 1 Dec in India.
    expect(monthStartIndia(new Date("2026-11-30T20:00:00Z")).toISOString()).toBe(
      "2026-11-30T18:30:00.000Z",
    );
    expect(monthStartIndia(new Date("2026-11-15T06:00:00Z")).toISOString()).toBe(
      "2026-10-31T18:30:00.000Z",
    );
  });
});
