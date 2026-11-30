/** SMS and WhatsApp formatting (phase 9, ADR-0032). */

/** Longest text we send: two SMS segments' worth, so one alert stays cheap. */
export const TEXT_MAX = 300;

/**
 * A phone number as the provider wants it (E.164). Indian numbers are stored
 * as typed ("+91 98220 41870", "098220 41870", "9822041870"); ten digits
 * mean an Indian mobile. Returns null when it can't be a phone number.
 */
export function toE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const plus = phone.trim().startsWith("+");
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (plus) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return null;
}

/** "VDS: Kavya: Fee overdue. ₹15,000 of NID 2027 is overdue…", trimmed to TEXT_MAX. */
export function textBody(sender: string, title: string, body: string): string {
  const head = sender ? `${sender}: ` : "";
  const text = `${head}${title.replace(/[.\s]+$/, "")}. ${body}`.replace(/\s+/g, " ").trim();
  return text.length <= TEXT_MAX ? text : `${text.slice(0, TEXT_MAX - 1).trimEnd()}…`;
}
