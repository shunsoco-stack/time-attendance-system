import { describe, expect, it } from "vitest";
import {
  DomainError,
  applyPunch,
  calculateAttendance,
  clockIn,
  clockOut,
  detectAttendanceIssues,
  endBreak,
  startBreak,
  type AttendanceRecord,
  type WorkPattern,
} from "./index";

const normalPattern: WorkPattern = {
  id: "pattern-normal",
  name: "通常勤務",
  scheduledStartTime: "09:00",
  scheduledEndTime: "18:00",
  prescribedWorkMinutes: 480,
  scheduledBreakMinutes: 60,
  timezoneOffsetMinutes: 540,
};

function start(timestamp = "2026-08-13T09:00:00+09:00"): AttendanceRecord {
  return clockIn({
    recordId: "attendance-1",
    punchId: "punch-in",
    userId: "employee-1",
    workDate: "2026-08-13",
    timestamp,
  });
}

describe("attendance punch state machine", () => {
  it("records clock-in fields and prevents duplicate clock-in", () => {
    const record = start();
    expect(record).toMatchObject({
      userId: "employee-1",
      workDate: "2026-08-13",
      clockInAt: "2026-08-13T09:00:00+09:00",
      clockOutAt: null,
      workflowStatus: "working",
    });
    expect(record.punches[0]).toMatchObject({ type: "clock_in", userId: "employee-1" });

    expect(() =>
      applyPunch(record, {
        type: "clock_in",
        recordId: "attendance-1",
        punchId: "punch-in-2",
        userId: "employee-1",
        workDate: "2026-08-13",
        timestamp: "2026-08-13T09:01:00+09:00",
      }),
    ).toThrowError(expect.objectContaining({ code: "DUPLICATE_PUNCH" }));
  });

  it("requires clock-in before another punch and protects ownership", () => {
    expect(() =>
      applyPunch(null, {
        type: "clock_out",
        punchId: "out",
        userId: "employee-1",
        timestamp: "2026-08-13T18:00:00+09:00",
      }),
    ).toThrowError(expect.objectContaining({ code: "MISSING_ATTENDANCE_RECORD" }));

    expect(() =>
      clockOut(start(), {
        punchId: "out",
        userId: "employee-2",
        timestamp: "2026-08-13T18:00:00+09:00",
      }),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));
  });

  it("supports multiple breaks and prevents invalid break transitions", () => {
    let record = start();
    record = startBreak(record, {
      breakId: "break-1",
      punchId: "break-start-1",
      userId: record.userId,
      timestamp: "2026-08-13T12:00:00+09:00",
    });
    expect(record.workflowStatus).toBe("on_break");

    expect(() =>
      startBreak(record, {
        breakId: "break-duplicate",
        punchId: "break-start-duplicate",
        userId: record.userId,
        timestamp: "2026-08-13T12:01:00+09:00",
      }),
    ).toThrowError(expect.objectContaining({ code: "OPEN_BREAK" }));
    expect(() =>
      clockOut(record, {
        punchId: "out-during-break",
        userId: record.userId,
        timestamp: "2026-08-13T12:30:00+09:00",
      }),
    ).toThrowError(expect.objectContaining({ code: "OPEN_BREAK" }));

    record = endBreak(record, {
      punchId: "break-end-1",
      userId: record.userId,
      timestamp: "2026-08-13T12:30:00+09:00",
    });
    record = startBreak(record, {
      breakId: "break-2",
      punchId: "break-start-2",
      userId: record.userId,
      timestamp: "2026-08-13T15:00:00+09:00",
    });
    record = endBreak(record, {
      punchId: "break-end-2",
      userId: record.userId,
      timestamp: "2026-08-13T15:15:00+09:00",
    });
    record = clockOut(record, {
      punchId: "punch-out",
      userId: record.userId,
      timestamp: "2026-08-13T18:00:00+09:00",
    });

    expect(record.breaks).toHaveLength(2);
    expect(record.workflowStatus).toBe("completed");
    expect(record.punches.map((punch) => punch.type)).toEqual([
      "clock_in",
      "break_start",
      "break_end",
      "break_start",
      "break_end",
      "clock_out",
    ]);
  });

  it("rejects out-of-order punches and duplicate punch IDs", () => {
    const record = start();
    expect(() =>
      startBreak(record, {
        breakId: "break-1",
        punchId: "punch-in",
        userId: record.userId,
        timestamp: "2026-08-13T12:00:00+09:00",
      }),
    ).toThrowError(expect.objectContaining({ code: "DUPLICATE_PUNCH" }));
    expect(() =>
      startBreak(record, {
        breakId: "break-1",
        punchId: "break-start",
        userId: record.userId,
        timestamp: "2026-08-13T08:59:00+09:00",
      }),
    ).toThrowError(expect.objectContaining({ code: "OUT_OF_ORDER_PUNCH" }));
  });
});
describe("deterministic attendance calculations", () => {
  it("calculates span - multiple breaks and overtime candidate in minutes", () => {
    let record = start();
    record = startBreak(record, {
      breakId: "break-1",
      punchId: "break-start-1",
      userId: record.userId,
      timestamp: "2026-08-13T12:00:00+09:00",
    });
    record = endBreak(record, {
      punchId: "break-end-1",
      userId: record.userId,
      timestamp: "2026-08-13T12:30:00+09:00",
    });
    record = startBreak(record, {
      breakId: "break-2",
      punchId: "break-start-2",
      userId: record.userId,
      timestamp: "2026-08-13T15:00:00+09:00",
    });
    record = endBreak(record, {
      punchId: "break-end-2",
      userId: record.userId,
      timestamp: "2026-08-13T15:15:00+09:00",
    });
    record = clockOut(record, {
      punchId: "out",
      userId: record.userId,
      timestamp: "2026-08-13T18:00:00+09:00",
    });

    expect(calculateAttendance(record, normalPattern)).toEqual({
      isComplete: true,
      spanMinutes: 540,
      breakMinutes: 45,
      workedMinutes: 495,
      prescribedMinutes: 480,
      overtimeCandidateMinutes: 15,
      lateCandidateMinutes: 0,
      earlyLeaveCandidateMinutes: 0,
      incompleteBreakCount: 0,
    });
  });

  it("calculates an overnight shift without host-timezone dependence", () => {
    const overnightPattern: WorkPattern = {
      ...normalPattern,
      id: "pattern-overnight",
      scheduledStartTime: "22:00",
      scheduledEndTime: "06:00",
      prescribedWorkMinutes: 450,
      scheduledBreakMinutes: 30,
    };
    let record = start("2026-08-13T22:00:00+09:00");
    record = startBreak(record, {
      breakId: "overnight-break",
      punchId: "break-start",
      userId: record.userId,
      timestamp: "2026-08-14T02:00:00+09:00",
    });
    record = endBreak(record, {
      punchId: "break-end",
      userId: record.userId,
      timestamp: "2026-08-14T02:30:00+09:00",
    });
    record = clockOut(record, {
      punchId: "out",
      userId: record.userId,
      timestamp: "2026-08-14T06:00:00+09:00",
    });

    expect(calculateAttendance(record, overnightPattern)).toMatchObject({
      spanMinutes: 480,
      breakMinutes: 30,
      workedMinutes: 450,
      overtimeCandidateMinutes: 0,
      lateCandidateMinutes: 0,
      earlyLeaveCandidateMinutes: 0,
    });
  });

  it("reports late and early-leave candidates against the work pattern", () => {
    const record = clockOut(start("2026-08-13T09:12:00+09:00"), {
      punchId: "out",
      userId: "employee-1",
      timestamp: "2026-08-13T17:45:00+09:00",
    });
    expect(calculateAttendance(record, normalPattern)).toMatchObject({
      lateCandidateMinutes: 12,
      earlyLeaveCandidateMinutes: 15,
    });
  });

  it("does not finalize worked time for an unfinished shift or break", () => {
    const working = start();
    expect(calculateAttendance(working, normalPattern)).toMatchObject({
      isComplete: false,
      workedMinutes: null,
      overtimeCandidateMinutes: null,
    });
    const onBreak = startBreak(working, {
      breakId: "open-break",
      punchId: "break-start",
      userId: working.userId,
      timestamp: "2026-08-13T12:00:00+09:00",
    });
    expect(calculateAttendance(onBreak, normalPattern)).toMatchObject({
      isComplete: false,
      incompleteBreakCount: 1,
      workedMinutes: null,
    });
  });
});

