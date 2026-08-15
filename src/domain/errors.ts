export type DomainErrorCode =
  | "INVALID_DATE"
  | "INVALID_TIME"
  | "INVALID_INTERVAL"
  | "INVALID_WORK_PATTERN"
  | "INVALID_TRANSITION"
  | "DUPLICATE_PUNCH"
  | "MISSING_ATTENDANCE_RECORD"
  | "OPEN_BREAK"
  | "NO_OPEN_BREAK"
  | "OUT_OF_ORDER_PUNCH"
  | "FORBIDDEN"
  | "MONTH_LOCKED"
  | "UNRESOLVED_ATTENDANCE_ISSUES"
  | "EMPTY_REASON"
  | "NO_CHANGES"
  | "APPROVAL_COMPLETE"
  | "WRONG_APPROVER";

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
export function invariant(
  condition: unknown,
  code: DomainErrorCode,
  message: string,
): asserts condition {
  if (!condition) {
    throw new DomainError(code, message);
  }
}
