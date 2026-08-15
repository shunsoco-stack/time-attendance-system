import { describe, expect, it } from "vitest";
import {
  applyApprovedCorrection,
  approveCorrectionRequest,
  approveMonthlyClosing,
  assertCan,
  attendanceSnapshot,
  calculateAttendance,
  canActor,
  clockIn,
  clockOut,
  closeMonthlyClosing,
  createMonthlyClosing,
  endBreak,
  isMonthlyClosingLocked,
  reopenMonthlyClosing,
  startBreak,
  submitCorrectionRequest,
  submitMonthlyClosing,
  type Actor,
  type AuditLog,
  type MutationContext,
  type WorkPattern,
} from "@/domain";

const employee: Actor = {
  id: "employee-001",
  role: "employee",
  departmentId: "development",
};

const otherEmployee: Actor = {
  id: "employee-002",
  role: "employee",
  departmentId: "sales",
};

const manager: Actor = {
  id: "manager-001",
  role: "manager",
  departmentId: "management",
};

const normalWorkPattern: WorkPattern = {
  id: "normal-work",
  name: "通常勤務",
  scheduledStartTime: "09:00",
  scheduledEndTime: "18:00",
  prescribedWorkMinutes: 480,
  scheduledBreakMinutes: 60,
  timezoneOffsetMinutes: 540,
};

function mutationContext(
  actor: Actor,
  at: string,
  auditId: string,
): MutationContext {
  return { actor, at, auditId };
}

