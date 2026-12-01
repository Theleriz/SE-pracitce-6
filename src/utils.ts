import type { Booking, Room, CheckResult, DetailedCheckResult, ReasonCode, ValidationResult } from "./types";

export const MINUTES_PER_DAY = 1440;
export const MAX_DURATION = 120;

export function minutesToLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function labelToMinutes(label: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(label);
  if (!match) return NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** "120 minutes (2 hours)": the hours part is derived from MAX_DURATION, so the text cannot drift from the rule. */
function maxDurationLabel(): string {
  const hours = MAX_DURATION / 60;
  if (!Number.isInteger(hours)) return `${MAX_DURATION} minutes`;
  return `${MAX_DURATION} minutes (${hours} ${hours === 1 ? "hour" : "hours"})`;
}

/**
 * Feedback for a request longer than MAX_DURATION (Issue #1, AC6). Text only: the caller keeps
 * its reason code and decision. `minutes` is always a parsed whole number, never raw user text.
 */
export function tooLongMessage(minutes: number): string {
  return `${minutes} minutes is too long: a booking cannot exceed ${maxDurationLabel()}. Shorten it to ${MAX_DURATION} minutes or less.`;
}

export function validateInterval(start: number, end: number, currentTime: number): ValidationResult {
  if (![start, end, currentTime].every(Number.isInteger)) {
    return { ok: false, reason: "Please enter valid times.", code: "INVALID_TIME" };
  }
  if (start < 0 || end > MINUTES_PER_DAY) {
    return { ok: false, reason: "Times must be within 00:00–24:00.", code: "OUT_OF_RANGE" };
  }
  if (start >= end) {
    return { ok: false, reason: "Start time must be before end time.", code: "START_NOT_BEFORE_END" };
  }
  if (start <= currentTime) {
    return {
      ok: false,
      reason: `Start time must be after current time (${minutesToLabel(currentTime)}).`,
      code: "START_NOT_AFTER_NOW",
    };
  }
  if (end - start > MAX_DURATION) {
    return { ok: false, reason: tooLongMessage(end - start), code: "TOO_LONG" };
  }
  return { ok: true, reason: "" };
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  // Touching endpoints are allowed (== not overlap).
  return aStart < bEnd && bStart < aEnd;
}

/**
 * The deterministic rule engine (single source of truth for availability).
 * Returns the decision, the human-readable reasons and one ReasonCode per reason.
 * Practice #11 only added the `codes` output; the rules and their order are unchanged.
 */
export function evaluateAvailability(
  room: Room | null,
  start: number,
  end: number,
  currentTime: number,
  bookings: Booking[],
): DetailedCheckResult {
  if (!room) {
    return { decision: "unavailable", reasons: ["Select a room to check."], codes: ["NO_ROOM"] };
  }

  const reasons: string[] = [];
  const codes: ReasonCode[] = [];
  const fail = (code: ReasonCode, reason: string) => {
    codes.push(code);
    reasons.push(reason);
  };

  const validation = validateInterval(start, end, currentTime);
  if (!validation.ok) {
    fail(validation.code ?? "INVALID_TIME", validation.reason);
  }

  if (room.blocked) {
    fail("ROOM_BLOCKED", `Room "${room.name}" is currently blocked and cannot be booked.`);
  }

  const roomBookings = bookings.filter((b) => b.roomId === room.id);
  if (roomBookings.some((b) => !Number.isInteger(b.start) || !Number.isInteger(b.end) || b.start >= b.end)) {
    fail("INVALID_BOOKING_DATA", "This room has invalid booking data, so availability cannot be confirmed.");
  }

  const conflicts = roomBookings.filter((b) => overlaps(start, end, b.start, b.end));
  if (conflicts.length > 0) {
    const first = conflicts[0];
    fail("OVERLAP", `Overlaps with "${first.title}" (${minutesToLabel(first.start)}–${minutesToLabel(first.end)}).`);
  }

  const decision = reasons.length === 0 ? "available" : "unavailable";
  return { decision, reasons, codes };
}

export function checkAvailability(
  room: Room | null,
  start: number,
  end: number,
  currentTime: number,
  bookings: Booking[],
): CheckResult {
  const { decision, reasons } = evaluateAvailability(room, start, end, currentTime, bookings);
  return { decision, reasons };
}

/** The first failed rule, or "AVAILABLE". This is the `reasonCode` sent to the explainer. */
export function primaryReasonCode(result: DetailedCheckResult): ReasonCode {
  return result.codes[0] ?? "AVAILABLE";
}
