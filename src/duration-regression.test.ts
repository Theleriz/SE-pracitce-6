import { describe, expect, it } from "vitest";
import { CONTRACT_BOOKINGS, DEFAULT_NOW } from "./contract/data";
import { bookingsFingerprint, checkRoom, type RoomCheckInput } from "./contract/roomContract";
import { INITIAL_BOOKINGS, ROOMS } from "./data";
import type { Booking } from "./types";
import { evaluateAvailability } from "./utils";

/**
 * Issue #2 regression tests: lock duration boundaries (0, 120, 121 min) and
 * core booking rules (AC1–AC5) across both rule engines without modifying logic or fixtures.
 */
const NOW_MINUTES = 570; // 09:30 (matches DEFAULT_NOW)
const seminarRoom = ROOMS.find((r) => r.id === "R4")!;
const blockedLab = ROOMS.find((r) => r.id === "R3")!;

function contractInput(overrides: Partial<RoomCheckInput> = {}): RoomCheckInput {
  return {
    startTime: "12:00",
    durationMinutes: "60",
    blocked: false,
    now: DEFAULT_NOW,
    ...overrides,
  };
}

describe("Issue #2 – duration boundary regression (0, 120, 121 min)", () => {
  it("duration 0 is rejected by checkRoom without the >120-minute message", () => {
    const result = checkRoom(contractInput({ durationMinutes: "0" }), CONTRACT_BOOKINGS);
    expect(result.available).toBe(false);
    expect(result.status).toBe("INVALID_INPUT");
    expect(result.reasonCode).toBe("INVALID_DURATION");
    expect(result.message).not.toMatch(/too long|exceed 120/i);
  });

  it("duration 0 is rejected by evaluateAvailability without the >120-minute message", () => {
    const result = evaluateAvailability(seminarRoom, 720, 720, NOW_MINUTES, INITIAL_BOOKINGS);
    expect(result.decision).toBe("unavailable");
    expect(result.codes).toEqual(["START_NOT_BEFORE_END"]);
    expect(result.reasons[0]).not.toMatch(/too long|exceed 120/i);
  });

  it('non-numeric duration "abc" is rejected by checkRoom without the "too long" message', () => {
    const result = checkRoom(contractInput({ durationMinutes: "abc" }), CONTRACT_BOOKINGS);
    expect(result.available).toBe(false);
    expect(result.status).toBe("INVALID_INPUT");
    expect(result.reasonCode).toBe("INVALID_DURATION");
    expect(result.message).not.toMatch(/too long/i);
  });

  it('5-digit duration "10000" is rejected by checkRoom without the "too long" message', () => {
    const result = checkRoom(contractInput({ durationMinutes: "10000" }), CONTRACT_BOOKINGS);
    expect(result.available).toBe(false);
    expect(result.status).toBe("INVALID_INPUT");
    expect(result.reasonCode).toBe("INVALID_DURATION");
    expect(result.message).not.toMatch(/too long/i);
  });

  it("duration 120 (inclusive boundary) is accepted by checkRoom when free", () => {
    const result = checkRoom(contractInput({ startTime: "12:00", durationMinutes: "120" }), CONTRACT_BOOKINGS);
    expect(result.available).toBe(true);
    expect(result.status).toBe("AVAILABLE");
    expect(result.reasonCode).toBe("AVAILABLE");
    expect(result.interval).toEqual({ start: "12:00", end: "14:00" });
  });

  it("duration 120 (inclusive boundary) is accepted by evaluateAvailability when free", () => {
    const result = evaluateAvailability(seminarRoom, 720, 840, NOW_MINUTES, INITIAL_BOOKINGS);
    expect(result.decision).toBe("available");
    expect(result.codes).toEqual([]);
    expect(result.reasons).toEqual([]);
  });

  it("duration 121 is rejected by checkRoom and explains the 121 vs 120 minute limit", () => {
    const result = checkRoom(contractInput({ startTime: "12:00", durationMinutes: "121" }), CONTRACT_BOOKINGS);
    expect(result.available).toBe(false);
    expect(result.status).toBe("INVALID_INPUT");
    expect(result.reasonCode).toBe("INVALID_DURATION");
    expect(result.message).toMatch(/121 minutes/i);
    expect(result.message).toMatch(/120 minutes/i);
  });

  it("duration 121 is rejected by evaluateAvailability and explains the 121 vs 120 minute limit", () => {
    const result = evaluateAvailability(seminarRoom, 720, 841, NOW_MINUTES, INITIAL_BOOKINGS);
    expect(result.decision).toBe("unavailable");
    expect(result.codes).toEqual(["TOO_LONG"]);
    expect(result.reasons[0]).toMatch(/121 minutes/i);
    expect(result.reasons[0]).toMatch(/120 minutes/i);
  });
});

