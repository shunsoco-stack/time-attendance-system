import { DomainError, invariant } from "./errors";
import type { Actor, ApprovalStep, MutationContext, UserRole } from "./types";
import { ensureTimestamp } from "./time";

export function createApprovalSteps(
  entityId: string,
  approverRoles: readonly UserRole[] = ["manager"],
): readonly ApprovalStep[] {
  invariant(approverRoles.length > 0, "INVALID_TRANSITION", "At least one approval step is required.");
  return approverRoles.map((approverRole, index) => ({
    id: `${entityId}:approval:${index + 1}`,
    order: index + 1,
    approverRole,
    status: "pending",
    actedBy: null,
    actedAt: null,
    comment: null,
  }));
}
export function currentApprovalStep(
  steps: readonly ApprovalStep[],
): ApprovalStep | null {
  return [...steps]
    .sort((left, right) => left.order - right.order)
    .find((step) => step.status === "pending") ?? null;
}

export function resetApprovalSteps(steps: readonly ApprovalStep[]): readonly ApprovalStep[] {
  return steps.map((step) => ({
    ...step,
    status: "pending",
    actedBy: null,
    actedAt: null,
    comment: null,
  }));
}

function actorSatisfiesRole(actor: Actor, requiredRole: UserRole): boolean {
  if (actor.role === "system_admin" || actor.role === "hr") return true;
  if (requiredRole === "manager") {
    return actor.role === "manager" || actor.role === "department_manager";
  }
  return actor.role === requiredRole;
}

export interface ApprovalStepResult {
  readonly steps: readonly ApprovalStep[];
  readonly isComplete: boolean;
}

export function approveCurrentStep(
  steps: readonly ApprovalStep[],
  context: MutationContext,
  comment: string | null = null,
): ApprovalStepResult {
  ensureTimestamp(context.at);
  const current = currentApprovalStep(steps);
  if (!current) {
    throw new DomainError("APPROVAL_COMPLETE", "There is no pending approval step.");
  }
  if (!actorSatisfiesRole(context.actor, current.approverRole)) {
    throw new DomainError(
      "WRONG_APPROVER",
      `The current step requires role ${current.approverRole}.`,
    );
  }

  const nextSteps = steps.map((step) =>
    step.id === current.id
      ? {
          ...step,
          status: "approved" as const,
          actedBy: context.actor.id,
          actedAt: context.at,
          comment,
        }
      : step,
  );
  return {
    steps: nextSteps,
    isComplete: nextSteps.every((step) => step.status === "approved"),
  };
}

export function rejectCurrentStep(
  steps: readonly ApprovalStep[],
  context: MutationContext,
  comment: string,
): readonly ApprovalStep[] {
  ensureTimestamp(context.at);
  invariant(comment.trim().length > 0, "EMPTY_REASON", "A rejection reason is required.");
  const current = currentApprovalStep(steps);
  if (!current) {
    throw new DomainError("APPROVAL_COMPLETE", "There is no pending approval step.");
  }
  if (!actorSatisfiesRole(context.actor, current.approverRole)) {
    throw new DomainError(
      "WRONG_APPROVER",
      `The current step requires role ${current.approverRole}.`,
    );
  }
  return steps.map((step) =>
    step.id === current.id
      ? {
          ...step,
          status: "rejected" as const,
          actedBy: context.actor.id,
          actedAt: context.at,
          comment,
        }
      : step,
  );
}