describe("勤怠業務の統合フロー", () => {
  it("打刻から修正承認、月次締め、締め解除まで監査可能な一連の業務を成立させる", () => {
    let attendance = clockIn({
      recordId: "attendance-2026-08-13-001",
      punchId: "punch-clock-in-001",
      userId: employee.id,
      workDate: "2026-08-13",
      timestamp: "2026-08-13T09:00:00+09:00",
      source: "demo",
    });

    attendance = startBreak(attendance, {
      breakId: "break-lunch-001",
      punchId: "punch-break-start-001",
      userId: employee.id,
      timestamp: "2026-08-13T12:00:00+09:00",
      source: "demo",
    });
    attendance = endBreak(attendance, {
      punchId: "punch-break-end-001",
      userId: employee.id,
      timestamp: "2026-08-13T13:00:00+09:00",
      source: "demo",
    });
    attendance = clockOut(attendance, {
      punchId: "punch-clock-out-001",
      userId: employee.id,
      timestamp: "2026-08-13T18:00:00+09:00",
      source: "demo",
    });

    expect(attendance.punches.map((punch) => punch.type)).toEqual([
      "clock_in",
      "break_start",
      "break_end",
      "clock_out",
    ]);
    expect(calculateAttendance(attendance, normalWorkPattern)).toMatchObject({
      workedMinutes: 480,
      overtimeCandidateMinutes: 0,
    });

    const original = attendanceSnapshot(attendance);
    const proposed = {
      ...original,
      clockOutAt: "2026-08-13T18:30:00+09:00",
    };
    const correctionSubmitted = submitCorrectionRequest(
      {
        id: "correction-001",
        userId: employee.id,
        attendanceRecordId: attendance.id,
        original,
        proposed,
        reason: "退勤時刻を誤って打刻したため",
      },
      mutationContext(
        employee,
        "2026-08-13T18:40:00+09:00",
        "audit-correction-submit-001",
      ),
    );

    const correctionApproved = approveCorrectionRequest(
      correctionSubmitted.request,
      mutationContext(
        manager,
        "2026-08-13T18:50:00+09:00",
        "audit-correction-approve-001",
      ),
      "勤務実績を確認済み",
    );
    const correctionApplied = applyApprovedCorrection(
      attendance,
      correctionApproved.request,
      mutationContext(
        manager,
        "2026-08-13T18:51:00+09:00",
        "audit-correction-apply-001",
      ),
    );

    attendance = correctionApplied.record;
    expect(attendance).toMatchObject({
      clockOutAt: proposed.clockOutAt,
      workflowStatus: "completed",
      lastCorrectedBy: manager.id,
    });
    expect(calculateAttendance(attendance, normalWorkPattern)).toMatchObject({
      workedMinutes: 510,
      overtimeCandidateMinutes: 30,
    });

    const monthlyDraft = createMonthlyClosing({
      id: "monthly-2026-08-employee-001",
      userId: employee.id,
      month: "2026-08",
    });
    const monthlySubmitted = submitMonthlyClosing(
      monthlyDraft,
      mutationContext(
        employee,
        "2026-09-01T09:00:00+09:00",
        "audit-monthly-submit-001",
      ),
    );
    const monthlyApproved = approveMonthlyClosing(
      monthlySubmitted.closing,
      mutationContext(
        manager,
        "2026-09-01T09:30:00+09:00",
        "audit-monthly-approve-001",
      ),
      "月間勤怠を確認済み",
    );
    const monthlyClosed = closeMonthlyClosing(
      monthlyApproved.closing,
      mutationContext(
        manager,
        "2026-09-01T09:31:00+09:00",
        "audit-monthly-close-001",
      ),
    );

    expect(monthlyClosed.closing.status).toBe("closed");
    expect(isMonthlyClosingLocked(monthlyClosed.closing)).toBe(true);
    expect(
      canActor(employee, "edit_own_attendance", {
        targetUserId: employee.id,
        isLocked: isMonthlyClosingLocked(monthlyClosed.closing),
      }),
    ).toBe(false);
    expect(() =>
      assertCan(employee, "edit_own_attendance", {
        targetUserId: employee.id,
        isLocked: isMonthlyClosingLocked(monthlyClosed.closing),
      }),
    ).toThrowError(expect.objectContaining({ code: "MONTH_LOCKED" }));

    const monthlyReopened = reopenMonthlyClosing(
      monthlyClosed.closing,
      mutationContext(
        manager,
        "2026-09-02T09:00:00+09:00",
        "audit-monthly-reopen-001",
      ),
    );

    expect(monthlyReopened.closing).toMatchObject({
      status: "reopened",
      revision: 1,
      reopenedBy: manager.id,
    });
    expect(isMonthlyClosingLocked(monthlyReopened.closing)).toBe(false);
    expect(
      canActor(employee, "edit_own_attendance", {
        targetUserId: employee.id,
        isLocked: isMonthlyClosingLocked(monthlyReopened.closing),
      }),
    ).toBe(true);

    const auditLogs: readonly AuditLog[] = [
      correctionSubmitted.auditLog,
      correctionApproved.auditLog,
      correctionApplied.auditLog,
      monthlySubmitted.auditLog,
      monthlyApproved.auditLog,
      monthlyClosed.auditLog,
      monthlyReopened.auditLog,
    ];

    expect(
      auditLogs.map(({ action, actorUserId }) => [action, actorUserId]),
    ).toEqual([
      ["request_submitted", employee.id],
      ["request_approved", manager.id],
      ["attendance_corrected", manager.id],
      ["monthly_submitted", employee.id],
      ["monthly_approved", manager.id],
      ["monthly_closed", manager.id],
      ["monthly_reopened", manager.id],
    ]);
    expect(auditLogs.map((log) => Date.parse(log.occurredAt))).toEqual(
      [...auditLogs]
        .map((log) => Date.parse(log.occurredAt))
        .sort((left, right) => left - right),
    );

    expect(correctionSubmitted.auditLog).toMatchObject({
      before: null,
      after: {
        status: "pending",
        original: { clockOutAt: "2026-08-13T18:00:00+09:00" },
        proposed: { clockOutAt: "2026-08-13T18:30:00+09:00" },
      },
    });
    expect(correctionApproved.auditLog).toMatchObject({
      before: { status: "pending", decidedBy: null },
      after: {
        status: "approved",
        decidedBy: manager.id,
        approvalSteps: [{ status: "approved", actedBy: manager.id }],
      },
    });
    expect(correctionApplied.auditLog).toMatchObject({
      before: { clockOutAt: "2026-08-13T18:00:00+09:00" },
      after: { clockOutAt: "2026-08-13T18:30:00+09:00" },
    });
    expect(monthlySubmitted.auditLog).toMatchObject({
      before: { status: "draft", submittedBy: null },
      after: { status: "submitted", submittedBy: employee.id },
    });
    expect(monthlyApproved.auditLog).toMatchObject({
      before: { status: "submitted", approvedBy: null },
      after: { status: "approved", approvedBy: manager.id },
    });
    expect(monthlyClosed.auditLog).toMatchObject({
      before: { status: "approved", closedBy: null },
      after: { status: "closed", closedBy: manager.id },
    });
    expect(monthlyReopened.auditLog).toMatchObject({
      before: { status: "closed", revision: 0, closedBy: manager.id },
      after: {
        status: "reopened",
        revision: 1,
        closedBy: null,
        reopenedBy: manager.id,
      },
    });
  });

  it("一般社員による他社員データの変更、承認、月次締めを拒否する", () => {
    let otherAttendance = clockIn({
      recordId: "attendance-2026-08-14-002",
      punchId: "punch-clock-in-002",
      userId: otherEmployee.id,
      workDate: "2026-08-14",
      timestamp: "2026-08-14T09:00:00+09:00",
    });
    otherAttendance = clockOut(otherAttendance, {
      punchId: "punch-clock-out-002",
      userId: otherEmployee.id,
      timestamp: "2026-08-14T18:00:00+09:00",
    });

    const original = attendanceSnapshot(otherAttendance);
    const submittedCorrection = submitCorrectionRequest(
      {
        id: "correction-employee-002",
        userId: otherEmployee.id,
        attendanceRecordId: otherAttendance.id,
        original,
        proposed: {
          ...original,
          clockOutAt: "2026-08-14T18:15:00+09:00",
        },
        reason: "実際の退勤時刻へ修正するため",
      },
      mutationContext(
        otherEmployee,
        "2026-08-14T18:20:00+09:00",
        "audit-other-submit",
      ),
    );

    expect(() =>
      approveCorrectionRequest(
        submittedCorrection.request,
        mutationContext(
          employee,
          "2026-08-14T18:30:00+09:00",
          "audit-employee-illegal-approval",
        ),
      ),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));

    const approvedCorrection = approveCorrectionRequest(
      submittedCorrection.request,
      mutationContext(
        manager,
        "2026-08-14T18:31:00+09:00",
        "audit-manager-approval",
      ),
    );
    expect(() =>
      applyApprovedCorrection(
        otherAttendance,
        approvedCorrection.request,
        mutationContext(
          employee,
          "2026-08-14T18:32:00+09:00",
          "audit-employee-illegal-change",
        ),
      ),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));

    const otherMonthlyDraft = createMonthlyClosing({
      id: "monthly-2026-08-employee-002",
      userId: otherEmployee.id,
      month: "2026-08",
    });
    const otherMonthlySubmitted = submitMonthlyClosing(
      otherMonthlyDraft,
      mutationContext(
        otherEmployee,
        "2026-09-01T10:00:00+09:00",
        "audit-other-monthly-submit",
      ),
    );
    const otherMonthlyApproved = approveMonthlyClosing(
      otherMonthlySubmitted.closing,
      mutationContext(
        manager,
        "2026-09-01T10:30:00+09:00",
        "audit-other-monthly-approve",
      ),
    );

    expect(() =>
      closeMonthlyClosing(
        otherMonthlyApproved.closing,
        mutationContext(
          employee,
          "2026-09-01T10:31:00+09:00",
          "audit-employee-illegal-close",
        ),
      ),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));
  });
});