describe("Issue #2 – AC3/AC4/AC5 rules preserved across both rule engines", () => {
  it("AC3: overlapping booking is unavailable in checkRoom and evaluateAvailability", () => {
    // 11:00–12:00 overlaps Thesis Defense (10:00–11:30)
    const contractRes = checkRoom(contractInput({ startTime: "11:00", durationMinutes: "60" }), CONTRACT_BOOKINGS);
    expect(contractRes.available).toBe(false);
    expect(contractRes.status).toBe("UNAVAILABLE");
    expect(contractRes.reasonCode).toBe("OVERLAP");
    expect(contractRes.conflictId).toBe("B2");

    // 11:00–12:00 (660–720) overlaps R4 B4 Thesis Defense (600–690)
    const fullRes = evaluateAvailability(seminarRoom, 660, 720, NOW_MINUTES, INITIAL_BOOKINGS);
    expect(fullRes.decision).toBe("unavailable");
    expect(fullRes.codes).toEqual(["OVERLAP"]);
    expect(fullRes.reasons[0]).toMatch(/Thesis Defense/);
  });

  it("AC4: blocked room is unavailable in checkRoom and evaluateAvailability", () => {
    const contractRes = checkRoom(contractInput({ blocked: true }), CONTRACT_BOOKINGS);
    expect(contractRes.available).toBe(false);
    expect(contractRes.status).toBe("UNAVAILABLE");
    expect(contractRes.reasonCode).toBe("ROOM_BLOCKED");

    const fullRes = evaluateAvailability(blockedLab, 720, 780, NOW_MINUTES, INITIAL_BOOKINGS);
    expect(fullRes.decision).toBe("unavailable");
    expect(fullRes.codes).toEqual(["ROOM_BLOCKED"]);
  });

  it("AC3: adjacent intervals (touching endpoints) are allowed in both engines", () => {
    // Starts right when B2/B4 ends (11:30) and ends right when B3/B5 starts (15:00)
    const afterContract = checkRoom(contractInput({ startTime: "11:30", durationMinutes: "60" }), CONTRACT_BOOKINGS);
    const beforeContract = checkRoom(contractInput({ startTime: "14:00", durationMinutes: "60" }), CONTRACT_BOOKINGS);
    expect(afterContract.available).toBe(true);
    expect(afterContract.reasonCode).toBe("AVAILABLE");
    expect(beforeContract.available).toBe(true);
    expect(beforeContract.reasonCode).toBe("AVAILABLE");

    const afterFull = evaluateAvailability(seminarRoom, 690, 750, NOW_MINUTES, INITIAL_BOOKINGS);
    const beforeFull = evaluateAvailability(seminarRoom, 840, 900, NOW_MINUTES, INITIAL_BOOKINGS);
    expect(afterFull.decision).toBe("available");
    expect(afterFull.codes).toEqual([]);
    expect(beforeFull.decision).toBe("available");
    expect(beforeFull.codes).toEqual([]);
  });

  it("AC5: existing booking lists remain unchanged across all checks", () => {
    const contractBefore = JSON.stringify(CONTRACT_BOOKINGS);
    const fingerprintBefore = bookingsFingerprint(CONTRACT_BOOKINGS);

    const frozenBookings: Booking[] = structuredClone(INITIAL_BOOKINGS);
    Object.freeze(frozenBookings);
    frozenBookings.forEach((b) => Object.freeze(b));
    const fullBefore = structuredClone(INITIAL_BOOKINGS);

    const contractInputs: RoomCheckInput[] = [
      contractInput({ durationMinutes: "0" }),
      contractInput({ durationMinutes: "120" }),
      contractInput({ durationMinutes: "121" }),
      contractInput({ startTime: "11:00", durationMinutes: "60" }),
      contractInput({ blocked: true }),
      contractInput({ startTime: "11:30", durationMinutes: "60" }),
    ];
    for (const input of contractInputs) {
      checkRoom(input, CONTRACT_BOOKINGS);
    }

    evaluateAvailability(seminarRoom, 720, 720, NOW_MINUTES, frozenBookings);
    evaluateAvailability(seminarRoom, 720, 840, NOW_MINUTES, frozenBookings);
    evaluateAvailability(seminarRoom, 720, 841, NOW_MINUTES, frozenBookings);
    evaluateAvailability(seminarRoom, 660, 720, NOW_MINUTES, frozenBookings);
    evaluateAvailability(blockedLab, 720, 780, NOW_MINUTES, frozenBookings);
    evaluateAvailability(seminarRoom, 690, 750, NOW_MINUTES, frozenBookings);

    expect(Object.isFrozen(CONTRACT_BOOKINGS)).toBe(true);
    expect(JSON.stringify(CONTRACT_BOOKINGS)).toBe(contractBefore);
    expect(bookingsFingerprint(CONTRACT_BOOKINGS)).toBe(fingerprintBefore);
    expect(INITIAL_BOOKINGS).toEqual(fullBefore);
    expect(frozenBookings).toEqual(fullBefore);
  });
});
