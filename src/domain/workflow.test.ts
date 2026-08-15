import { describe, expect, it } from "vitest";
import {
  applyApprovedCorrection,
  approveCorrectionRequest,
  approveLeaveRequest,
  approveMonthlyClosing,
  can,
  closeMonthlyClosing,
  createMonthlyClosing,
  isMonthlyClosingLocked,
  rejectLeaveRequest,
  reopenMonthlyClosing,
  submitCorrectionRequest,
  submitLeaveRequest,
  submitMonthlyClosing,
  type Actor,
  type AttendanceRecord,
  type AttendanceSnapshot,
  type MutationContext,
} from "./index";

const employee: Actor = {
  id: "employee-1",
  role: "employee",
  departmentId: "development",
};
const manager: Actor = {
  id: "manager-1",
  role: "manager",
  departmentId: "management",
};
const departmentManager: Actor = {
  id: "lead-1",
  role: "department_manager",
  departmentId: "development",
};

function context(
  actor: Actor,
  at: string,
  auditId: string,
  targetDepartmentId?: string,
): MutationContext {
  return { actor, at, auditId, targetDepartmentId };
}

const original: AttendanceSnapshot = {
  clockInAt: "2026-08-12T09:00:00+09:00",
  clockOutAt: null,
  breaks: [],
};
const proposed: AttendanceSnapshot = {
  clockInAt: "2026-08-12T09:00:00+09:00",
  clockOutAt: "2026-08-12T18:00:00+09:00",
  breaks: [
    {
      id: "corrected-break",
      startedAt: "2026-08-12T12:00:00+09:00",
      endedAt: "2026-08-12T13:00:00+09:00",
    },
  ],
};

describe("permissions", () => {
  it("prevents employees from changing others, approving, and closing", () => {
    expect(
      can("employee", "edit_own_attendance", {
        actorUserId: "employee-1",
        targetUserId: "employee-1",
      }),
    ).toBe(true);
    expect(
      can("employee", "edit_own_attendance", {
        actorUserId: "employee-1",
        targetUserId: "employee-2",
      }),
    ).toBe(false);
    expect(can("employee", "edit_other_attendance")).toBe(false);
    expect(can("employee", "approve_requests")).toBe(false);
    expect(can("employee", "close_monthly")).toBe(false);
  });

  it("supports scoped department managers and future administrative roles", () => {
    expect(
      can("department_manager", "approve_requests", {
        actorDepartmentId: "development",
        targetDepartmentId: "development",
      }),
    ).toBe(true);
    expect(
      can("department_manager", "approve_requests", {
        actorDepartmentId: "development",
        targetDepartmentId: "sales",
      }),
    ).toBe(false);
    expect(can("hr", "approve_requests")).toBe(true);
    expect(can("system_admin", "manage_work_patterns")).toBe(true);
    expect(can("manager", "edit_other_attendance", { isLocked: true })).toBe(false);
  });
});
describe("correction approval workflow", () => {
  it("submits, approves and applies a correction with audit history", () => {
    const submitted = submitCorrectionRequest(
      {
        id: "correction-1",
        userId: employee.id,
        attendanceRecordId: "attendance-1",
        original,
        proposed,
        reason: "昨日、退勤を押し忘れたため",
      },
      context(employee, "2026-08-13T09:00:00+09:00", "audit-submit"),
    );
    expect(submitted.request.status).toBe("pending");
    expect(submitted.auditLog).toMatchObject({
      id: "audit-submit",
      action: "request_submitted",
      actorUserId: employee.id,
    });

    expect(() =>
      approveCorrectionRequest(
        submitted.request,
        context(employee, "2026-08-13T10:00:00+09:00", "audit-invalid"),
      ),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));

    const approved = approveCorrectionRequest(
      submitted.request,
      context(manager, "2026-08-13T10:00:00+09:00", "audit-approve"),
      "打刻履歴と整合",
    );
    expect(approved.request.status).toBe("approved");
    expect(approved.request.approvalSteps[0]).toMatchObject({
      status: "approved",
      actedBy: manager.id,
    });

    const record: AttendanceRecord = {
      id: "attendance-1",
      userId: employee.id,
      workDate: "2026-08-12",
      clockInAt: original.clockInAt!,
      clockOutAt: original.clockOutAt,
      breaks: original.breaks,
      punches: [],
      workflowStatus: "working",
      dayStatus: "missing_punch",
    };
    const applied = applyApprovedCorrection(
      record,
      approved.request,
      context(manager, "2026-08-13T10:01:00+09:00", "audit-apply"),
    );
    expect(applied.record).toMatchObject({
      clockOutAt: proposed.clockOutAt,
      workflowStatus: "completed",
      dayStatus: "normal",
      lastCorrectedBy: manager.id,
    });
    expect(applied.auditLog.action).toBe("attendance_corrected");

    expect(() =>
      applyApprovedCorrection(
        record,
        approved.request,
        context(manager, "2026-08-13T10:02:00+09:00", "audit-locked"),
        true,
      ),
    ).toThrowError(expect.objectContaining({ code: "MONTH_LOCKED" }));
  });

  it("supports sequential multi-stage approval without changing the request model", () => {
    const submitted = submitCorrectionRequest(
      {
        id: "correction-multistage",
        userId: employee.id,
        attendanceRecordId: "attendance-1",
        original,
        proposed,
        reason: "退勤打刻漏れ",
        approverRoles: ["manager", "hr"],
      },
      context(employee, "2026-08-13T09:00:00+09:00", "audit-1"),
    );
    const first = approveCorrectionRequest(
      submitted.request,
      context(manager, "2026-08-13T10:00:00+09:00", "audit-2"),
    );
    expect(first.request.status).toBe("pending");
    expect(first.request.approvalSteps.map((step) => step.status)).toEqual([
      "approved",
      "pending",
    ]);

    const hr: Actor = { id: "hr-1", role: "hr", departmentId: "management" };
    const final = approveCorrectionRequest(
      first.request,
      context(hr, "2026-08-13T11:00:00+09:00", "audit-3"),
    );
    expect(final.request.status).toBe("approved");
  });
});

