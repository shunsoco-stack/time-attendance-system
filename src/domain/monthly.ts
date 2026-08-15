import { approveCurrentStep, createApprovalSteps, resetApprovalSteps } from "./approval";
import { createAuditLog } from "./audit";
import { invariant } from "./errors";
import { assertCan } from "./permissions";
import { assertMonth, ensureTimestamp } from "./time";
import type {
  AuditLog,
  MonthlyClosing,
  MutationContext,
  UserRole,
} from "./types";

export interface CreateMonthlyClosingInput {
  readonly id: string;
  readonly userId: string;
  readonly month: string;
  readonly approverRoles?: readonly UserRole[];
}
export function createMonthlyClosing(input: CreateMonthlyClosingInput): MonthlyClosing {
  assertMonth(input.month);
  return {
    id: input.id,
    userId: input.userId,
    month: input.month,
    status: "draft",
    revision: 0,
    approvalSteps: createApprovalSteps(input.id, input.approverRoles),
    submittedAt: null,
    submittedBy: null,
    approvedAt: null,
    approvedBy: null,
    closedAt: null,
    closedBy: null,
    reopenedAt: null,
    reopenedBy: null,
  };
}

export interface MonthlyClosingTransition {
  readonly closing: MonthlyClosing;
  readonly auditLog: AuditLog;
}

export function submitMonthlyClosing(
  closing: MonthlyClosing,
  context: MutationContext,
  unresolvedIssueCount = 0,
): MonthlyClosingTransition {
  invariant(
    closing.status === "draft" || closing.status === "reopened",
    "INVALID_TRANSITION",
    "Only a draft or reopened month can be submitted.",
  );
  invariant(
    Number.isInteger(unresolvedIssueCount) && unresolvedIssueCount >= 0,
    "INVALID_TRANSITION",
    "Unresolved issue count must be a non-negative integer.",
  );
  invariant(
    unresolvedIssueCount === 0,
    "UNRESOLVED_ATTENDANCE_ISSUES",
    "Resolve attendance issues before monthly submission.",
  );
  assertCan(context.actor, "submit_monthly", { targetUserId: closing.userId });
  ensureTimestamp(context.at);
  const updated: MonthlyClosing = {
    ...closing,
    status: "submitted",
    submittedAt: context.at,
    submittedBy: context.actor.id,
  };
  return {
    closing: updated,
    auditLog: createAuditLog({
      context,
      action: "monthly_submitted",
      entityType: "monthly_closing",
      entityId: closing.id,
      summary: `${closing.month}の勤怠を月次提出`,
      before: closing,
      after: updated,
    }),
  };
}

export function approveMonthlyClosing(
  closing: MonthlyClosing,
  context: MutationContext,
  comment: string | null = null,
): MonthlyClosingTransition {
  invariant(
    closing.status === "submitted",
    "INVALID_TRANSITION",
    "Only a submitted month can be approved.",
  );
  assertCan(context.actor, "approve_monthly", {
    targetUserId: closing.userId,
    targetDepartmentId: context.targetDepartmentId,
  });
  const approval = approveCurrentStep(closing.approvalSteps, context, comment);
  const updated: MonthlyClosing = {
    ...closing,
    approvalSteps: approval.steps,
    status: approval.isComplete ? "approved" : "submitted",
    approvedAt: approval.isComplete ? context.at : null,
    approvedBy: approval.isComplete ? context.actor.id : null,
  };
  return {
    closing: updated,
    auditLog: createAuditLog({
      context,
      action: "monthly_approved",
      entityType: "monthly_closing",
      entityId: closing.id,
      summary: approval.isComplete ? `${closing.month}の勤怠を承認` : "月次承認ステップを完了",
      before: closing,
      after: updated,
    }),
  };
}

export function closeMonthlyClosing(
  closing: MonthlyClosing,
  context: MutationContext,
): MonthlyClosingTransition {
  invariant(
    closing.status === "approved",
    "INVALID_TRANSITION",
    "Only an approved month can be closed.",
  );
  assertCan(context.actor, "close_monthly", {
    targetUserId: closing.userId,
    targetDepartmentId: context.targetDepartmentId,
  });
  ensureTimestamp(context.at);
  const updated: MonthlyClosing = {
    ...closing,
    status: "closed",
    closedAt: context.at,
    closedBy: context.actor.id,
  };
  return {
    closing: updated,
    auditLog: createAuditLog({
      context,
      action: "monthly_closed",
      entityType: "monthly_closing",
      entityId: closing.id,
      summary: `${closing.month}の勤怠を締め`,
      before: closing,
      after: updated,
    }),
  };
}

export function reopenMonthlyClosing(
  closing: MonthlyClosing,
  context: MutationContext,
): MonthlyClosingTransition {
  invariant(
    closing.status === "closed",
    "INVALID_TRANSITION",
    "Only a closed month can be reopened.",
  );
  assertCan(context.actor, "reopen_monthly", {
    targetUserId: closing.userId,
    targetDepartmentId: context.targetDepartmentId,
  });
  ensureTimestamp(context.at);
  const updated: MonthlyClosing = {
    ...closing,
    status: "reopened",
    revision: closing.revision + 1,
    approvalSteps: resetApprovalSteps(closing.approvalSteps),
    submittedAt: null,
    submittedBy: null,
    approvedAt: null,
    approvedBy: null,
    closedAt: null,
    closedBy: null,
    reopenedAt: context.at,
    reopenedBy: context.actor.id,
  };
  return {
    closing: updated,
    auditLog: createAuditLog({
      context,
      action: "monthly_reopened",
      entityType: "monthly_closing",
      entityId: closing.id,
      summary: `${closing.month}の締めを解除`,
      before: closing,
      after: updated,
    }),
  };
}

/** Submitted, approved, and closed periods are read-only until returned/reopened. */
export function isMonthlyClosingLocked(closing: MonthlyClosing | null | undefined): boolean {
  return (
    closing?.status === "submitted" ||
    closing?.status === "approved" ||
    closing?.status === "closed"
  );
}

export function assertMonthEditable(closing: MonthlyClosing | null | undefined): void {
  invariant(
    !isMonthlyClosingLocked(closing),
    "MONTH_LOCKED",
    "Attendance cannot be changed while the month is submitted, approved, or closed.",
  );
}
