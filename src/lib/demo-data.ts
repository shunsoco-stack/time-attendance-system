import type {
  AttendanceRecord,
  AuditLog,
  CorrectionRequest,
  Department,
  LeaveRequest,
  MonthlyClosing,
  User,
  WorkPattern,
} from "@/domain/types";
import { localDateKey } from "./format";

export interface LeaveBalance {
  id: string;
  userId: string;
  grantedOn: string;
  grantedDays: number;
  usedDays: number;
}

export interface GeneralRequest {
  id: string;
  userId: string;
  title: string;
  detail: string;
  status: "pending" | "approved" | "rejected";
  submittedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface DemoState {
  version: 1;
  activeUserId: string;
  users: User[];
  departments: Department[];
  workPatterns: WorkPattern[];
  attendanceRecords: AttendanceRecord[];
  correctionRequests: CorrectionRequest[];
  leaveRequests: LeaveRequest[];
  generalRequests: GeneralRequest[];
  monthlyClosings: MonthlyClosing[];
  leaveBalances: LeaveBalance[];
  auditLogs: AuditLog[];
}

export const EMPLOYEE_ID = "user-sato";
export const MANAGER_ID = "user-yamada";

function keyOf(date: Date): string {
  return localDateKey(date);
}

function addDays(date: Date, amount: number): Date {
  return new Date(date.getTime() + amount * 86_400_000);
}

function localInstant(date: string, time: string): string {
  return `${date}T${time}:00+09:00`;
}

function punch(id: string, userId: string, type: "clock_in" | "clock_out" | "break_start" | "break_end", timestamp: string) {
  return { id, userId, type, timestamp, source: "demo" as const };
}

function completedRecord(
  userId: string,
  date: string,
  index: number,
  start = "09:00",
  end = "18:00",
  status: AttendanceRecord["dayStatus"] = "normal",
): AttendanceRecord {
  const id = `attendance-${userId}-${date}`;
  const startAt = localInstant(date, start);
  const breakStart = localInstant(date, "12:00");
  const breakEnd = localInstant(date, "13:00");
  const endAt = localInstant(date, end);
  return {
    id,
    userId,
    workDate: date,
    clockInAt: startAt,
    clockOutAt: endAt,
    breaks: [{ id: `${id}-break-1`, startedAt: breakStart, endedAt: breakEnd }],
    punches: [
      punch(`${id}-in`, userId, "clock_in", startAt),
      punch(`${id}-bs`, userId, "break_start", breakStart),
      punch(`${id}-be`, userId, "break_end", breakEnd),
      punch(`${id}-out`, userId, "clock_out", endAt),
    ],
    workflowStatus: "completed",
    dayStatus: status,
  };
}

function currentRecord(userId: string, date: string, status: "working" | "on_break", start: string): AttendanceRecord {
  const id = `attendance-${userId}-${date}`;
  const startAt = localInstant(date, start);
  const onBreak = status === "on_break";
  const breakStart = localInstant(date, "12:08");
  return {
    id,
    userId,
    workDate: date,
    clockInAt: startAt,
    clockOutAt: null,
    breaks: onBreak ? [{ id: `${id}-break-1`, startedAt: breakStart, endedAt: null }] : [],
    punches: [
      punch(`${id}-in`, userId, "clock_in", startAt),
      ...(onBreak ? [punch(`${id}-bs`, userId, "break_start", breakStart)] : []),
    ],
    workflowStatus: status,
    dayStatus: "normal",
  };
}

function initialApprovalStep(id: string) {
  return [{
    id: `${id}-step-1`,
    order: 1,
    approverRole: "manager" as const,
    status: "pending" as const,
    actedBy: null,
    actedAt: null,
    comment: null,
  }];
}

function businessDates(today: Date, count: number): string[] {
  const dates: string[] = [];
  const month = keyOf(today).slice(0, 7);
  for (let offset = 1; dates.length < count && offset < 45; offset += 1) {
    const date = addDays(today, -offset);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6 && keyOf(date).startsWith(month)) dates.push(keyOf(date));
  }
  return dates.reverse();
}

