import { DomainError, invariant } from "./errors";
import {
  assertDate,
  compareInstants,
  ensureTimestamp,
  instantToEpoch,
  positiveMinuteDifference,
  scheduleWindow,
} from "./time";
import type {
  AttendanceCalculation,
  AttendanceIssue,
  AttendancePunch,
  AttendanceRecord,
  AttendanceSnapshot,
  BreakInterval,
  PunchSource,
  PunchType,
  WorkPattern,
} from "./types";

interface BasePunchCommand {
  readonly punchId: string;
  readonly userId: string;
  readonly timestamp: string;
  readonly source?: PunchSource;
}

export interface ClockInCommand extends BasePunchCommand {
  readonly type: "clock_in";
  readonly recordId: string;
  readonly workDate: string;
}

export interface ClockOutCommand extends BasePunchCommand {
  readonly type: "clock_out";
}

export interface BreakStartCommand extends BasePunchCommand {
  readonly type: "break_start";
  readonly breakId: string;
}

export interface BreakEndCommand extends BasePunchCommand {
  readonly type: "break_end";
}

export type PunchCommand =
  | ClockInCommand
  | ClockOutCommand
  | BreakStartCommand
  | BreakEndCommand;

function punchFrom(command: PunchCommand): AttendancePunch {
  return {
    id: command.punchId,
    userId: command.userId,
    type: command.type,
    timestamp: command.timestamp,
    source: command.source ?? "web",
  };
}

function openBreak(record: AttendanceRecord): BreakInterval | undefined {
  return record.breaks.find((interval) => interval.endedAt === null);
}

function latestTimestamp(record: AttendanceRecord): string {
  const timestamps = [
    record.clockInAt,
    ...(record.clockOutAt ? [record.clockOutAt] : []),
    ...record.breaks.flatMap((interval) =>
      interval.endedAt ? [interval.startedAt, interval.endedAt] : [interval.startedAt],
    ),
    ...record.punches.map((punch) => punch.timestamp),
  ];
  return timestamps.reduce((latest, value) =>
    compareInstants(value, latest) > 0 ? value : latest,
  );
}

function assertPunchCanBeAppended(record: AttendanceRecord, command: PunchCommand): void {
  invariant(record.userId === command.userId, "FORBIDDEN", "A user cannot punch another user's record.");
  invariant(
    !record.punches.some((punch) => punch.id === command.punchId),
    "DUPLICATE_PUNCH",
    `Punch ID ${command.punchId} already exists.`,
  );
  invariant(
    compareInstants(command.timestamp, latestTimestamp(record)) >= 0,
    "OUT_OF_ORDER_PUNCH",
    "A punch cannot precede the latest recorded event.",
  );
}

/**
 * Pure punch state machine. The first `clock_in` accepts a null record; every
 * subsequent command returns a new immutable record.
 */
export function applyPunch(
  record: AttendanceRecord | null,
  command: PunchCommand,
): AttendanceRecord {
  ensureTimestamp(command.timestamp);

  if (command.type === "clock_in") {
    if (record !== null) {
      throw new DomainError("DUPLICATE_PUNCH", "This attendance record is already clocked in.");
    }
    assertDate(command.workDate);
    const punch = punchFrom(command);
    return {
      id: command.recordId,
      userId: command.userId,
      workDate: command.workDate,
      clockInAt: command.timestamp,
      clockOutAt: null,
      breaks: [],
      punches: [punch],
      workflowStatus: "working",
      dayStatus: "normal",
    };
  }

  if (record === null) {
    throw new DomainError("MISSING_ATTENDANCE_RECORD", "Clock in before recording another punch.");
  }
  assertPunchCanBeAppended(record, command);

  if (record.clockOutAt !== null) {
    if (command.type === "clock_out") {
      throw new DomainError("DUPLICATE_PUNCH", "This attendance record is already clocked out.");
    }
    throw new DomainError("INVALID_TRANSITION", "A completed attendance record cannot be punched.");
  }

  const punch = punchFrom(command);
  if (command.type === "clock_out") {
    invariant(!openBreak(record), "OPEN_BREAK", "End the active break before clocking out.");
    invariant(
      compareInstants(command.timestamp, record.clockInAt) > 0,
      "INVALID_INTERVAL",
      "Clock-out must be later than clock-in.",
    );
    return {
      ...record,
      clockOutAt: command.timestamp,
      punches: [...record.punches, punch],
      workflowStatus: "completed",
    };
  }

  if (command.type === "break_start") {
    invariant(!openBreak(record), "OPEN_BREAK", "A break is already active.");
    invariant(
      !record.breaks.some((interval) => interval.id === command.breakId),
      "DUPLICATE_PUNCH",
      `Break ID ${command.breakId} already exists.`,
    );
    return {
      ...record,
      breaks: [
        ...record.breaks,
        { id: command.breakId, startedAt: command.timestamp, endedAt: null },
      ],
      punches: [...record.punches, punch],
      workflowStatus: "on_break",
    };
  }

  const activeBreak = openBreak(record);
  invariant(activeBreak, "NO_OPEN_BREAK", "There is no active break to end.");
  invariant(
    compareInstants(command.timestamp, activeBreak.startedAt) > 0,
    "INVALID_INTERVAL",
    "Break end must be later than break start.",
  );
  return {
    ...record,
    breaks: record.breaks.map((interval) =>
      interval.id === activeBreak.id
        ? { ...interval, endedAt: command.timestamp }
        : interval,
    ),
    punches: [...record.punches, punch],
    workflowStatus: "working",
  };
}

