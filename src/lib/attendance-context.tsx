"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AttendanceDayStatus,
  AttendancePunch,
  AttendanceRecord,
  AuditAction,
  AuditLog,
  CorrectionRequest,
  Department,
  LeaveRequest,
  LeaveType,
  MonthlyClosing,
  PunchType,
  User,
  WorkPattern,
} from "@/domain/types";
import {
  calculateAttendance,
  detectAttendanceIssues,
  submitCorrectionRequest,
  validateWorkPattern as validateDomainWorkPattern,
} from "@/domain";
import { canActor, isAdministrativeRole } from "@/domain/permissions";
import { isMonthlyClosingLocked } from "@/domain/monthly";
import {
  createDemoState,
  EMPLOYEE_ID,
  MANAGER_ID,
  type DemoState,
  type LeaveBalance,
} from "./demo-data";
import { localDateKey } from "./format";

const STORAGE_KEY = "attendance-management-demo-v1";

type RequestKind = "correction" | "leave" | "other";
type Decision = "approved" | "rejected";

interface CorrectionInput {
  recordId: string;
  clockInTime: string;
  clockOutTime: string;
  breakEndTimes: Record<string, string>;
  reason: string;
}

interface LeaveInput {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
}

type NewUserInput = Omit<User, "id">;

interface WorkPatternInput {
  name: string;
  start: string;
  end: string;
  prescribedMinutes: number;
}

interface AttendanceContextValue {
  state: DemoState | null;
  ready: boolean;
  activeUser: User | null;
  isAdmin: boolean;
  switchRole: (role: "employee" | "manager") => void;
  punch: (type: PunchType, at?: Date) => void;
  submitCorrection: (input: CorrectionInput) => void;
  submitLeave: (input: LeaveInput) => void;
  submitOther: (title: string, detail: string) => void;
  decideRequest: (kind: RequestKind, id: string, decision: Decision, comment?: string) => void;
  submitMonth: (month: string) => void;
  ensureMonthlyClosing: (month: string) => void;
  approveMonth: (closingId: string) => void;
  closeMonth: (closingId: string) => void;
  reopenMonth: (closingId: string, reason: string) => void;
  overrideDayStatus: (recordId: string, status: AttendanceDayStatus) => void;
  addUser: (input: NewUserInput) => void;
  updateUser: (user: User) => void;
  addDepartment: (name: string, code: string) => void;
  updateDepartment: (department: Department) => void;
  addWorkPattern: (input: WorkPatternInput) => void;
  updateWorkPattern: (workPattern: WorkPattern) => void;
  updateLeaveBalance: (balance: LeaveBalance) => void;
  resetDemo: () => void;
}

const AttendanceContext = createContext<AttendanceContextValue | null>(null);

function identifier(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function instantForDateAndTime(date: string, time: string): string {
  return `${date}T${time}:00+09:00`;
}

function calendarDateAfter(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year!, month! - 1, day! + days));
  return result.toISOString().slice(0, 10);
}