describe("leave requests", () => {
  it("supports approval and rejection", () => {
    const submitted = submitLeaveRequest(
      {
        id: "leave-1",
        userId: employee.id,
        type: "paid_leave",
        startDate: "2026-08-20",
        endDate: "2026-08-20",
        reason: "私用のため",
      },
      context(employee, "2026-08-13T09:00:00+09:00", "leave-submit"),
    );
    const approved = approveLeaveRequest(
      submitted.request,
      context(departmentManager, "2026-08-13T10:00:00+09:00", "leave-approve", "development"),
    );
    expect(approved.request.status).toBe("approved");

    const submittedAgain = submitLeaveRequest(
      {
        id: "leave-2",
        userId: employee.id,
        type: "special_leave",
        startDate: "2026-08-21",
        endDate: "2026-08-21",
        reason: "申請理由",
      },
      context(employee, "2026-08-13T11:00:00+09:00", "leave-submit-2"),
    );
    const rejected = rejectLeaveRequest(
      submittedAgain.request,
      context(manager, "2026-08-13T12:00:00+09:00", "leave-reject"),
      "日程を再確認してください",
    );
    expect(rejected.request.status).toBe("rejected");
    expect(rejected.auditLog.action).toBe("request_rejected");
  });
});

describe("monthly submission, approval and closing", () => {
  it("enforces the complete workflow, lock and manager-only reopen", () => {
    const draft = createMonthlyClosing({
      id: "monthly-2026-08-employee-1",
      userId: employee.id,
      month: "2026-08",
    });
    expect(isMonthlyClosingLocked(draft)).toBe(false);
    expect(() =>
      submitMonthlyClosing(
        draft,
        context(employee, "2026-09-01T09:00:00+09:00", "monthly-invalid"),
        1,
      ),
    ).toThrowError(expect.objectContaining({ code: "UNRESOLVED_ATTENDANCE_ISSUES" }));

    const submitted = submitMonthlyClosing(
      draft,
      context(employee, "2026-09-01T09:00:00+09:00", "monthly-submit"),
    );
    expect(submitted.closing.status).toBe("submitted");
    expect(isMonthlyClosingLocked(submitted.closing)).toBe(true);
    expect(() =>
      approveMonthlyClosing(
        submitted.closing,
        context(employee, "2026-09-01T10:00:00+09:00", "monthly-invalid-approve"),
      ),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));

    const approved = approveMonthlyClosing(
      submitted.closing,
      context(manager, "2026-09-01T10:00:00+09:00", "monthly-approve"),
    );
    expect(approved.closing.status).toBe("approved");
    const closed = closeMonthlyClosing(
      approved.closing,
      context(manager, "2026-09-01T10:01:00+09:00", "monthly-close"),
    );
    expect(closed.closing.status).toBe("closed");
    expect(closed.auditLog.action).toBe("monthly_closed");

    expect(() =>
      reopenMonthlyClosing(
        closed.closing,
        context(employee, "2026-09-02T09:00:00+09:00", "monthly-invalid-reopen"),
      ),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));

    const reopened = reopenMonthlyClosing(
      closed.closing,
      context(manager, "2026-09-02T09:00:00+09:00", "monthly-reopen"),
    );
    expect(reopened.closing).toMatchObject({
      status: "reopened",
      revision: 1,
      reopenedBy: manager.id,
    });
    expect(reopened.closing.approvalSteps[0]?.status).toBe("pending");
    expect(isMonthlyClosingLocked(reopened.closing)).toBe(false);
    expect(reopened.auditLog).toMatchObject({
      action: "monthly_reopened",
      actorUserId: manager.id,
    });
  });

  it("rejects skipped or repeated monthly transitions", () => {
    const draft = createMonthlyClosing({ id: "monthly-2", userId: employee.id, month: "2026-08" });
    expect(() =>
      closeMonthlyClosing(
        draft,
        context(manager, "2026-09-01T09:00:00+09:00", "skip-close"),
      ),
    ).toThrowError(expect.objectContaining({ code: "INVALID_TRANSITION" }));
    const submitted = submitMonthlyClosing(
      draft,
      context(employee, "2026-09-01T09:00:00+09:00", "submit"),
    );
    expect(() =>
      submitMonthlyClosing(
        submitted.closing,
        context(employee, "2026-09-01T09:01:00+09:00", "submit-again"),
      ),
    ).toThrowError(expect.objectContaining({ code: "INVALID_TRANSITION" }));
  });
});
