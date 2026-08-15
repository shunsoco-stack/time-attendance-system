import { describe, expect, it } from "vitest";
import { createMonthlyAttendanceCsv } from "../csv";

describe("createMonthlyAttendanceCsv", () => {
  it("Excelで開けるBOM付きCSVを決定論的に作る", () => {
    const csv = createMonthlyAttendanceCsv([
      {
        employeeNumber: "E-001",
        name: "佐藤, 彩",
        workDays: 20,
        workedMinutes: 9_150,
        overtimeMinutes: 510,
        leaveDays: 1,
      },
    ]);

    expect(csv.startsWith("\uFEFF社員番号")).toBe(true);
    expect(csv).toContain('E-001,"佐藤, 彩",20,152.50,8.50,1');
  });
});
