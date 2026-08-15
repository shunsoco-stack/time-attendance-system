import { act, render, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { calculateAttendance } from "@/domain";
import { AttendanceProvider, useAttendance } from "../attendance-context";
import { createDemoState } from "../demo-data";
import { localDateKey } from "../format";

type AttendanceRuntime = ReturnType<typeof useAttendance>;

let runtime: AttendanceRuntime | null = null;

function RuntimeObserver() {
  const value = useAttendance();
  useEffect(() => {
    runtime = value;
  }, [value]);
  return <output data-testid="ready">{value.ready ? "ready" : "loading"}</output>;
}

async function renderRuntime(): Promise<AttendanceRuntime> {
  render(
    <AttendanceProvider>
      <RuntimeObserver />
    </AttendanceProvider>,
  );
  await waitFor(() => expect(runtime?.ready).toBe(true));
  return runtime!;
}

describe("AttendanceProvider integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
    runtime = null;
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("社員の打刻から管理者承認・月次締めまでを同じruntimeで完了する", async () => {
    const initial = await renderRuntime();
    const today = localDateKey(new Date());
    const instant = (time: string) => new Date(`${today}T${time}:00+09:00`);

    act(() => initial.punch("clock_in", instant("09:00")));
    expect(() => runtime!.punch("clock_in", instant("09:01"))).toThrow("二重打刻");
    expect(runtime!.state!.attendanceRecords.filter((item) => item.userId === runtime!.activeUser!.id && item.workDate === today)).toHaveLength(1);
    act(() => runtime!.punch("break_start", instant("12:00")));
    act(() => runtime!.punch("break_end", instant("12:45")));
    act(() => runtime!.punch("clock_out", instant("18:15")));

    const record = runtime!.state!.attendanceRecords.find(
      (item) => item.userId === runtime!.activeUser!.id && item.workDate === today,
    );
    expect(record).toMatchObject({ workflowStatus: "completed", dayStatus: "normal" });
    expect(record?.breaks).toHaveLength(1);
    const pattern = runtime!.state!.workPatterns.find((item) => item.id === runtime!.activeUser!.workPatternId)!;
    expect(calculateAttendance(record!, pattern)).toMatchObject({
      workedMinutes: 510,
      overtimeCandidateMinutes: 30,
    });

    const month = today.slice(0, 7);
    act(() => runtime!.ensureMonthlyClosing(month));
    act(() => runtime!.submitMonth(month));
    let closing = runtime!.state!.monthlyClosings.find(
      (item) => item.userId === runtime!.activeUser!.id && item.month === month,
    )!;
    expect(closing.status).toBe("submitted");

    act(() => runtime!.switchRole("manager"));
    act(() => runtime!.approveMonth(closing.id));
    closing = runtime!.state!.monthlyClosings.find((item) => item.id === closing.id)!;
    expect(closing.status).toBe("approved");
    act(() => runtime!.closeMonth(closing.id));
    expect(runtime!.state!.monthlyClosings.find((item) => item.id === closing.id)?.status).toBe("closed");
    act(() => runtime!.switchRole("employee"));
    expect(() => runtime!.submitCorrection({
      recordId: record!.id,
      clockInTime: "09:00",
      clockOutTime: "18:30",
      breakEndTimes: {},
      reason: "退勤時刻を修正するため",
    })).toThrow("月次提出後");
    expect(runtime!.state!.correctionRequests.some((request) => request.attendanceRecordId === record!.id)).toBe(false);
    expect(runtime!.state!.auditLogs.map((log) => log.action)).toEqual(
      expect.arrayContaining(["monthly_submitted", "monthly_approved", "monthly_closed"]),
    );
  });

  it("管理者が新規社員を追加すると有給と当月月次を同時に初期化する", async () => {
    await renderRuntime();
    act(() => runtime!.switchRole("manager"));
    const departmentId = runtime!.state!.departments.find((item) => item.status === "active")!.id;
    const workPatternId = runtime!.state!.workPatterns[0]!.id;

    act(() => runtime!.addUser({
      employeeNumber: "E-2001",
      name: "試験 太郎",
      email: "taro.test@example.jp",
      departmentId,
      employmentType: "正社員",
      joinedOn: localDateKey(new Date()),
      workPatternId,
      role: "employee",
      status: "active",
    }));

    const created = runtime!.state!.users.find((user) => user.employeeNumber === "E-2001")!;
    expect(runtime!.state!.leaveBalances).toContainEqual(expect.objectContaining({ userId: created.id, grantedDays: 0, usedDays: 0 }));
    expect(runtime!.state!.monthlyClosings).toContainEqual(expect.objectContaining({ userId: created.id, status: "draft" }));
  });

  it("旧Demo保存値の勤務パターンsnapshotを安全に補完して復元する", async () => {
    const legacy = structuredClone(createDemoState());
    const legacyRecords = legacy.attendanceRecords as Array<{ workPatternSnapshot?: unknown }>;
    legacyRecords.forEach((record, index) => {
      if (index === 0) record.workPatternSnapshot = {};
      else delete record.workPatternSnapshot;
    });
    window.localStorage.setItem("attendance-management-demo-v1", JSON.stringify(legacy));

    await renderRuntime();

    for (const record of runtime!.state!.attendanceRecords) {
      const owner = runtime!.state!.users.find((user) => user.id === record.userId)!;
      expect(record.workPatternSnapshot).toEqual(
        runtime!.state!.workPatterns.find((pattern) => pattern.id === owner.workPatternId),
      );
    }
  });
});