export function createDemoState(now = new Date()): DemoState {
  const todayKey = keyOf(now);
  const today = new Date(`${todayKey}T03:00:00Z`);
  const month = todayKey.slice(0, 7);
  const pastDates = businessDates(today, 10);
  const safePast = pastDates.length > 0 ? pastDates : [todayKey];

  const departments: Department[] = [
    { id: "dept-sales", code: "SAL", name: "営業部", managerUserId: MANAGER_ID, status: "active" },
    { id: "dept-dev", code: "DEV", name: "開発部", managerUserId: "user-takahashi", status: "active" },
    { id: "dept-admin", code: "ADM", name: "管理部", managerUserId: MANAGER_ID, status: "active" },
  ];

  const workPatterns: WorkPattern[] = [
    { id: "pattern-standard", name: "通常勤務", scheduledStartTime: "09:00", scheduledEndTime: "18:00", prescribedWorkMinutes: 480, scheduledBreakMinutes: 60, timezoneOffsetMinutes: 540 },
    { id: "pattern-late", name: "時差勤務", scheduledStartTime: "10:00", scheduledEndTime: "19:00", prescribedWorkMinutes: 480, scheduledBreakMinutes: 60, timezoneOffsetMinutes: 540 },
    { id: "pattern-short", name: "短時間勤務", scheduledStartTime: "09:30", scheduledEndTime: "16:30", prescribedWorkMinutes: 360, scheduledBreakMinutes: 60, timezoneOffsetMinutes: 540 },
  ];

  const users: User[] = [
    { id: EMPLOYEE_ID, employeeNumber: "E-1024", name: "佐藤 彩", email: "aya.sato@example.jp", departmentId: "dept-dev", employmentType: "正社員", joinedOn: "2022-04-01", workPatternId: "pattern-standard", role: "employee", status: "active" },
    { id: "user-tanaka", employeeNumber: "E-0981", name: "田中 健", email: "ken.tanaka@example.jp", departmentId: "dept-sales", employmentType: "正社員", joinedOn: "2020-10-01", workPatternId: "pattern-late", role: "employee", status: "active" },
    { id: "user-suzuki", employeeNumber: "E-1172", name: "鈴木 美咲", email: "misaki.suzuki@example.jp", departmentId: "dept-admin", employmentType: "契約社員", joinedOn: "2024-02-01", workPatternId: "pattern-standard", role: "employee", status: "active" },
    { id: "user-takahashi", employeeNumber: "E-0742", name: "高橋 誠", email: "makoto.takahashi@example.jp", departmentId: "dept-dev", employmentType: "正社員", joinedOn: "2018-07-15", workPatternId: "pattern-standard", role: "department_manager", status: "active" },
    { id: MANAGER_ID, employeeNumber: "M-0038", name: "山田 直子", email: "naoko.yamada@example.jp", departmentId: "dept-admin", employmentType: "正社員", joinedOn: "2016-04-01", workPatternId: "pattern-standard", role: "manager", status: "active" },
  ];

  const attendanceRecords: AttendanceRecord[] = [];
  safePast.forEach((date, index) => {
    const start = index === 2 ? "09:18" : index % 4 === 0 ? "08:53" : "09:01";
    const end = index === 5 ? "17:32" : index % 3 === 0 ? "18:47" : "18:06";
    const status = index === 2 ? "late" : index === 5 ? "early_leave" : "normal";
    attendanceRecords.push(completedRecord(EMPLOYEE_ID, date, index, start, end, status));
  });

  for (const userId of ["user-tanaka", "user-suzuki", "user-takahashi", MANAGER_ID]) {
    safePast.slice(-6).forEach((date, index) => {
      attendanceRecords.push(completedRecord(
        userId,
        date,
        index,
        index % 2 === 0 ? "08:56" : "09:04",
        index % 3 === 0 ? "18:34" : "18:02",
        userId === "user-tanaka" ? "early_leave" : index % 2 === 1 ? "late" : "normal",
      ));
    });
  }
  const missingDate = safePast.at(-1)!;
  const missingIndex = attendanceRecords.findIndex((record) => record.userId === "user-suzuki" && record.workDate === missingDate);
  if (missingIndex >= 0) {
    const previous = attendanceRecords[missingIndex]!;
    attendanceRecords[missingIndex] = {
      ...previous,
      clockOutAt: null,
      punches: previous.punches.filter((item) => item.type !== "clock_out"),
      workflowStatus: "working",
      dayStatus: "missing_punch",
    };
  }
  attendanceRecords.push(currentRecord("user-tanaka", todayKey, "working", "09:48"));
  attendanceRecords.push(currentRecord("user-suzuki", todayKey, "on_break", "08:52"));
  attendanceRecords.push(currentRecord("user-takahashi", todayKey, "working", "08:43"));

  const prefilledCorrectionId = "correction-tanaka-1";
  const targetRecord = attendanceRecords.find((record) => record.userId === "user-tanaka" && record.workDate === safePast.at(-2))!;
  const correctionRequests: CorrectionRequest[] = targetRecord ? [{
    id: prefilledCorrectionId,
    userId: "user-tanaka",
    attendanceRecordId: targetRecord.id,
    original: { clockInAt: targetRecord.clockInAt, clockOutAt: targetRecord.clockOutAt, breaks: targetRecord.breaks },
    proposed: { clockInAt: targetRecord.clockInAt, clockOutAt: localInstant(targetRecord.workDate, "18:42"), breaks: targetRecord.breaks },
    reason: "顧客訪問後に直帰し、退勤時刻の入力を忘れたため。訪問記録と照合済みです。",
    status: "pending",
    approvalSteps: initialApprovalStep(prefilledCorrectionId),
    submittedAt: localInstant(todayKey, "08:20"),
    decidedAt: null,
    decidedBy: null,
  }] : [];

  const leaveId = "leave-suzuki-1";
  const futureLeaveDate = keyOf(addDays(today, 7));
  const leaveRequests: LeaveRequest[] = [{
    id: leaveId,
    userId: "user-suzuki",
    type: "paid_leave",
    startDate: futureLeaveDate,
    endDate: futureLeaveDate,
    reason: "私用のため",
    status: "pending",
    approvalSteps: initialApprovalStep(leaveId),
    submittedAt: localInstant(todayKey, "08:32"),
    decidedAt: null,
    decidedBy: null,
  }];

  // An approved leave keeps the calendar, monthly totals, and balance views meaningful.
  const approvedLeaveId = "leave-sato-approved";
  const approvedLeaveDate = safePast.at(0)!;
  leaveRequests.push({
    id: approvedLeaveId,
    userId: EMPLOYEE_ID,
    type: "paid_leave",
    startDate: approvedLeaveDate,
    endDate: approvedLeaveDate,
    reason: "私用のため",
    status: "approved",
    approvalSteps: [{
      id: `${approvedLeaveId}-step-1`,
      order: 1,
      approverRole: "manager",
      status: "approved",
      actedBy: MANAGER_ID,
      actedAt: localInstant(todayKey, "09:10"),
      comment: "確認済み",
    }],
    submittedAt: localInstant(safePast.at(-1)!, "16:40"),
    decidedAt: localInstant(todayKey, "09:10"),
    decidedBy: MANAGER_ID,
  });
  const leaveAttendanceIndex = attendanceRecords.findIndex((record) => record.userId === EMPLOYEE_ID && record.workDate === approvedLeaveDate);
  if (leaveAttendanceIndex >= 0 && approvedLeaveDate !== missingDate) attendanceRecords.splice(leaveAttendanceIndex, 1);

  const monthlyClosings: MonthlyClosing[] = users.filter((user) => user.role !== "manager").map((user) => ({
    id: `closing-${user.id}-${month}`,
    userId: user.id,
    month,
    status: "draft",
    revision: 1,
    approvalSteps: initialApprovalStep(`closing-${user.id}-${month}`),
    submittedAt: null,
    submittedBy: null,
    approvedAt: null,
    approvedBy: null,
    closedAt: null,
    closedBy: null,
    reopenedAt: null,
    reopenedBy: null,
  }));

  const auditLogs: AuditLog[] = [
    {
      id: "audit-seed-1",
      actorUserId: "user-tanaka",
      occurredAt: localInstant(todayKey, "08:20"),
      action: "request_submitted",
      entityType: "correction_request",
      entityId: prefilledCorrectionId,
      summary: "勤怠修正を申請しました",
      before: null,
      after: correctionRequests[0] ?? null,
    },
    {
      id: "audit-seed-2",
      actorUserId: "user-suzuki",
      occurredAt: localInstant(todayKey, "08:32"),
      action: "request_submitted",
      entityType: "leave_request",
      entityId: leaveId,
      summary: "有給休暇を申請しました",
      before: null,
      after: leaveRequests[0],
    },
  ];

  const recordsWithPatternSnapshots = attendanceRecords.map((record) => {
    const user = users.find((candidate) => candidate.id === record.userId);
    const pattern = user ? workPatterns.find((candidate) => candidate.id === user.workPatternId) : undefined;
    return pattern ? { ...record, workPatternSnapshot: { ...pattern } } : record;
  });

  return {
    version: 1,
    activeUserId: EMPLOYEE_ID,
    users,
    departments,
    workPatterns,
    attendanceRecords: recordsWithPatternSnapshots,
    correctionRequests,
    leaveRequests,
    generalRequests: [],
    monthlyClosings,
    leaveBalances: users.map((user, index) => ({ id: `leave-balance-${user.id}`, userId: user.id, grantedOn: `${todayKey.slice(0, 4)}-04-01`, grantedDays: index % 2 === 0 ? 20 : 15, usedDays: index % 2 === 0 ? 8 : 4.5 })),
    auditLogs,
  };
}