export function clockIn(command: Omit<ClockInCommand, "type">): AttendanceRecord {
  return applyPunch(null, { ...command, type: "clock_in" });
}

export function clockOut(
  record: AttendanceRecord,
  command: Omit<ClockOutCommand, "type">,
): AttendanceRecord {
  return applyPunch(record, { ...command, type: "clock_out" });
}

export function startBreak(
  record: AttendanceRecord,
  command: Omit<BreakStartCommand, "type">,
): AttendanceRecord {
  return applyPunch(record, { ...command, type: "break_start" });
}

export function endBreak(
  record: AttendanceRecord,
  command: Omit<BreakEndCommand, "type">,
): AttendanceRecord {
  return applyPunch(record, { ...command, type: "break_end" });
}

interface EpochInterval {
  readonly start: number;
  readonly end: number;
}

function mergedBreakMinutes(
  breaks: readonly BreakInterval[],
  shiftStart: number,
  shiftEnd: number,
): number {
  const completed = breaks
    .filter((interval): interval is BreakInterval & { endedAt: string } => interval.endedAt !== null)
    .map((interval): EpochInterval => {
      const rawStart = instantToEpoch(interval.startedAt);
      const rawEnd = instantToEpoch(interval.endedAt);
      invariant(rawEnd >= rawStart, "INVALID_INTERVAL", "Break end must not precede break start.");
      return {
        start: Math.max(rawStart, shiftStart),
        end: Math.min(rawEnd, shiftEnd),
      };
    })
    .filter((interval) => interval.end > interval.start)
    .sort((left, right) => left.start - right.start);

  const merged: EpochInterval[] = [];
  for (const interval of completed) {
    const previous = merged.at(-1);
    if (!previous || interval.start > previous.end) {
      merged.push(interval);
    } else {
      merged[merged.length - 1] = {
        start: previous.start,
        end: Math.max(previous.end, interval.end),
      };
    }
  }

  return merged.reduce(
    (total, interval) => total + Math.floor((interval.end - interval.start) / 60_000),
    0,
  );
}

/**
 * Calculates minute values without rounding up. An unfinished shift or break
 * intentionally yields null worked/overtime values so the UI cannot present an
 * overestimated result as final.
 */
