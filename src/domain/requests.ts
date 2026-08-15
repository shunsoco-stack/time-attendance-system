import {
  attendanceSnapshot,
  deriveWorkflowStatus,
  detectAttendanceIssues,
} from "./attendance";
import { approveCurrentStep, createApprovalSteps, rejectCurrentStep } from "./approval";
import { createAuditLog } from "./audit";
import { invariant } from "./errors";
import { assertCan } from "./permissions";
import { assertDate, compareInstants, ensureTimestamp } from "./time";
import type {
  AttendanceRecord,
  AttendanceSnapshot,
  AuditLog,
  CorrectionRequest,
  LeaveRequest,
  LeaveType,
  MutationContext,
  UserRole,
} from "./types";

function snapshotsEqual(left: AttendanceSnapshot, right: AttendanceSnapshot): boolean {
  if (left.clockInAt !== right.clockInAt || left.clockOutAt !== right.clockOutAt) return false;
  if (left.breaks.length !== right.breaks.length) return false;
  return left.breaks.every((interval, index) => {
    const other = right.breaks[index];
    return (
      other !== undefined &&
      interval.id === other.id &&
      interval.startedAt === other.startedAt &&
      interval.endedAt === other.endedAt
    );
  });
}
function validateCompleteSnapshot(snapshot: AttendanceSnapshot): void {
  invariant(snapshot.clockInAt !== null, "INVALID_TRANSITION", "Corrected clock-in is required.");
  ensureTimestamp(snapshot.clockInAt);
  invariant(snapshot.clockOutAt !== null, "INVALID_TRANSITION", "Corrected clock-out is required.");
  ensureTimestamp(snapshot.clockOutAt);
  invariant(
    compareInstants(snapshot.clockOutAt, snapshot.clockInAt) > 0,
    "INVALID_INTERVAL",
    "Corrected clock-out must be later than clock-in.",
  );
  for (const interval of snapshot.breaks) {
    ensureTimestamp(interval.startedAt);
    invariant(interval.endedAt !== null, "OPEN_BREAK", "Corrected breaks must be completed.");
    ensureTimestamp(interval.endedAt);
    invariant(
      compareInstants(interval.endedAt, interval.startedAt) > 0,
      "INVALID_INTERVAL",
      "Corrected break end must be later than its start.",
    );
  }
  invariant(
    detectAttendanceIssues(snapshot).length === 0,
    "INVALID_INTERVAL",
    "Corrected attendance contains missing, overlapping, or out-of-shift punches.",
  );
}

export interface SubmitCorrectionRequestInput {
  readonly id: string;
  readonly userId: string;
  readonly attendanceRecordId: string;
  readonly original: AttendanceSnapshot;
  readonly proposed: AttendanceSnapshot;
  readonly reason: string;
  readonly approverRoles?: readonly UserRole[];
}

export interface CorrectionRequestTransition {
  readonly request: CorrectionRequest;
  readonly auditLog: AuditLog;
}

export function submitCorrectionRequest(
  input: SubmitCorrectionRequestInput,
  context: MutationContext,
): CorrectionRequestTransition {
  assertCan(context.actor, "submit_own_request", { targetUserId: input.userId });
  ensureTimestamp(context.at);
  invariant(input.reason.trim().length > 0, "EMPTY_REASON", "A correction reason is required.");
  invariant(!snapshotsEqual(input.original, input.proposed), "NO_CHANGES", "The correction has no changes.");
  validateCompleteSnapshot(input.proposed);

  const request: CorrectionRequest = {
    id: input.id,
    userId: input.userId,
    attendanceRecordId: input.attendanceRecordId,
    original: input.original,
    proposed: input.proposed,
    reason: input.reason.trim(),
    status: "pending",
    approvalSteps: createApprovalSteps(input.id, input.approverRoles),
    submittedAt: context.at,
    decidedAt: null,
    decidedBy: null,
  };
  return {
    request,
    auditLog: createAuditLog({
      context,
      action: "request_submitted",
      entityType: "correction_request",
      entityId: request.id,
      summary: "勤怠修正申請を提出",
      before: null,
      after: request,
    }),
  };
}

export function approveCorrectionRequest(
  request: CorrectionRequest,
  context: MutationContext,
  comment: string | null = null,
): CorrectionRequestTransition {
  invariant(request.status === "pending", "INVALID_TRANSITION", "Only pending requests can be approved.");
  assertCan(context.actor, "approve_requests", {
    targetUserId: request.userId,
    targetDepartmentId: context.targetDepartmentId,
  });
  const result = approveCurrentStep(request.approvalSteps, context, comment);
  const updated: CorrectionRequest = {
    ...request,
    approvalSteps: result.steps,
    status: result.isComplete ? "approved" : "pending",
    decidedAt: result.isComplete ? context.at : null,
    decidedBy: result.isComplete ? context.actor.id : null,
  };
  return {
    request: updated,
    auditLog: createAuditLog({
      context,
      action: "request_approved",
      entityType: "correction_request",
      entityId: request.id,
      summary: result.isComplete ? "勤怠修正申請を承認" : "勤怠修正申請の承認ステップを完了",
      before: request,
      after: updated,
    }),
  };
}