function isClockTime(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function businessDaysInclusive(startDate: string, endDate: string): number {
  const [startYear, startMonth, startDay] = startDate.split("-").map(Number);
  const [endYear, endMonth, endDay] = endDate.split("-").map(Number);
  const cursor = new Date(Date.UTC(startYear!, startMonth! - 1, startDay!));
  const end = new Date(Date.UTC(endYear!, endMonth! - 1, endDay!));
  let count = 0;
  while (cursor <= end) {
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

function monthKeysInclusive(startDate: string, endDate: string): string[] {
  const [startYear, startMonth] = startDate.split("-").map(Number);
  const [endYear, endMonth] = endDate.split("-").map(Number);
  const cursor = new Date(Date.UTC(startYear!, startMonth! - 1, 1));
  const end = new Date(Date.UTC(endYear!, endMonth! - 1, 1));
  const months: string[] = [];
  while (cursor <= end) {
    months.push(`${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

function candidateDayStatus(record: AttendanceRecord, pattern: WorkPattern): AttendanceDayStatus {
  const calculation = calculateAttendance(record, pattern);
  if ((calculation.lateCandidateMinutes ?? 0) > 0) return "late";
  if ((calculation.earlyLeaveCandidateMinutes ?? 0) > 0) return "early_leave";
  return "normal";
}

function toLocalIso(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Tokyo",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}+09:00`;
}

function audit(
  actorUserId: string,
  action: AuditAction,
  entityType: AuditLog["entityType"],
  entityId: string,
  summary: string,
  before: unknown,
  after: unknown,
  occurredAt = toLocalIso(new Date()),
): AuditLog {
  return {
    id: identifier("audit"),
    actorUserId,
    occurredAt,
    action,
    entityType,
    entityId,
    summary,
    before,
    after,
  };
}

function isStoredWorkPattern(value: unknown): value is WorkPattern {
  if (!value || typeof value !== "object") return false;
  const pattern = value as Partial<WorkPattern>;
  if (
    typeof pattern.id !== "string" ||
    typeof pattern.name !== "string" ||
    typeof pattern.scheduledStartTime !== "string" ||
    typeof pattern.scheduledEndTime !== "string" ||
    !Number.isInteger(pattern.prescribedWorkMinutes) ||
    !Number.isInteger(pattern.scheduledBreakMinutes) ||
    !Number.isInteger(pattern.timezoneOffsetMinutes)
  ) return false;
  try {
    validateDomainWorkPattern(pattern as WorkPattern);
    return true;
  } catch {
    return false;
  }
}

/** Restores current data and backfills snapshots from legacy v1 demo saves. */
function restoreDemoState(value: unknown): DemoState | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<DemoState>;
  if (
    candidate.version !== 1 ||
    typeof candidate.activeUserId !== "string" ||
    ![
      candidate.users,
      candidate.departments,
      candidate.workPatterns,
      candidate.attendanceRecords,
      candidate.correctionRequests,
      candidate.leaveRequests,
      candidate.generalRequests,
      candidate.monthlyClosings,
      candidate.leaveBalances,
      candidate.auditLogs,
    ].every(Array.isArray)
  ) return null;

  const restored = candidate as DemoState;
  if (
    !restored.users.some((user) => user && typeof user === "object" && user.id === restored.activeUserId) ||
    restored.users.some((user) => !user || typeof user.id !== "string" || typeof user.workPatternId !== "string") ||
    restored.departments.some((department) => !department || typeof department.id !== "string") ||
    restored.workPatterns.length === 0 ||
    !restored.workPatterns.every(isStoredWorkPattern)
  ) return null;

  const attendanceRecords: AttendanceRecord[] = [];
  for (const record of restored.attendanceRecords) {
    if (
      !record ||
      typeof record.id !== "string" ||
      typeof record.userId !== "string" ||
      !Array.isArray(record.breaks) ||
      !Array.isArray(record.punches)
    ) return null;
    const owner = restored.users.find((user) => user.id === record.userId);
    const assignedPattern = owner
      ? restored.workPatterns.find((pattern) => pattern.id === owner.workPatternId)
      : undefined;
    const snapshot = isStoredWorkPattern(record.workPatternSnapshot)
      ? record.workPatternSnapshot
      : assignedPattern;
    if (!snapshot) return null;
    attendanceRecords.push({ ...record, workPatternSnapshot: { ...snapshot } });
  }

  return { ...restored, attendanceRecords };
}

function error(message: string): never {
  throw new Error(message);
}

function normalizedEmployeeNumber(value: string): string {
  return value.trim().toUpperCase();
}

function validTime(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function requireActiveActor(current: DemoState): User {
  const actor = current.users.find((user) => user.id === current.activeUserId);
  if (!actor || actor.status !== "active") error("有効なアカウントで操作してください。");
  return actor;
}

function validateUserInput(current: DemoState, user: NewUserInput, existingId?: string): NewUserInput {
  const normalized: NewUserInput = {
    ...user,
    employeeNumber: normalizedEmployeeNumber(user.employeeNumber),
    name: user.name.trim(),
    email: user.email.trim(),
    employmentType: user.employmentType.trim(),
  };
  if (
    !normalized.employeeNumber ||
    !normalized.name ||
    !normalized.email ||
    !normalized.departmentId ||
    !normalized.employmentType ||
    !normalized.joinedOn ||
    !normalized.workPatternId
  ) {
    error("従業員情報の必須項目を入力してください。");
  }
  if (!normalized.email.includes("@")) error("有効なメールアドレスを入力してください。");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized.joinedOn)) error("入社日を正しく入力してください。");
  if (!current.departments.some((department) => department.id === normalized.departmentId)) error("指定された部署が見つかりません。");
  if (!current.workPatterns.some((pattern) => pattern.id === normalized.workPatternId)) error("指定された勤務パターンが見つかりません。");
  if (
    current.users.some(
      (candidate) => candidate.id !== existingId && normalizedEmployeeNumber(candidate.employeeNumber) === normalized.employeeNumber,
    )
  ) {
    error("同じ社員番号がすでに登録されています。");
  }
  return normalized;
}

function validateWorkPattern(pattern: WorkPattern): void {
  if (
    !pattern.name.trim() ||
    !validTime(pattern.scheduledStartTime) ||
    !validTime(pattern.scheduledEndTime) ||
    !Number.isInteger(pattern.prescribedWorkMinutes) ||
    pattern.prescribedWorkMinutes <= 0 ||
    pattern.prescribedWorkMinutes > 1440 ||
    !Number.isInteger(pattern.scheduledBreakMinutes) ||
    pattern.scheduledBreakMinutes < 0 ||
    pattern.scheduledBreakMinutes > 1440 ||
    !Number.isInteger(pattern.timezoneOffsetMinutes)
  ) {
    error("勤務パターンの入力内容を確認してください。");
  }
  try {
    validateDomainWorkPattern(pattern);
  } catch {
    error("始業・終業・所定勤務・休憩時間の組み合わせを確認してください。");
  }
}

export function AttendanceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoState | null>(null);
  const stateRef = useRef<DemoState | null>(null);
  const commitState = useCallback((transaction: (current: DemoState | null) => DemoState | null) => {
    const next = transaction(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed: unknown = stored ? JSON.parse(stored) : null;
        const restored = restoreDemoState(parsed) ?? createDemoState();
        stateRef.current = restored;
        setState(restored);
      } catch {
        const restored = createDemoState();
        stateRef.current = restored;
        setState(restored);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (state) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const activeUser = useMemo(
    () => state?.users.find((user) => user.id === state.activeUserId) ?? null,
    [state],
  );
  const isAdmin = activeUser ? isAdministrativeRole(activeUser.role) : false;

  const switchRole = useCallback((role: "employee" | "manager") => {
    commitState((current) => current ? { ...current, activeUserId: role === "employee" ? EMPLOYEE_ID : MANAGER_ID } : current);
  }, [commitState]);

  const punch = useCallback((type: PunchType, at = new Date()) => {
    commitState((current) => {
      if (!current) return current;
      const actor = current.users.find((user) => user.id === current.activeUserId);
      if (!actor || isAdministrativeRole(actor.role)) error("社員表示に切り替えてから打刻してください。");
      if (actor.status !== "active") error("在籍中の有効な社員だけが打刻できます。");
      const timestamp = toLocalIso(at);
      const workDate = localDateKey(at);
      const todayRecordIndex = current.attendanceRecords.findIndex(
        (item) => item.userId === actor.id && item.workDate === workDate,
      );
      const previousOpenRecordIndex = current.attendanceRecords.reduce((selectedIndex, item, index, records) => {
        if (item.userId !== actor.id || item.clockOutAt || item.workDate > workDate) return selectedIndex;
        if (selectedIndex < 0 || records[selectedIndex]!.workDate < item.workDate) return index;
        return selectedIndex;
      }, -1);
      const recordIndex = type === "clock_in" ? todayRecordIndex : (todayRecordIndex >= 0 ? todayRecordIndex : previousOpenRecordIndex);
      const existing = recordIndex >= 0 ? current.attendanceRecords[recordIndex] : null;
      const targetMonth = (existing?.workDate ?? workDate).slice(0, 7);
      const closing = current.monthlyClosings.find((item) => item.userId === actor.id && item.month === targetMonth);
      if (isMonthlyClosingLocked(closing)) {
        error("月次提出後の勤怠は打刻できません。管理者へ差し戻しまたは締め解除を依頼してください。");
      }
      const punchItem: AttendancePunch = { id: identifier("punch"), userId: actor.id, type, timestamp, source: "demo" };
      const records = [...current.attendanceRecords];

      if (type === "clock_in") {
        if (existing) error("本日の出勤はすでに記録されています。二重打刻はできません。");
        if (previousOpenRecordIndex >= 0) error("前回勤務の退勤または休憩終了が未記録です。先に前回勤務を完了してください。");
        const workPatternSnapshot = current.workPatterns.find((pattern) => pattern.id === actor.workPatternId);
        if (!workPatternSnapshot) error("勤務パターンが見つかりません。");
        records.push({
          id: identifier("attendance"),
          userId: actor.id,
          workDate,
          clockInAt: timestamp,
          clockOutAt: null,
          breaks: [],
          punches: [punchItem],
          workflowStatus: "working",
          dayStatus: "normal",
          workPatternSnapshot: { ...workPatternSnapshot },
        });
        return { ...current, attendanceRecords: records };
      }

      if (!existing) error("先に出勤を打刻してください。");
      if (existing.clockOutAt) error("本日の勤務はすでに終了しています。");
      const openBreakIndex = existing.breaks.findIndex((item) => item.endedAt === null);

      let updated: AttendanceRecord;
      if (type === "break_start") {
        if (openBreakIndex >= 0 || existing.workflowStatus === "on_break") error("休憩はすでに開始されています。二重打刻はできません。");
        updated = {
          ...existing,
          breaks: [...existing.breaks, { id: identifier("break"), startedAt: timestamp, endedAt: null }],
          punches: [...existing.punches, punchItem],
          workflowStatus: "on_break",
        };
      } else if (type === "break_end") {
        if (openBreakIndex < 0 || existing.workflowStatus !== "on_break") error("開始中の休憩がありません。");
        updated = {
          ...existing,
          breaks: existing.breaks.map((item, index) => index === openBreakIndex ? { ...item, endedAt: timestamp } : item),
          punches: [...existing.punches, punchItem],
          workflowStatus: "working",
        };
      } else {
        if (openBreakIndex >= 0) error("休憩を終了してから退勤してください。");
        const completed: AttendanceRecord = {
          ...existing,
          clockOutAt: timestamp,
          punches: [...existing.punches, punchItem],
          workflowStatus: "completed",
        };
        const pattern = existing.workPatternSnapshot
          ?? current.workPatterns.find((item) => item.id === actor.workPatternId);
        if (!pattern) error("勤務パターンが見つかりません。");
        updated = { ...completed, dayStatus: candidateDayStatus(completed, pattern) };
      }
      records[recordIndex] = updated;
      return { ...current, attendanceRecords: records };
    });
  }, [commitState]);

  const submitCorrection = useCallback((input: CorrectionInput) => {
    const reason = input.reason.trim();
    if (reason.length < 5) error("修正理由を5文字以上で入力してください。");
    if (!isClockTime(input.clockInTime)) error("出勤時刻をHH:mm形式で入力してください。");
    if (!isClockTime(input.clockOutTime)) error("退勤時刻をHH:mm形式で入力してください。");
    commitState((current) => {
      if (!current) return current;
      const actor = current.users.find((user) => user.id === current.activeUserId);
      const record = current.attendanceRecords.find((item) => item.id === input.recordId);
      if (!actor || !record || record.userId !== actor.id) error("自分の勤怠だけを修正申請できます。");
      if (actor.status !== "active") error("在籍中の有効な社員だけが申請できます。");
      const closing = current.monthlyClosings.find((item) => item.userId === actor.id && item.month === record.workDate.slice(0, 7));
      if (isMonthlyClosingLocked(closing)) error("月次提出後の月には修正申請を作成できません。");
      if (current.correctionRequests.some((item) => item.attendanceRecordId === record.id && item.status === "pending")) error("この勤怠には申請中の修正があります。");
      const requestId = identifier("correction");
      const submittedAt = toLocalIso(new Date());
      const referenceClockInTime = input.clockInTime;
      const clockOutDate = input.clockOutTime < referenceClockInTime
        ? calendarDateAfter(record.workDate, 1)
        : record.workDate;
      const original = { clockInAt: record.clockInAt, clockOutAt: record.clockOutAt, breaks: record.breaks };
      const proposedBreaks = record.breaks.map((interval) => {
        if (interval.endedAt) return interval;
        const endTime = input.breakEndTimes[interval.id] ?? "";
        if (!isClockTime(endTime)) error("未終了の休憩に終了時刻をHH:mm形式で入力してください。");
        const breakStartDate = interval.startedAt.slice(0, 10);
        const breakStartTime = interval.startedAt.slice(11, 16);
        const breakEndDate = endTime <= breakStartTime ? calendarDateAfter(breakStartDate, 1) : breakStartDate;
        return { ...interval, endedAt: instantForDateAndTime(breakEndDate, endTime) };
      });
      const proposed = {
        clockInAt: instantForDateAndTime(record.workDate, input.clockInTime),
        clockOutAt: instantForDateAndTime(clockOutDate, input.clockOutTime),
        breaks: proposedBreaks,
      };
      const transition = (() => {
        try {
          return submitCorrectionRequest(
            {
              id: requestId,
              userId: actor.id,
              attendanceRecordId: record.id,
              original,
              proposed,
              reason,
            },
            {
              actor: { id: actor.id, role: actor.role, departmentId: actor.departmentId },
              at: submittedAt,
              auditId: identifier("audit"),
            },
          );
        } catch {
          error("修正前後の差分と、出退勤・休憩時刻の整合性を確認してください。");
        }
      })();
      return {
        ...current,
        correctionRequests: [transition.request, ...current.correctionRequests],
        auditLogs: [transition.auditLog, ...current.auditLogs],
      };
    });
  }, [commitState]);

  const submitLeave = useCallback((input: LeaveInput) => {
    if (!input.startDate || !input.endDate || input.endDate < input.startDate) error("正しい休暇期間を入力してください。");
    if (input.type === "half_day" && input.startDate !== input.endDate) error("半休は1日単位で申請してください。");
    if (input.reason.trim().length < 2) error("申請理由を入力してください。");
    commitState((current) => {
      if (!current) return current;
      const actor = current.users.find((user) => user.id === current.activeUserId);
      if (!actor || isAdministrativeRole(actor.role)) error("社員表示に切り替えて申請してください。");
      if (actor.status !== "active") error("在籍中の有効な社員だけが申請できます。");
      const affectedMonths = new Set(monthKeysInclusive(input.startDate, input.endDate));
      if (current.monthlyClosings.some((closing) => closing.userId === actor.id && affectedMonths.has(closing.month) && isMonthlyClosingLocked(closing))) {
        error("月次提出後の期間には休暇申請を作成できません。管理者へ締め解除を依頼してください。");
      }
      if (current.leaveRequests.some((request) =>
        request.userId === actor.id &&
        request.status !== "rejected" &&
        request.startDate <= input.endDate &&
        request.endDate >= input.startDate
      )) {
        error("同じ期間に申請中または承認済みの休暇があります。");
      }
      const requestId = identifier("leave");
      const submittedAt = toLocalIso(new Date());
      const request: LeaveRequest = {
        id: requestId,
        userId: actor.id,
        type: input.type,
        startDate: input.startDate,
        endDate: input.endDate,
        reason: input.reason.trim(),
        status: "pending",
        approvalSteps: [{ id: `${requestId}-step-1`, order: 1, approverRole: "manager", status: "pending", actedBy: null, actedAt: null, comment: null }],
        submittedAt,
        decidedAt: null,
        decidedBy: null,
      };
      return {
        ...current,
        leaveRequests: [request, ...current.leaveRequests],
        auditLogs: [audit(actor.id, "request_submitted", "leave_request", request.id, "休暇を申請しました", null, request, submittedAt), ...current.auditLogs],
      };
    });
  }, [commitState]);

  const submitOther = useCallback((title: string, detail: string) => {
    if (title.trim().length < 2 || detail.trim().length < 3) error("件名と内容を入力してください。");
    commitState((current) => {
      if (!current) return current;
      const actor = current.users.find((user) => user.id === current.activeUserId);
      if (!actor || isAdministrativeRole(actor.role) || actor.status !== "active") error("在籍中の有効な社員だけが申請できます。");
      const submittedAt = toLocalIso(new Date());
      const request = { id: identifier("other"), userId: actor.id, title: title.trim(), detail: detail.trim(), status: "pending" as const, submittedAt, decidedAt: null, decidedBy: null };
      return {
        ...current,
        generalRequests: [request, ...current.generalRequests],
        auditLogs: [audit(actor.id, "request_submitted", "general_request", request.id, "その他申請を提出しました", null, request, submittedAt), ...current.auditLogs],
      };
    });
  }, [commitState]);

  const decideRequest = useCallback((kind: RequestKind, id: string, decision: Decision, comment = "") => {
    if (decision === "rejected" && comment.trim().length < 2) error("却下理由を入力してください。");
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      if (!isAdministrativeRole(actor.role)) error("管理者だけが申請を承認・却下できます。");
      const decidedAt = toLocalIso(new Date());
      const action: AuditAction = decision === "approved" ? "request_approved" : "request_rejected";

      if (kind === "correction") {
        const request = current.correctionRequests.find((item) => item.id === id);
        if (!request || request.status !== "pending") error("申請はすでに処理済みです。");
        const requestUser = current.users.find((user) => user.id === request.userId);
        if (!requestUser || !canActor(
          { id: actor.id, role: actor.role, departmentId: actor.departmentId },
          "approve_requests",
          { targetUserId: request.userId, targetDepartmentId: requestUser.departmentId },
        )) error("この申請を承認・却下する権限がありません。");
        const targetRecord = current.attendanceRecords.find((record) => record.id === request.attendanceRecordId);
        if (!targetRecord) error("修正対象の勤怠記録が見つかりません。");
        const targetClosing = current.monthlyClosings.find(
          (closing) => closing.userId === request.userId && closing.month === targetRecord.workDate.slice(0, 7),
        );
        if (decision === "approved" && isMonthlyClosingLocked(targetClosing)) {
          error("月次提出後の勤怠には修正を反映できません。先に差し戻しまたは締め解除を行ってください。");
        }
        const updatedRequest: CorrectionRequest = {
          ...request,
          status: decision,
          decidedAt,
          decidedBy: actor.id,
          approvalSteps: request.approvalSteps.map((step, index) => index === 0 ? { ...step, status: decision, actedAt: decidedAt, actedBy: actor.id, comment: comment || null } : step),
        };
        let records = current.attendanceRecords;
        const extraLogs: AuditLog[] = [];
        if (decision === "approved") {
          records = records.map((record) => {
            if (record.id !== request.attendanceRecordId) return record;
            const corrected: AttendanceRecord = {
              ...record,
              clockInAt: request.proposed.clockInAt ?? record.clockInAt,
              clockOutAt: request.proposed.clockOutAt,
              breaks: request.proposed.breaks,
              workflowStatus: request.proposed.clockOutAt ? "completed" : "working",
              dayStatus: request.proposed.clockOutAt ? "normal" : "missing_punch",
              lastCorrectedAt: decidedAt,
              lastCorrectedBy: actor.id,
            };
            const requestUserPattern = record.workPatternSnapshot
              ?? current.workPatterns.find((pattern) => pattern.id === requestUser.workPatternId);
            if (!requestUserPattern) error("勤務パターンが見つかりません。");
            const changed = request.proposed.clockOutAt
              ? { ...corrected, dayStatus: candidateDayStatus(corrected, requestUserPattern) }
              : corrected;
            extraLogs.push(audit(actor.id, "attendance_corrected", "attendance_record", record.id, "承認済み申請を勤怠へ反映しました", record, changed, decidedAt));
            return changed;
          });
        }
        return {
          ...current,
          correctionRequests: current.correctionRequests.map((item) => item.id === id ? updatedRequest : item),
          attendanceRecords: records,
          auditLogs: [audit(actor.id, action, "correction_request", id, decision === "approved" ? "勤怠修正を承認しました" : "勤怠修正を却下しました", request, updatedRequest, decidedAt), ...extraLogs, ...current.auditLogs],
        };
      }

      if (kind === "leave") {
        const request = current.leaveRequests.find((item) => item.id === id);
        if (!request || request.status !== "pending") error("申請はすでに処理済みです。");
        const requestUser = current.users.find((user) => user.id === request.userId);
        if (!requestUser || !canActor(
          { id: actor.id, role: actor.role, departmentId: actor.departmentId },
          "approve_requests",
          { targetUserId: request.userId, targetDepartmentId: requestUser.departmentId },
        )) error("この申請を承認・却下する権限がありません。");
        const affectedMonths = new Set(monthKeysInclusive(request.startDate, request.endDate));
        if (decision === "approved" && current.monthlyClosings.some((closing) =>
          closing.userId === request.userId && affectedMonths.has(closing.month) && isMonthlyClosingLocked(closing)
        )) {
          error("月次提出後の期間には休暇を反映できません。先に締め解除してください。");
        }
        const requestedLeaveDays = request.type === "half_day"
          ? 0.5
          : businessDaysInclusive(request.startDate, request.endDate);
        if (decision === "approved" && ["paid_leave", "half_day"].includes(request.type)) {
          const balance = current.leaveBalances.find((item) => item.userId === request.userId);
          if (!balance || balance.grantedDays - balance.usedDays < requestedLeaveDays) {
            error("有給残日数が不足しています。付与情報を確認してください。");
          }
        }
        if (decision === "approved" && request.type !== "half_day" && current.attendanceRecords.some((record) =>
          record.userId === request.userId && record.workDate >= request.startDate && record.workDate <= request.endDate
        )) {
          error("勤務記録がある日を休暇として承認できません。先に勤怠記録を確認・修正してください。");
        }
        const updated: LeaveRequest = {
          ...request,
          status: decision,
          decidedAt,
          decidedBy: actor.id,
          approvalSteps: request.approvalSteps.map((step, index) => index === 0 ? { ...step, status: decision, actedAt: decidedAt, actedBy: actor.id, comment: comment || null } : step),
        };
        return {
          ...current,
          leaveRequests: current.leaveRequests.map((item) => item.id === id ? updated : item),
          leaveBalances: decision === "approved" && ["paid_leave", "half_day"].includes(request.type)
            ? current.leaveBalances.map((balance) => balance.userId === request.userId
              ? {
                  ...balance,
                  usedDays: balance.usedDays + requestedLeaveDays,
                }
              : balance)
            : current.leaveBalances,
          auditLogs: [audit(actor.id, action, "leave_request", id, decision === "approved" ? "休暇申請を承認しました" : "休暇申請を却下しました", request, updated, decidedAt), ...current.auditLogs],
        };
      }

      const target = current.generalRequests.find((item) => item.id === id);
      if (!target || target.status !== "pending") error("申請はすでに処理済みです。");
      const requestUser = current.users.find((user) => user.id === target.userId);
      if (!requestUser || !canActor(
        { id: actor.id, role: actor.role, departmentId: actor.departmentId },
        "approve_requests",
        { targetUserId: target.userId, targetDepartmentId: requestUser.departmentId },
      )) error("この申請を承認・却下する権限がありません。");
      const updated = { ...target, status: decision, decidedAt, decidedBy: actor.id };
      return {
        ...current,
        generalRequests: current.generalRequests.map((item) => item.id === id ? updated : item),
        auditLogs: [audit(actor.id, action, "general_request", id, decision === "approved" ? "その他申請を承認しました" : "その他申請を却下しました", target, updated, decidedAt), ...current.auditLogs],
      };
    });
  }, [commitState]);

  const submitMonth = useCallback((month: string) => {
    commitState((current) => {
      if (!current) return current;
      const actor = current.users.find((user) => user.id === current.activeUserId);
      if (!actor || isAdministrativeRole(actor.role)) error("社員だけが月次勤怠を提出できます。");
      if (actor.status !== "active") error("在籍中の有効な社員だけが月次提出できます。");
      const unresolved = current.attendanceRecords.some((record) =>
        record.userId === actor.id &&
        record.workDate.startsWith(month) &&
        (record.dayStatus === "missing_punch" || detectAttendanceIssues(record).some((issue) => issue.severity === "error"))
      );
      if (unresolved) error("打刻漏れが残っています。修正申請を行い、承認後に提出してください。");
      if (current.correctionRequests.some((request) => {
        if (request.userId !== actor.id || request.status !== "pending") return false;
        const record = current.attendanceRecords.find((item) => item.id === request.attendanceRecordId);
        return record?.workDate.startsWith(month) ?? false;
      })) {
        error("承認待ちの勤怠修正申請があります。承認後に提出してください。");
      }
      if (current.leaveRequests.some((request) =>
        request.userId === actor.id &&
        request.status === "pending" &&
        request.startDate <= `${month}-31` &&
        request.endDate >= `${month}-01`
      )) {
        error("対象月に承認待ちの休暇申請があります。承認後に提出してください。");
      }
      const closing = current.monthlyClosings.find((item) => item.userId === actor.id && item.month === month);
      if (!closing || !["draft", "reopened"].includes(closing.status)) error("この月は提出できる状態ではありません。");
      const submittedAt = toLocalIso(new Date());
      const updated: MonthlyClosing = { ...closing, status: "submitted", submittedAt, submittedBy: actor.id, reopenedAt: null, reopenedBy: null };
      return {
        ...current,
        monthlyClosings: current.monthlyClosings.map((item) => item.id === closing.id ? updated : item),
        auditLogs: [audit(actor.id, "monthly_submitted", "monthly_closing", closing.id, `${month}の月次勤怠を提出しました`, closing, updated, submittedAt), ...current.auditLogs],
      };
    });
  }, [commitState]);

  const ensureMonthlyClosing = useCallback((month: string) => {
    commitState((current) => {
      if (!current) return current;
      const actor = current.users.find((user) => user.id === current.activeUserId);
      if (!actor || isAdministrativeRole(actor.role)) return current;
      if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) error("対象月を正しく選択してください。");
      if (current.monthlyClosings.some((closing) => closing.userId === actor.id && closing.month === month)) return current;
      const closingId = identifier("closing");
      const closing: MonthlyClosing = {
        id: closingId,
        userId: actor.id,
        month,
        status: "draft",
        revision: 0,
        approvalSteps: [{ id: `${closingId}-step-1`, order: 1, approverRole: "manager", status: "pending", actedBy: null, actedAt: null, comment: null }],
        submittedAt: null,
        submittedBy: null,
        approvedAt: null,
        approvedBy: null,
        closedAt: null,
        closedBy: null,
        reopenedAt: null,
        reopenedBy: null,
      };
      return { ...current, monthlyClosings: [...current.monthlyClosings, closing] };
    });
  }, [commitState]);

  const mutateClosing = useCallback((closingId: string, operation: "approve" | "close" | "reopen", reason = "") => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      if (!isAdministrativeRole(actor.role)) error("管理者だけが月次の承認・締め・解除を実行できます。");
      const closing = current.monthlyClosings.find((item) => item.id === closingId);
      if (!closing) error("月次データが見つかりません。");
      const closingUser = current.users.find((user) => user.id === closing.userId);
      if (!closingUser) error("対象の従業員が見つかりません。");
      const permission = operation === "approve" ? "approve_monthly" : operation === "close" ? "close_monthly" : "reopen_monthly";
      if (!canActor(
        { id: actor.id, role: actor.role, departmentId: actor.departmentId },
        permission,
        { targetUserId: closing.userId, targetDepartmentId: closingUser.departmentId },
      )) error("この従業員の月次勤怠を処理する権限がありません。");
      const at = toLocalIso(new Date());
      let updated: MonthlyClosing;
      let action: AuditAction;
      let summary: string;
      if (operation === "approve") {
        if (closing.status !== "submitted") error("提出済みの月次だけを承認できます。");
        updated = { ...closing, status: "approved", approvedAt: at, approvedBy: actor.id, approvalSteps: closing.approvalSteps.map((step, index) => index === 0 ? { ...step, status: "approved", actedAt: at, actedBy: actor.id } : step) };
        action = "monthly_approved";
        summary = `${closing.month}の月次勤怠を承認しました`;
      } else if (operation === "close") {
        if (closing.status !== "approved") error("承認済みの月次だけを締められます。");
        updated = { ...closing, status: "closed", closedAt: at, closedBy: actor.id };
        action = "monthly_closed";
        summary = `${closing.month}の月次勤怠を締めました`;
      } else {
        if (closing.status !== "closed") error("締め済みの月次だけを解除できます。");
        if (reason.trim().length < 3) error("締め解除理由を3文字以上で入力してください。");
        updated = {
          ...closing,
          status: "reopened",
          revision: closing.revision + 1,
          approvalSteps: closing.approvalSteps.map((step) => ({ ...step, status: "pending", actedAt: null, actedBy: null, comment: null })),
          submittedAt: null,
          submittedBy: null,
          reopenedAt: at,
          reopenedBy: actor.id,
          approvedAt: null,
          approvedBy: null,
          closedAt: null,
          closedBy: null,
        };
        action = "monthly_reopened";
        summary = `${closing.month}の締めを解除しました：${reason.trim()}`;
      }
      return {
        ...current,
        monthlyClosings: current.monthlyClosings.map((item) => item.id === closingId ? updated : item),
        auditLogs: [audit(actor.id, action, "monthly_closing", closingId, summary, closing, updated, at), ...current.auditLogs],
      };
    });
  }, [commitState]);

  const approveMonth = useCallback((closingId: string) => mutateClosing(closingId, "approve"), [mutateClosing]);
  const closeMonth = useCallback((closingId: string) => mutateClosing(closingId, "close"), [mutateClosing]);
  const reopenMonth = useCallback((closingId: string, reason: string) => mutateClosing(closingId, "reopen", reason), [mutateClosing]);

  const overrideDayStatus = useCallback((recordId: string, status: AttendanceDayStatus) => {
    if (!["normal", "late", "early_leave"].includes(status)) error("管理者が確定できる状態は通常・遅刻・早退です。");
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      if (!isAdministrativeRole(actor.role)) error("管理者だけが状態を変更できます。");
      const before = current.attendanceRecords.find((item) => item.id === recordId);
      if (!before) error("勤怠記録が見つかりません。");
      const targetUser = current.users.find((user) => user.id === before.userId);
      if (!targetUser) error("対象の従業員が見つかりません。");
      const closing = current.monthlyClosings.find((item) => item.userId === before.userId && item.month === before.workDate.slice(0, 7));
      if (!canActor(
        { id: actor.id, role: actor.role, departmentId: actor.departmentId },
        "edit_other_attendance",
        {
          targetUserId: before.userId,
          targetDepartmentId: targetUser.departmentId,
          isLocked: isMonthlyClosingLocked(closing),
        },
      )) {
        error(isMonthlyClosingLocked(closing) ? "月次提出後の勤怠状態は変更できません。先に締め解除してください。" : "この勤怠状態を変更する権限がありません。");
      }
      const after = { ...before, dayStatus: status };
      return {
        ...current,
        attendanceRecords: current.attendanceRecords.map((item) => item.id === recordId ? after : item),
        auditLogs: [audit(actor.id, "attendance_corrected", "attendance_record", recordId, "勤怠状態を管理者が変更しました", before, after), ...current.auditLogs],
      };
    });
  }, [commitState]);

  const addUser = useCallback((input: NewUserInput) => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      const user = validateUserInput(current, input);
      if (!canActor(actor, "manage_employees", { targetDepartmentId: user.departmentId })) {
        error("従業員を追加する権限がありません。");
      }
      if (actor.role === "department_manager" && isAdministrativeRole(user.role)) {
        error("部門管理者は管理者権限を付与できません。");
      }
      const department = current.departments.find((item) => item.id === user.departmentId);
      if (department?.status !== "active") error("有効な部署を選択してください。");
      const userId = identifier("user");
      const createdUser = { ...user, id: userId };
      if (user.role !== "employee") return { ...current, users: [...current.users, createdUser] };
      const month = localDateKey(new Date()).slice(0, 7);
      const closingId = identifier("closing");
      const monthlyClosing: MonthlyClosing = {
        id: closingId,
        userId,
        month,
        status: "draft",
        revision: 0,
        approvalSteps: [{ id: `${closingId}-step-1`, order: 1, approverRole: "manager", status: "pending", actedBy: null, actedAt: null, comment: null }],
        submittedAt: null,
        submittedBy: null,
        approvedAt: null,
        approvedBy: null,
        closedAt: null,
        closedBy: null,
        reopenedAt: null,
        reopenedBy: null,
      };
      const leaveBalance: LeaveBalance = {
        id: identifier("leave-balance"),
        userId,
        grantedOn: user.joinedOn,
        grantedDays: 0,
        usedDays: 0,
      };
      return {
        ...current,
        users: [...current.users, createdUser],
        monthlyClosings: [...current.monthlyClosings, monthlyClosing],
        leaveBalances: [...current.leaveBalances, leaveBalance],
      };
    });
  }, [commitState]);

  const updateUser = useCallback((user: User) => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      const existing = current.users.find((item) => item.id === user.id);
      if (!existing) error("従業員が見つかりません。");
      const normalized = validateUserInput(current, user, existing.id);
      const canManageExisting = canActor(actor, "manage_employees", {
        targetUserId: existing.id,
        targetDepartmentId: existing.departmentId,
      });
      const canManageDestination = canActor(actor, "manage_employees", {
        targetUserId: existing.id,
        targetDepartmentId: normalized.departmentId,
      });
      if (!canManageExisting || !canManageDestination) error("この従業員を編集する権限がありません。");
      if (existing.id === actor.id && (existing.role !== normalized.role || existing.status !== normalized.status)) {
        error("操作中の自分自身の権限または状態は変更できません。");
      }
      if (actor.role === "department_manager" && existing.role !== normalized.role) {
        error("部門管理者は従業員の権限を変更できません。");
      }

      const activeAdministrators = current.users.filter(
        (candidate) => candidate.status === "active" && isAdministrativeRole(candidate.role),
      );
      const removesLastAdministrator =
        existing.status === "active" &&
        isAdministrativeRole(existing.role) &&
        activeAdministrators.length === 1 &&
        (normalized.status !== "active" || !isAdministrativeRole(normalized.role));
      if (removesLastAdministrator) {
        error("最後の有効な管理者を一般社員または利用停止には変更できません。");
      }

      return {
        ...current,
        users: current.users.map((item) => item.id === existing.id ? { ...normalized, id: existing.id } : item),
      };
    });
  }, [commitState]);

  const addDepartment = useCallback((name: string, code: string) => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      if (!canActor(actor, "manage_departments")) error("部署を追加する権限がありません。");
      const normalizedName = name.trim();
      const normalizedCode = code.trim().toUpperCase();
      if (!normalizedName || !normalizedCode) error("部署名とコードを入力してください。");
      if (current.departments.some((department) => department.code.toUpperCase() === normalizedCode)) {
        error("同じ部署コードがすでに登録されています。");
      }
      return {
        ...current,
        departments: [...current.departments, { id: identifier("dept"), name: normalizedName, code: normalizedCode, status: "active" }],
      };
    });
  }, [commitState]);

  const updateDepartment = useCallback((department: Department) => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      if (!canActor(actor, "manage_departments")) error("部署を編集する権限がありません。");
      const existing = current.departments.find((item) => item.id === department.id);
      if (!existing) error("部署が見つかりません。");
      const normalized: Department = {
        ...department,
        id: existing.id,
        name: department.name.trim(),
        code: department.code.trim().toUpperCase(),
      };
      if (!normalized.name || !normalized.code) error("部署名とコードを入力してください。");
      if (
        current.departments.some(
          (candidate) => candidate.id !== existing.id && candidate.code.toUpperCase() === normalized.code,
        )
      ) {
        error("同じ部署コードがすでに登録されています。");
      }
      return {
        ...current,
        departments: current.departments.map((item) => item.id === existing.id ? normalized : item),
      };
    });
  }, [commitState]);

  const addWorkPattern = useCallback((input: WorkPatternInput) => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      if (!canActor(actor, "manage_work_patterns")) error("勤務パターンを追加する権限がありません。");
      const workPattern: WorkPattern = {
        id: identifier("pattern"),
        name: input.name.trim(),
        scheduledStartTime: input.start,
        scheduledEndTime: input.end,
        prescribedWorkMinutes: input.prescribedMinutes,
        scheduledBreakMinutes: 60,
        timezoneOffsetMinutes: 540,
      };
      validateWorkPattern(workPattern);
      return { ...current, workPatterns: [...current.workPatterns, workPattern] };
    });
  }, [commitState]);

  const updateWorkPattern = useCallback((workPattern: WorkPattern) => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      if (!canActor(actor, "manage_work_patterns")) error("勤務パターンを編集する権限がありません。");
      const existing = current.workPatterns.find((item) => item.id === workPattern.id);
      if (!existing) error("勤務パターンが見つかりません。");
      const normalized: WorkPattern = { ...workPattern, id: existing.id, name: workPattern.name.trim() };
      validateWorkPattern(normalized);
      return {
        ...current,
        workPatterns: current.workPatterns.map((item) => item.id === existing.id ? normalized : item),
      };
    });
  }, [commitState]);

  const updateLeaveBalance = useCallback((balance: LeaveBalance) => {
    commitState((current) => {
      if (!current) return current;
      const actor = requireActiveActor(current);
      const existing = current.leaveBalances.find((item) => item.id === balance.id);
      if (!existing) error("有給情報が見つかりません。");
      const targetUser = current.users.find((user) => user.id === existing.userId);
      if (!targetUser || !canActor(
        actor,
        "manage_employees",
        { targetUserId: existing.userId, targetDepartmentId: targetUser.departmentId },
      )) error("この従業員の有給情報を編集する権限がありません。");
      const grantedDays = Number(balance.grantedDays);
      const usedDays = Number(balance.usedDays);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(balance.grantedOn)) error("付与日を正しく入力してください。");
      if (
        !Number.isFinite(grantedDays) ||
        !Number.isFinite(usedDays) ||
        grantedDays < 0 ||
        usedDays < 0 ||
        usedDays > grantedDays ||
        !Number.isInteger(grantedDays * 2) ||
        !Number.isInteger(usedDays * 2)
      ) error("付与・取得日数を0.5日単位で正しく入力してください。");
      const updated: LeaveBalance = { ...existing, grantedOn: balance.grantedOn, grantedDays, usedDays };
      return {
        ...current,
        leaveBalances: current.leaveBalances.map((item) => item.id === existing.id ? updated : item),
      };
    });
  }, [commitState]);

  const resetDemo = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    commitState(() => createDemoState());
  }, [commitState]);

  const value = useMemo<AttendanceContextValue>(() => ({
    state,
    ready: Boolean(state),
    activeUser,
    isAdmin,
    switchRole,
    punch,
    submitCorrection,
    submitLeave,
    submitOther,
    decideRequest,
    submitMonth,
    ensureMonthlyClosing,
    approveMonth,
    closeMonth,
    reopenMonth,
    overrideDayStatus,
    addUser,
    updateUser,
    addDepartment,
    updateDepartment,
    addWorkPattern,
    updateWorkPattern,
    updateLeaveBalance,
    resetDemo,
  }), [state, activeUser, isAdmin, switchRole, punch, submitCorrection, submitLeave, submitOther, decideRequest, submitMonth, ensureMonthlyClosing, approveMonth, closeMonth, reopenMonth, overrideDayStatus, addUser, updateUser, addDepartment, updateDepartment, addWorkPattern, updateWorkPattern, updateLeaveBalance, resetDemo]);

  return <AttendanceContext.Provider value={value}>{children}</AttendanceContext.Provider>;
}

export function useAttendance(): AttendanceContextValue {
  const value = useContext(AttendanceContext);
  if (!value) throw new Error("useAttendance must be used inside AttendanceProvider");
  return value;
}
