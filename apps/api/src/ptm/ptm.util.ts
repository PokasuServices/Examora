import { BadRequestException } from "@nestjs/common";

const IST = 330 * 60_000;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const todayIndia = () => new Date(Date.now() + IST).toISOString().slice(0, 10);
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const dateOnly = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
export const addDaysIso = (iso: string, n: number) =>
  isoDate(new Date(dateOnly(iso).getTime() + n * 86_400_000));

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return h * 60 + m;
};

/** A day and an India time as a real moment. */
export const momentOf = (dayIso: string, hhmm: string) =>
  new Date(dateOnly(dayIso).getTime() + minutes(hhmm) * 60_000 - IST);

/** A moment as "16:15" in India. */
export const istTime = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(11, 16);

export function checkHours(start: string, end: string, slotMinutes: number) {
  if (!TIME.test(start) || !TIME.test(end)) throw new BadRequestException("Times look like 16:00");
  if (![5, 10, 15, 20, 30, 45, 60].includes(slotMinutes))
    throw new BadRequestException("Slots are 5, 10, 15, 20, 30, 45 or 60 minutes");
  const span = minutes(end) - minutes(start);
  if (span < slotMinutes) throw new BadRequestException("The meeting ends before its first slot");
  if (span / slotMinutes > 48) throw new BadRequestException("At most 48 slots per person");
}

/** The slots between two times on a day, `slotMinutes` each. */
export function slotTimes(dayIso: string, start: string, end: string, slotMinutes: number) {
  const out: { startsAt: Date; endsAt: Date }[] = [];
  for (let m = minutes(start); m + slotMinutes <= minutes(end); m += slotMinutes) {
    const startsAt = new Date(dateOnly(dayIso).getTime() + m * 60_000 - IST);
    out.push({ startsAt, endsAt: new Date(startsAt.getTime() + slotMinutes * 60_000) });
  }
  return out;
}

/** "Sat, 5 Dec" */
export const dayLabel = (d: Date | string) =>
  (typeof d === "string" ? dateOnly(d) : d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