export function calculateAttendance(
  record: AttendanceRecord,
  pattern: WorkPattern,
): AttendanceCalculation {
  assertDate(record.workDate);
  const clockInEpoch = instantToEpoch(record.clockInAt);
  const clockOutEpoch = record.clockOutAt ? instantToEpoch(record.clockOutAt) : null;
  if (clockOutEpoch !== null) {
    invariant(
      clockOutEpoch >= clockInEpoch,
      "INVALID_INTERVAL",
      "Clock-out must not precede clock-in.",
    );
  }

  const window = scheduleWindow(record.workDate, pattern);
  const incompleteBreakCount = record.breaks.filter((interval) => interval.endedAt === null).length;
  const spanMinutes =
    clockOutEpoch === null ? null : Math.floor((clockOutEpoch - clockInEpoch) / 60_000);
  const breakMinutes =
    clockOutEpoch === null
      ? 0
      : mergedBreakMinutes(record.breaks, clockInEpoch, clockOutEpoch);
  const isComplete = clockOutEpoch !== null && incompleteBreakCount === 0;
  const workedMinutes = isComplete && spanMinutes !== null
    ? Math.max(0, spanMinutes - breakMinutes)
    : null;

  return {
    isComplete,
    spanMinutes,
    breakMinutes,
    workedMinutes,
    prescribedMinutes: pattern.prescribedWorkMinutes,
    overtimeCandidateMinutes:
      workedMinutes === null
        ? null
        : Math.max(0, workedMinutes - pattern.prescribedWorkMinutes),
    lateCandidateMinutes: positiveMinuteDifference(clockInEpoch, window.startEpoch),
    earlyLeaveCandidateMinutes:
      clockOutEpoch === null ? null : positiveMinuteDifference(window.endEpoch, clockOutEpoch),
    incompleteBreakCount,
  };
}

export interface AttendanceLike {
  readonly clockInAt: string | null;
  readonly clockOutAt: string | null;
  readonly breaks: readonly BreakInterval[];
}

/** Detects omissions and malformed imported records without mutating them. */
export function detectAttendanceIssues(
  record: AttendanceLike | null | undefined,
): AttendanceIssue[] {
  if (!record || !record.clockInAt) {
    return [
      {
        code: "missing_clock_in",
        message: "出勤打刻がありません。",
        severity: "error",
      },
    ];
  }

  const issues: AttendanceIssue[] = [];
  const shiftStart = instantToEpoch(record.clockInAt);
  const shiftEnd = record.clockOutAt ? instantToEpoch(record.clockOutAt) : null;
  if (shiftEnd === null) {
    issues.push({
      code: "missing_clock_out",
      message: "出勤済みですが退勤打刻がありません。",
      severity: "error",
    });
  }

  const completedIntervals: Array<EpochInterval & { id: string }> = [];
  for (const interval of record.breaks) {
    const start = instantToEpoch(interval.startedAt);
    if (interval.endedAt === null) {
      issues.push({
        code: "missing_break_end",
        message: "休憩開始済みですが休憩終了打刻がありません。",
        severity: "error",
        breakId: interval.id,
      });
      continue;
    }
    const end = instantToEpoch(interval.endedAt);
    if (end < start) {
      issues.push({
        code: "invalid_break_interval",
        message: "休憩終了が休憩開始より前です。",
        severity: "error",
        breakId: interval.id,
      });
      continue;
    }
    if (start < shiftStart || (shiftEnd !== null && end > shiftEnd)) {
      issues.push({
        code: "break_outside_shift",
        message: "休憩時刻が出退勤の範囲外です。",
        severity: "warning",
        breakId: interval.id,
      });
    }
    completedIntervals.push({ id: interval.id, start, end });
  }

  completedIntervals.sort((left, right) => left.start - right.start);
  for (let index = 1; index < completedIntervals.length; index += 1) {
    const previous = completedIntervals[index - 1]!;
    const current = completedIntervals[index]!;
    if (current.start < previous.end) {
      issues.push({
        code: "overlapping_breaks",
        message: "休憩時間が重複しています。",
        severity: "error",
        breakId: current.id,
      });
    }
  }
  return issues;
}

export function attendanceSnapshot(record: AttendanceRecord): AttendanceSnapshot {
  return {
    clockInAt: record.clockInAt,
    clockOutAt: record.clockOutAt,
    breaks: record.breaks.map((interval) => ({ ...interval })),
  };
}

export function deriveWorkflowStatus(snapshot: AttendanceSnapshot): AttendanceRecord["workflowStatus"] {
  if (snapshot.clockOutAt !== null) return "completed";
  if (snapshot.breaks.some((interval) => interval.endedAt === null)) return "on_break";
  return "working";
}

export function isPunchType(value: string): value is PunchType {
  return value === "clock_in" || value === "clock_out" || value === "break_start" || value === "break_end";
}