describe("missing-punch detection", () => {
  it("detects missing clock-in, clock-out and break end", () => {
    expect(detectAttendanceIssues(null).map((issue) => issue.code)).toEqual([
      "missing_clock_in",
    ]);
    expect(detectAttendanceIssues(start()).map((issue) => issue.code)).toEqual([
      "missing_clock_out",
    ]);
    const onBreak = startBreak(start(), {
      breakId: "break-open",
      punchId: "break-start",
      userId: "employee-1",
      timestamp: "2026-08-13T12:00:00+09:00",
    });
    expect(detectAttendanceIssues(onBreak).map((issue) => issue.code)).toEqual([
      "missing_clock_out",
      "missing_break_end",
    ]);
  });

  it("detects overlapping and out-of-shift imported breaks", () => {
    const issues = detectAttendanceIssues({
      clockInAt: "2026-08-13T09:00:00+09:00",
      clockOutAt: "2026-08-13T18:00:00+09:00",
      breaks: [
        {
          id: "outside",
          startedAt: "2026-08-13T08:50:00+09:00",
          endedAt: "2026-08-13T09:10:00+09:00",
        },
        {
          id: "overlap",
          startedAt: "2026-08-13T09:00:00+09:00",
          endedAt: "2026-08-13T09:20:00+09:00",
        },
      ],
    });
    expect(issues.map((issue) => issue.code)).toEqual([
      "break_outside_shift",
      "overlapping_breaks",
    ]);
  });

  it("uses typed domain errors", () => {
    try {
      clockOut(start(), {
        punchId: "out",
        userId: "employee-1",
        timestamp: "not-a-date",
      });
      throw new Error("Expected the operation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe("INVALID_DATE");
    }
  });
});
