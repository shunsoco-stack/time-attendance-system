export type UserRole =
  | "employee"
  | "manager"
  | "department_manager"
  | "hr"
  | "system_admin";

export type UserStatus = "active" | "inactive" | "suspended";

export interface User {
  readonly id: string;
  readonly employeeNumber: string;
  readonly name: string;
  readonly email: string;
  readonly departmentId: string;
  readonly employmentType: string;
  readonly joinedOn: string;
  readonly workPatternId: string;
  readonly role: UserRole;
  readonly status: UserStatus;
}

export interface Actor {
  readonly id: string;
  readonly role: UserRole;
  readonly departmentId?: string;
}

export interface Department {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly managerUserId?: string;
  readonly status: "active" | "inactive";
}

/**
 * Local work-pattern times are interpreted with `timezoneOffsetMinutes`.
 * This deliberately avoids depending on the host machine's timezone.
 */
export interface WorkPattern {
  readonly id: string;
  readonly name: string;
  readonly scheduledStartTime: string;
  readonly scheduledEndTime: string;
  readonly prescribedWorkMinutes: number;
  readonly scheduledBreakMinutes: number;
  readonly timezoneOffsetMinutes: number;
}

export type PunchType = "clock_in" | "clock_out" | "break_start" | "break_end";
export type PunchSource = "web" | "mobile" | "demo" | "admin";

export interface AttendancePunch {
  readonly id: string;
  readonly userId: string;
  readonly type: PunchType;
  readonly timestamp: string;
  readonly source: PunchSource;
}

export interface BreakInterval {
  readonly id: string;
  readonly startedAt: string;
  readonly endedAt: string | null;
}

export type AttendanceWorkflowStatus = "working" | "on_break" | "completed";

export type AttendanceDayStatus =
  | "normal"
  | "leave"
  | "absence"
  | "late"
  | "early_leave"
  | "missing_punch";

export interface AttendanceRecord {
  readonly id: string;
  readonly userId: string;
  /** YYYY-MM-DD in the applicable work-pattern timezone. */
  readonly workDate: string;
  readonly clockInAt: string;
  readonly clockOutAt: string | null;
  readonly breaks: readonly BreakInterval[];
  readonly punches: readonly AttendancePunch[];
  readonly workflowStatus: AttendanceWorkflowStatus;
  readonly dayStatus: AttendanceDayStatus;
  /** Captured at clock-in so later setting changes cannot rewrite historical totals. */
  readonly workPatternSnapshot?: WorkPattern;
  readonly lastCorrectedAt?: string;
  readonly lastCorrectedBy?: string;
}

export interface AttendanceSnapshot {
  readonly clockInAt: string | null;
  readonly clockOutAt: string | null;
  readonly breaks: readonly BreakInterval[];
}

export type RequestStatus = "pending" | "approved" | "rejected";
export type ApprovalStepStatus = "pending" | "approved" | "rejected";

/** A sequential step. More steps can be appended without changing request models. */
export interface ApprovalStep {
  readonly id: string;
  readonly order: number;
  readonly approverRole: UserRole;
  readonly status: ApprovalStepStatus;
  readonly actedBy: string | null;
  readonly actedAt: string | null;
  readonly comment: string | null;
}

export interface CorrectionRequest {
  readonly id: string;
  readonly userId: string;
  readonly attendanceRecordId: string;
  readonly original: AttendanceSnapshot;
  readonly proposed: AttendanceSnapshot;
  readonly reason: string;
  readonly status: RequestStatus;
  readonly approvalSteps: readonly ApprovalStep[];
  readonly submittedAt: string;
  readonly decidedAt: string | null;
  readonly decidedBy: string | null;
}

export type LeaveType =
  | "paid_leave"
  | "half_day"
  | "absence"
  | "special_leave";

export interface LeaveRequest {
  readonly id: string;
  readonly userId: string;
  readonly type: LeaveType;
  readonly startDate: string;
  readonly endDate: string;
  readonly reason: string;
  readonly status: RequestStatus;
  readonly approvalSteps: readonly ApprovalStep[];
  readonly submittedAt: string;
  readonly decidedAt: string | null;
  readonly decidedBy: string | null;
}

export type MonthlyClosingStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "closed"
  | "reopened";

export interface MonthlyClosing {
  readonly id: string;
  readonly userId: string;
  /** YYYY-MM */
  readonly month: string;
  readonly status: MonthlyClosingStatus;
  readonly revision: number;
  readonly approvalSteps: readonly ApprovalStep[];
  readonly submittedAt: string | null;
  readonly submittedBy: string | null;
  readonly approvedAt: string | null;
  readonly approvedBy: string | null;
  readonly closedAt: string | null;
  readonly closedBy: string | null;
  readonly reopenedAt: string | null;
  readonly reopenedBy: string | null;
}

export type AuditAction =
  | "attendance_corrected"
  | "request_submitted"
  | "request_approved"
  | "request_rejected"
  | "monthly_submitted"
  | "monthly_approved"
  | "monthly_closed"
  | "monthly_reopened";

export interface AuditLog {
  readonly id: string;
  readonly actorUserId: string;
  readonly occurredAt: string;
  readonly action: AuditAction;
  readonly entityType:
    | "attendance_record"
    | "correction_request"
    | "leave_request"
    | "general_request"
    | "monthly_closing";
  readonly entityId: string;
  readonly summary: string;
  readonly before: unknown;
  readonly after: unknown;
}

export interface MutationContext {
  readonly actor: Actor;
  readonly at: string;
  readonly auditId: string;
  /** Required when a department manager acts on another employee. */
  readonly targetDepartmentId?: string;
}

export interface AttendanceCalculation {
  readonly isComplete: boolean;
  readonly spanMinutes: number | null;
  readonly breakMinutes: number;
  readonly workedMinutes: number | null;
  readonly prescribedMinutes: number;
  readonly overtimeCandidateMinutes: number | null;
  readonly lateCandidateMinutes: number | null;
  readonly earlyLeaveCandidateMinutes: number | null;
  readonly incompleteBreakCount: number;
}

export type AttendanceIssueCode =
  | "missing_clock_in"
  | "missing_clock_out"
  | "missing_break_end"
  | "invalid_break_interval"
  | "break_outside_shift"
  | "overlapping_breaks";

export interface AttendanceIssue {
  readonly code: AttendanceIssueCode;
  readonly message: string;
  readonly severity: "warning" | "error";
  readonly breakId?: string;
}

export type Permission =
  | "view_own_attendance"
  | "view_department_attendance"
  | "view_all_attendance"
  | "edit_own_attendance"
  | "edit_other_attendance"
  | "submit_own_request"
  | "approve_requests"
  | "submit_monthly"
  | "approve_monthly"
  | "close_monthly"
  | "reopen_monthly"
  | "manage_employees"
  | "manage_departments"
  | "manage_work_patterns"
  | "view_audit_logs"
  | "export_attendance";

export interface PermissionContext {
  readonly actorUserId?: string;
  readonly targetUserId?: string;
  readonly actorDepartmentId?: string;
  readonly targetDepartmentId?: string;
  readonly isLocked?: boolean;
}
