import { DomainError, invariant } from "./errors";
import type { WorkPattern } from "./types";

const ISO_INSTANT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;
const LOCAL_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function instantToEpoch(timestamp: string): number {
  invariant(ISO_INSTANT.test(timestamp), "INVALID_DATE", `Invalid ISO timestamp: ${timestamp}`);
  const value = Date.parse(timestamp);
  invariant(Number.isFinite(value), "INVALID_DATE", `Invalid ISO timestamp: ${timestamp}`);
  return value;
}
export function assertDate(date: string): void {
  invariant(ISO_DATE.test(date), "INVALID_DATE", `Invalid date: ${date}`);
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year!, month! - 1, day!));
  invariant(
    parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month! - 1 &&
      parsed.getUTCDate() === day,
    "INVALID_DATE",
    `Invalid date: ${date}`,
  );
}

export function assertMonth(month: string): void {
  invariant(ISO_MONTH.test(month), "INVALID_DATE", `Invalid month: ${month}`);
  const monthNumber = Number(month.slice(5));
  invariant(monthNumber >= 1 && monthNumber <= 12, "INVALID_DATE", `Invalid month: ${month}`);
}

export function assertLocalTime(time: string): void {
  invariant(LOCAL_TIME.test(time), "INVALID_TIME", `Invalid local time: ${time}`);
}

export function minutesBetween(start: string, end: string): number {
  const startMs = instantToEpoch(start);
  const endMs = instantToEpoch(end);
  invariant(endMs >= startMs, "INVALID_INTERVAL", "End timestamp must not precede start timestamp.");
  return Math.floor((endMs - startMs) / 60_000);
}

export function compareInstants(left: string, right: string): number {
  return instantToEpoch(left) - instantToEpoch(right);
}

function timeToMinutes(time: string): number {
  assertLocalTime(time);
  const [hours, minutes] = time.split(":").map(Number);
  return hours! * 60 + minutes!;
}

function localDateTimeEpoch(
  date: string,
  time: string,
  timezoneOffsetMinutes: number,
): number {
  assertDate(date);
  const [year, month, day] = date.split("-").map(Number);
  const minuteOfDay = timeToMinutes(time);
  return (
    Date.UTC(year!, month! - 1, day!, Math.floor(minuteOfDay / 60), minuteOfDay % 60) -
    timezoneOffsetMinutes * 60_000
  );
}

export function validateWorkPattern(pattern: WorkPattern): void {
  assertLocalTime(pattern.scheduledStartTime);
  assertLocalTime(pattern.scheduledEndTime);
  invariant(
    pattern.scheduledStartTime !== pattern.scheduledEndTime,
    "INVALID_WORK_PATTERN",
    "Scheduled start and end times must differ.",
  );
  invariant(
    Number.isInteger(pattern.prescribedWorkMinutes) && pattern.prescribedWorkMinutes >= 0,
    "INVALID_WORK_PATTERN",
    "Prescribed work minutes must be a non-negative integer.",
  );
  invariant(
    Number.isInteger(pattern.scheduledBreakMinutes) && pattern.scheduledBreakMinutes >= 0,
    "INVALID_WORK_PATTERN",
    "Scheduled break minutes must be a non-negative integer.",
  );
  invariant(
    Number.isInteger(pattern.timezoneOffsetMinutes) &&
      pattern.timezoneOffsetMinutes >= -14 * 60 &&
      pattern.timezoneOffsetMinutes <= 14 * 60,
    "INVALID_WORK_PATTERN",
    "Timezone offset must be an integer between -840 and 840 minutes.",
  );

  const scheduledSpan =
    (timeToMinutes(pattern.scheduledEndTime) - timeToMinutes(pattern.scheduledStartTime) + 1_440) %
    1_440;
  invariant(
    pattern.prescribedWorkMinutes + pattern.scheduledBreakMinutes <= scheduledSpan,
    "INVALID_WORK_PATTERN",
    "Prescribed work and break minutes exceed the scheduled span.",
  );
}

export interface ScheduleWindow {
  readonly startEpoch: number;
  readonly endEpoch: number;
}

export function scheduleWindow(workDate: string, pattern: WorkPattern): ScheduleWindow {
  validateWorkPattern(pattern);
  const startEpoch = localDateTimeEpoch(
    workDate,
    pattern.scheduledStartTime,
    pattern.timezoneOffsetMinutes,
  );
  let endEpoch = localDateTimeEpoch(
    workDate,
    pattern.scheduledEndTime,
    pattern.timezoneOffsetMinutes,
  );
  if (endEpoch <= startEpoch) {
    endEpoch += 24 * 60 * 60_000;
  }
  return { startEpoch, endEpoch };
}

export function positiveMinuteDifference(laterEpoch: number, earlierEpoch: number): number {
  return Math.max(0, Math.floor((laterEpoch - earlierEpoch) / 60_000));
}

export function ensureTimestamp(timestamp: string): void {
  try {
    instantToEpoch(timestamp);
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError("INVALID_DATE", `Invalid ISO timestamp: ${timestamp}`);
  }
}
