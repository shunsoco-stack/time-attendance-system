export interface MonthlyCsvRow {
  employeeNumber: string;
  name: string;
  workDays: number;
  workedMinutes: number;
  overtimeMinutes: number;
  leaveDays: number;
}

function escapeCsv(value: string | number): string {
  const text = String(value);
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}

function decimalHours(minutes: number): string {
  return (minutes / 60).toFixed(2);
}

export function createMonthlyAttendanceCsv(rows: MonthlyCsvRow[]): string {
  const header = ["社員番号", "氏名", "勤務日数", "実働時間", "残業時間", "休暇（日）"];
  const body = rows.map((row) => [
    row.employeeNumber,
    row.name,
    row.workDays,
    decimalHours(row.workedMinutes),
    decimalHours(row.overtimeMinutes),
    row.leaveDays,
  ]);
  return `\uFEFF${[header, ...body].map((line) => line.map(escapeCsv).join(",")).join("\r\n")}`;
}
