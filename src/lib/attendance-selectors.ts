import { calculateAttendance, detectAttendanceIssues } from "@/domain";
import type {
  AttendanceCalculation,
  AttendanceDayStatus,
  AttendanceIssue,
  AttendanceRecord,
  LeaveType,
  MonthlyClosingStatus,
  RequestStatus,
  User,
  WorkPattern,
} from "@/domain/types";
import type { DemoState } from "./demo-data";

export interface AttendanceSummary {
  workDays: number;
  workedMinutes: number;
  overtimeMinutes: number;
  breakMinutes: number;
  missingCount: number;
  leaveDays: number;
  lateCount: number;
  earlyLeaveCount: number;
}

export function patternForUser(state: DemoState, user: User): WorkPattern {
  return state.workPatterns.find((item) => item.id === user.workPatternId) ?? state.workPatterns[0]!;
}

export function calculateRecord(state: DemoState, record: AttendanceRecord): AttendanceCalculation {
  const user = state.users.find((item) => item.id === record.userId);
  if (!user) throw new Error("勤怠に紐づく従業員が見つかりません。");
  return calculateAttendance(record, record.workPatternSnapshot ?? patternForUser(state, user));
}

export function issuesForRecord(record: AttendanceRecord): readonly AttendanceIssue[] {
  return detectAttendanceIssues(record);
}

export function leaveDaysInMonth(start: string, end: string, month: string, type: LeaveType): number {
  const monthStart = `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const monthEnd = new Date(Date.UTC(year!, monthNumber!, 0)).toISOString().slice(0, 10);
  const clippedStart = start > monthStart ? start : monthStart;
  const clippedEnd = end < monthEnd ? end : monthEnd;
  if (clippedStart > clippedEnd) return 0;
  const cursor = new Date(`${clippedStart}T00:00:00Z`);
  const last = new Date(`${clippedEnd}T00:00:00Z`);
  let weekdays = 0;
  while (cursor <= last) {
    if (cursor.getUTCDay() !== 0 && cursor.getUTCDay() !== 6) weekdays += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return type === "half_day" ? weekdays * 0.5 : weekdays;
}

export function summarizeUserMonth(state: DemoState, userId: string, month: string): AttendanceSummary {
  const records = state.attendanceRecords.filter((item) => item.userId === userId && item.workDate.startsWith(month));
  const calculations = records.map((record) => ({ record, calculation: calculateRecord(state, record), issues: issuesForRecord(record) }));
  const leaveDays = state.leaveRequests
    .filter((item) => item.userId === userId && item.status === "approved")
    .reduce((total, request) => total + leaveDaysInMonth(request.startDate, request.endDate, month, request.type), 0);
  return calculations.reduce<AttendanceSummary>((summary, item) => ({
    workDays: summary.workDays + (item.calculation.isComplete ? 1 : 0),
    workedMinutes: summary.workedMinutes + (item.calculation.workedMinutes ?? 0),
    overtimeMinutes: summary.overtimeMinutes + (item.calculation.overtimeCandidateMinutes ?? 0),
    breakMinutes: summary.breakMinutes + item.calculation.breakMinutes,
    missingCount: summary.missingCount + (item.record.dayStatus === "missing_punch" || item.issues.length > 0 ? 1 : 0),
    leaveDays: summary.leaveDays,
    lateCount: summary.lateCount + ((item.calculation.lateCandidateMinutes ?? 0) > 0 ? 1 : 0),
    earlyLeaveCount: summary.earlyLeaveCount + ((item.calculation.earlyLeaveCandidateMinutes ?? 0) > 0 ? 1 : 0),
  }), { workDays: 0, workedMinutes: 0, overtimeMinutes: 0, breakMinutes: 0, missingCount: 0, leaveDays, lateCount: 0, earlyLeaveCount: 0 });
}

export const dayStatusLabel: Record<AttendanceDayStatus, string> = {
  normal: "通常",
  leave: "休暇",
  absence: "欠勤",
  late: "遅刻候補",
  early_leave: "早退候補",
  missing_punch: "打刻漏れ",
};

export const requestStatusLabel: Record<RequestStatus, string> = {
  pending: "申請中",
  approved: "承認",
  rejected: "却下",
};

export const closingStatusLabel: Record<MonthlyClosingStatus, string> = {
  draft: "未提出",
  submitted: "確認待ち",
  approved: "承認済み",
  closed: "締め済み",
  reopened: "締め解除",
};

export const leaveTypeLabel: Record<LeaveType, string> = {
  paid_leave: "有給休暇",
  half_day: "半休",
  absence: "欠勤",
  special_leave: "特別休暇",
};

export function statusTone(status: string): "neutral" | "accent" | "info" | "success" | "warning" | "danger" | "outline" {
  if (["approved", "closed", "normal", "completed"].includes(status)) return "success";
  if (["pending", "submitted", "working", "on_break"].includes(status)) return "accent";
  if (["late", "early_leave", "reopened"].includes(status)) return "warning";
  if (["rejected", "absence", "missing_punch"].includes(status)) return "danger";
  return "neutral";
}