export function rejectCorrectionRequest(
  request: CorrectionRequest,
  context: MutationContext,
  reason: string,
): CorrectionRequestTransition {
  invariant(request.status === "pending", "INVALID_TRANSITION", "Only pending requests can be rejected.");
  assertCan(context.actor, "approve_requests", {
    targetUserId: request.userId,
    targetDepartmentId: context.targetDepartmentId,
  });
  const steps = rejectCurrentStep(request.approvalSteps, context, reason);
  const updated: CorrectionRequest = {
    ...request,
    approvalSteps: steps,
    status: "rejected",
    decidedAt: context.at,
    decidedBy: context.actor.id,
  };
  return {
    request: updated,
    auditLog: createAuditLog({
      context,
      action: "request_rejected",
      entityType: "correction_request",
      entityId: request.id,
      summary: "勤怠修正申請を却下",
      before: request,
      after: updated,
    }),
  };
}

export interface ApplyCorrectionResult {
  readonly record: AttendanceRecord;
  readonly auditLog: AuditLog;
}

export function applyApprovedCorrection(
  record: AttendanceRecord,
  request: CorrectionRequest,
  context: MutationContext,
  isMonthLocked = false,
): ApplyCorrectionResult {
  invariant(request.status === "approved", "INVALID_TRANSITION", "Only an approved correction can be applied.");
  invariant(
    request.attendanceRecordId === record.id && request.userId === record.userId,
    "INVALID_TRANSITION",
    "Correction request does not match the attendance record.",
  );
  assertCan(context.actor, "edit_other_attendance", {
    targetUserId: record.userId,
    targetDepartmentId: context.targetDepartmentId,
    isLocked: isMonthLocked,
  });
  validateCompleteSnapshot(request.proposed);
  const before = attendanceSnapshot(record);
  invariant(request.proposed.clockInAt !== null, "INVALID_TRANSITION", "Corrected clock-in is required.");
  const updated: AttendanceRecord = {
    ...record,
    clockInAt: request.proposed.clockInAt,
    clockOutAt: request.proposed.clockOutAt,
    breaks: request.proposed.breaks.map((interval) => ({ ...interval })),
    workflowStatus: deriveWorkflowStatus(request.proposed),
    dayStatus: "normal",
    lastCorrectedAt: context.at,
    lastCorrectedBy: context.actor.id,
  };
  return {
    record: updated,
    auditLog: createAuditLog({
      context,
      action: "attendance_corrected",
      entityType: "attendance_record",
      entityId: record.id,
      summary: "承認済み勤怠修正を反映",
      before,
      after: attendanceSnapshot(updated),
    }),
  };
}

export interface SubmitLeaveRequestInput {
  readonly id: string;
  readonly userId: string;
  readonly type: LeaveType;
  readonly startDate: string;
  readonly endDate: string;
  readonly reason: string;
  readonly approverRoles?: readonly UserRole[];
}

export interface LeaveRequestTransition {
  readonly request: LeaveRequest;
  readonly auditLog: AuditLog;
}

export function submitLeaveRequest(
  input: SubmitLeaveRequestInput,
  context: MutationContext,
): LeaveRequestTransition {
  assertCan(context.actor, "submit_own_request", { targetUserId: input.userId });
  assertDate(input.startDate);
  assertDate(input.endDate);
  invariant(input.endDate >= input.startDate, "INVALID_INTERVAL", "Leave end date must not precede start date.");
  ensureTimestamp(context.at);
  invariant(input.reason.trim().length > 0, "EMPTY_REASON", "A leave reason is required.");
  const request: LeaveRequest = {
    id: input.id,
    userId: input.userId,
    type: input.type,
    startDate: input.startDate,
    endDate: input.endDate,
    reason: input.reason.trim(),
    status: "pending",
    approvalSteps: createApprovalSteps(input.id, input.approverRoles),
    submittedAt: context.at,
    decidedAt: null,
    decidedBy: null,
  };
  return {
    request,
    auditLog: createAuditLog({
      context,
      action: "request_submitted",
      entityType: "leave_request",
      entityId: request.id,
      summary: "休暇申請を提出",
      before: null,
      after: request,
    }),
  };
}

export function approveLeaveRequest(
  request: LeaveRequest,
  context: MutationContext,
  comment: string | null = null,
): LeaveRequestTransition {
  invariant(request.status === "pending", "INVALID_TRANSITION", "Only pending requests can be approved.");
  assertCan(context.actor, "approve_requests", {
    targetUserId: request.userId,
    targetDepartmentId: context.targetDepartmentId,
  });
  const result = approveCurrentStep(request.approvalSteps, context, comment);
  const updated: LeaveRequest = {
    ...request,
    approvalSteps: result.steps,
    status: result.isComplete ? "approved" : "pending",
    decidedAt: result.isComplete ? context.at : null,
    decidedBy: result.isComplete ? context.actor.id : null,
  };
  return {
    request: updated,
    auditLog: createAuditLog({
      context,
      action: "request_approved",
      entityType: "leave_request",
      entityId: request.id,
      summary: result.isComplete ? "休暇申請を承認" : "休暇申請の承認ステップを完了",
      before: request,
      after: updated,
    }),
  };
}

export function rejectLeaveRequest(
  request: LeaveRequest,
  context: MutationContext,
  reason: string,
): LeaveRequestTransition {
  invariant(request.status === "pending", "INVALID_TRANSITION", "Only pending requests can be rejected.");
  assertCan(context.actor, "approve_requests", {
    targetUserId: request.userId,
    targetDepartmentId: context.targetDepartmentId,
  });
  const steps = rejectCurrentStep(request.approvalSteps, context, reason);
  const updated: LeaveRequest = {
    ...request,
    approvalSteps: steps,
    status: "rejected",
    decidedAt: context.at,
    decidedBy: context.actor.id,
  };
  return {
    request: updated,
    auditLog: createAuditLog({
      context,
      action: "request_rejected",
      entityType: "leave_request",
      entityId: request.id,
      summary: "休暇申請を却下",
      before: request,
      after: updated,
    }),
  };
}
