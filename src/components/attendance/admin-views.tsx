"use client";

import {
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  FileCheck2,
  FileClock,
  History,
  Inbox,
  LockKeyhole,
  Palmtree,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  TimerReset,
  UserCog,
  UserRoundCheck,
  UserRoundX,
  X,
} from "lucide-react";
import {
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  calculateAttendance,
  can,
  canActor,
  detectAttendanceIssues,
  isMonthlyClosingLocked,
  isAdministrativeRole,
  type AttendanceDayStatus,
  type AttendanceRecord,
  type AttendanceSnapshot,
  type AuditAction,
  type AuditLog,
  type CorrectionRequest,
  type Department,
  type LeaveRequest,
  type LeaveType,
  type MonthlyClosing,
  type MonthlyClosingStatus,
  type RequestStatus,
  type User,
  type UserRole,
  type UserStatus,
  type WorkPattern,
} from "@/domain";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  FeedbackBanner,
  Field,
  Input,
  Modal,
  SegmentedControl,
  Select,
  StatCard,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  useToast,
} from "@/components/ui";
import { useAttendance } from "@/lib/attendance-context";
import { dayStatusLabel, statusTone } from "@/lib/attendance-selectors";
import { createMonthlyAttendanceCsv, type MonthlyCsvRow } from "@/lib/csv";
import type { DemoState, GeneralRequest, LeaveBalance } from "@/lib/demo-data";
import {
  dateTimeFromIso,
  downloadTextFile,
  formatLongDate,
  formatMinutes,
  formatMonthKey,
  localDateKey,
  timeFromIso,
} from "@/lib/format";

const compactGrid: CSSProperties = {
  display: "grid",
  gap: "1rem",
};

const responsiveTwoColumn: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 20rem), 1fr))",
  gap: "1rem",
};

const responsiveThreeColumn: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))",
  gap: "0.75rem",
};

const insetPanel: CSSProperties = {
  minWidth: 0,
  padding: "0.875rem 1rem",
  border: "1px solid var(--ui-border)",
  borderRadius: "var(--ui-radius-md)",
  background: "var(--ui-surface-subtle)",
};

const mutedText: CSSProperties = {
  color: "var(--ui-text-secondary)",
  fontSize: "var(--ui-text-sm)",
};

const monoText: CSSProperties = {
  fontFamily: "var(--ui-font-mono)",
  fontSize: "var(--ui-text-xs)",
};

const roleLabels: Record<UserRole, string> = {
  employee: "一般社員",
  manager: "管理者",
  department_manager: "部門管理者",
  hr: "人事",
  system_admin: "システム管理者",
};

const userStatusLabels: Record<UserStatus, string> = {
  active: "在籍",
  inactive: "退職・非在籍",
  suspended: "利用停止",
};

const requestStatusLabels: Record<RequestStatus, string> = {
  pending: "申請中",
  approved: "承認",
  rejected: "却下",
};

const closingStatusLabels: Record<MonthlyClosingStatus, string> = {
  draft: "未提出",
  submitted: "提出済み",
  approved: "承認済み",
  closed: "締め済み",
  reopened: "締め解除",
};

const leaveTypeLabels: Record<LeaveType, string> = {
  paid_leave: "有給休暇",
  half_day: "半休",
  absence: "欠勤",
  special_leave: "特別休暇",
};

const actionLabels: Record<AuditAction, string> = {
  attendance_corrected: "打刻修正",
  request_submitted: "申請",
  request_approved: "承認",
  request_rejected: "却下",
  monthly_submitted: "月次提出",
  monthly_approved: "月次承認",
  monthly_closed: "月次締め",
  monthly_reopened: "締め解除",
};

const entityLabels: Record<AuditLog["entityType"], string> = {
  attendance_record: "勤怠記録",
  correction_request: "勤怠修正申請",
  leave_request: "休暇申請",
  general_request: "その他申請",
  monthly_closing: "月次勤怠",
};

function requestTone(status: RequestStatus): "warning" | "success" | "danger" {
  if (status === "approved") return "success";
  if (status === "rejected") return "danger";
  return "warning";
}

function closingTone(
  status: MonthlyClosingStatus,
): "neutral" | "info" | "success" | "warning" | "accent" {
  if (status === "closed") return "success";
  if (status === "approved") return "accent";
  if (status === "submitted") return "info";
  if (status === "reopened") return "warning";
  return "neutral";
}

function userStatusTone(status: UserStatus): "success" | "neutral" | "danger" {
  if (status === "active") return "success";
  if (status === "suspended") return "danger";
  return "neutral";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "処理を完了できませんでした。もう一度お試しください。";
}

function PageIntro({
  actions,
  description,
  eyebrow,
  title,
}: {
  actions?: ReactNode;
  description: ReactNode;
  eyebrow: ReactNode;
  title: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="page-heading">
        <p className="page-eyebrow">{eyebrow}</p>
        <h1 className="page-title">{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {actions ? <div className="page-actions no-print">{actions}</div> : null}
    </header>
  );
}

function PageUnavailable({ adminOnly = false }: { adminOnly?: boolean }) {
  return (
    <EmptyState
      icon={adminOnly ? <LockKeyhole /> : <Clock3 />}
      title={adminOnly ? "管理者権限が必要です" : "勤怠データを準備しています"}
      description={
        adminOnly
          ? "この画面は申請承認・月次締めなどの管理権限を持つユーザーだけが利用できます。"
          : "デモデータを安全に読み込んでいます。"
      }
    />
  );
}

function visibleUsersFor(state: DemoState, activeUser: User): User[] {
  if (activeUser.role === "department_manager") {
    return state.users.filter((user) => user.departmentId === activeUser.departmentId);
  }
  return state.users;
}

function safeAttendanceCalculation(
  record: AttendanceRecord,
  user: User | undefined,
  state: DemoState,
) {
  if (!user) return null;
  const pattern = state.workPatterns.find((item) => item.id === user.workPatternId);
  const effectivePattern = record.workPatternSnapshot ?? pattern;
  if (!effectivePattern) return null;
  try {
    return calculateAttendance(record, effectivePattern);
  } catch {
    return null;
  }
}

function approvedLeaveDaysInMonth(state: DemoState, userId: string, month: string): number {
  const start = `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const monthEnd = new Date(year, monthNumber, 0);
  const end = localDateKey(monthEnd);

  return state.leaveRequests
    .filter(
      (request) =>
        request.userId === userId &&
        request.status === "approved" &&
        request.endDate >= start &&
        request.startDate <= end,
    )
    .reduce((total, request) => {
      const clippedStart = request.startDate < start ? start : request.startDate;
      const clippedEnd = request.endDate > end ? end : request.endDate;
      const cursor = new Date(`${clippedStart}T00:00:00`);
      const last = new Date(`${clippedEnd}T00:00:00`);
      let weekdays = 0;
      while (cursor <= last) {
        if (cursor.getDay() !== 0 && cursor.getDay() !== 6) weekdays += 1;
        cursor.setDate(cursor.getDate() + 1);
      }
      return total + (request.type === "half_day" ? weekdays * 0.5 : weekdays);
    }, 0);
}

function monthlyRowFor(state: DemoState, user: User, month: string): MonthlyCsvRow {
  const calculations = state.attendanceRecords
    .filter((record) => record.userId === user.id && record.workDate.startsWith(month))
    .map((record) => safeAttendanceCalculation(record, user, state))
    .filter((calculation) => calculation !== null);

  return {
    employeeNumber: user.employeeNumber,
    name: user.name,
    workDays: calculations.filter((item) => item.workedMinutes !== null && item.workedMinutes > 0).length,
    workedMinutes: calculations.reduce((total, item) => total + (item.workedMinutes ?? 0), 0),
    overtimeMinutes: calculations.reduce(
      (total, item) => total + (item.overtimeCandidateMinutes ?? 0),
      0,
    ),
    leaveDays: approvedLeaveDaysInMonth(state, user.id, month),
  };
}

function SnapshotPanel({
  changedFrom,
  label,
  snapshot,
}: {
  changedFrom?: AttendanceSnapshot;
  label: string;
  snapshot: AttendanceSnapshot;
}) {
  const breakMinutes = snapshot.breaks.reduce((total, interval) => {
    if (!interval.endedAt) return total;
    return total + Math.max(0, Math.floor((new Date(interval.endedAt).getTime() - new Date(interval.startedAt).getTime()) / 60_000));
  }, 0);
  const clockInChanged = changedFrom?.clockInAt !== undefined && changedFrom.clockInAt !== snapshot.clockInAt;
  const clockOutChanged = changedFrom?.clockOutAt !== undefined && changedFrom.clockOutAt !== snapshot.clockOutAt;

  return (
    <section style={insetPanel} aria-label={label}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", marginBottom: "0.75rem" }}>
        <h3 style={{ fontSize: "var(--ui-text-sm)" }}>{label}</h3>
        {changedFrom ? <Badge tone="accent">比較</Badge> : null}
      </div>
      <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.45rem 1rem", margin: 0 }}>
        <dt style={mutedText}>出勤</dt>
        <dd style={{ margin: 0, fontWeight: clockInChanged ? 750 : 600 }}>
          {timeFromIso(snapshot.clockInAt)} {clockInChanged ? <Badge tone="warning">変更</Badge> : null}
        </dd>
        <dt style={mutedText}>退勤</dt>
        <dd style={{ margin: 0, fontWeight: clockOutChanged ? 750 : 600 }}>
          {timeFromIso(snapshot.clockOutAt)} {clockOutChanged ? <Badge tone="warning">変更</Badge> : null}
        </dd>
        <dt style={mutedText}>休憩</dt>
        <dd style={{ margin: 0, fontWeight: 600 }}>{formatMinutes(breakMinutes)}</dd>
      </dl>
    </section>
  );
}

export function AdminDashboardView() {
  const { activeUser, isAdmin, overrideDayStatus, state } = useAttendance();
  const { toast } = useToast();

  if (!state || !activeUser) return <PageUnavailable />;
  if (!isAdmin) return <PageUnavailable adminOnly />;

  const today = localDateKey(new Date());
  const month = today.slice(0, 7);
  const visibleUsers = visibleUsersFor(state, activeUser).filter((user) => user.status === "active");
  const visibleIds = new Set(visibleUsers.map((user) => user.id));
  const todayRecords = state.attendanceRecords.filter(
    (record) => visibleIds.has(record.userId) && record.workDate === today,
  );
  const approvedLeaveUserIds = new Set(
    state.leaveRequests
      .filter(
        (request) =>
          visibleIds.has(request.userId) &&
          request.status === "approved" &&
          request.startDate <= today &&
          request.endDate >= today,
      )
      .map((request) => request.userId),
  );
  const presentUserIds = new Set(todayRecords.map((record) => record.userId));
  const notClockedIn = visibleUsers.filter(
    (user) => !presentUserIds.has(user.id) && !approvedLeaveUserIds.has(user.id),
  );
  const missingRecords = state.attendanceRecords.filter((record) => {
    if (!visibleIds.has(record.userId)) return false;
    if (record.dayStatus === "missing_punch") return true;
    if (record.workDate >= today) return false;
    return detectAttendanceIssues(record).some((issue) => issue.severity === "error");
  });
  const pendingCorrections = state.correctionRequests.filter(
    (request) => visibleIds.has(request.userId) && request.status === "pending",
  );
  const pendingLeaves = state.leaveRequests.filter(
    (request) => visibleIds.has(request.userId) && request.status === "pending",
  );
  const pendingOther = state.generalRequests.filter(
    (request) => visibleIds.has(request.userId) && request.status === "pending",
  );
  const pendingCount = pendingCorrections.length + pendingLeaves.length + pendingOther.length;
  const overtimeMinutes = state.attendanceRecords
    .filter((record) => visibleIds.has(record.userId) && record.workDate.startsWith(month))
    .reduce((total, record) => {
      const user = state.users.find((item) => item.id === record.userId);
      return total + (safeAttendanceCalculation(record, user, state)?.overtimeCandidateMinutes ?? 0);
    }, 0);

  const departmentRows = state.departments
    .filter((department) => department.status === "active")
    .map((department) => {
      const members = visibleUsers.filter((user) => user.departmentId === department.id);
      const memberIds = new Set(members.map((user) => user.id));
      return {
        ...department,
        members: members.length,
        present: todayRecords.filter((record) => memberIds.has(record.userId)).length,
        onLeave: [...approvedLeaveUserIds].filter((id) => memberIds.has(id)).length,
        attention: missingRecords.filter((record) => memberIds.has(record.userId)).length,
      };
    })
    .filter((department) => department.members > 0);
  const statusReviewRows = state.attendanceRecords
    .filter((record) => visibleIds.has(record.userId) && record.workDate.startsWith(month) && record.clockOutAt)
    .sort((left, right) => right.workDate.localeCompare(left.workDate))
    .flatMap((record) => {
      const user = state.users.find((item) => item.id === record.userId);
      const calculation = safeAttendanceCalculation(record, user, state);
      if (!user || !calculation) return [];
      const closing = state.monthlyClosings.find((item) => item.userId === record.userId && item.month === month);
      return [{ record, user, calculation, locked: isMonthlyClosingLocked(closing) }];
    });

  function handleDayStatus(record: AttendanceRecord, status: AttendanceDayStatus) {
    try {
      overrideDayStatus(record.id, status);
      toast({ tone: "success", title: "勤怠状態を更新しました", description: `${formatLongDate(record.workDate)}・${dayStatusLabel[status]}` });
    } catch (caught) {
      toast({ tone: "danger", title: "勤怠状態を更新できませんでした", description: errorMessage(caught) });
    }
  }

  return (
    <div className="section-stack">
      <PageIntro
        eyebrow="管理者ダッシュボード"
        title="今日の勤務状況"
        description={`${formatLongDate(today)}の打刻状況と、対応が必要な申請・打刻漏れをまとめています。`}
      />

      <section className="stats-grid" aria-label="本日の主要指標">
        <StatCard label="本日の出勤者" value={presentUserIds.size} unit="人" icon={<UserRoundCheck />} tone="success" support={`在籍 ${visibleUsers.length}人`} />
        <StatCard label="未出勤" value={notClockedIn.length} unit="人" icon={<UserRoundX />} tone={notClockedIn.length > 0 ? "warning" : "success"} support="休暇者を除く" />
        <StatCard label="休暇" value={approvedLeaveUserIds.size} unit="人" icon={<Palmtree />} tone="info" support="承認済みの休暇" />
        <StatCard label="打刻漏れ" value={missingRecords.length} unit="件" icon={<AlertTriangle />} tone={missingRecords.length > 0 ? "danger" : "success"} support="過去日の未解決分" />
        <StatCard label="未承認申請" value={pendingCount} unit="件" icon={<FileClock />} tone={pendingCount > 0 ? "warning" : "success"} support="修正・休暇・その他" />
        <StatCard label="今月の残業" value={formatMinutes(overtimeMinutes)} icon={<TimerReset />} tone="accent" support="所定時間超過の集計候補" />
      </section>

      {(missingRecords.length > 0 || pendingCount > 0) ? (
        <FeedbackBanner
          tone="warning"
          title="確認が必要な項目があります"
          description={`打刻漏れ ${missingRecords.length}件、未承認申請 ${pendingCount}件です。締め処理の前に内容を確認してください。`}
        />
      ) : (
        <FeedbackBanner tone="success" title="対応待ちの項目はありません" description="現在、打刻漏れと未承認申請はありません。" />
      )}

      <div className="dashboard-grid">
        <Card className="dashboard-span-7" variant="solid">
          <CardHeader>
            <div>
              <CardTitle>部署別勤務状況</CardTitle>
              <CardDescription>在籍人数に対する本日の出勤・休暇状況</CardDescription>
            </div>
            <Building2 aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
          </CardHeader>
          <CardContent>
            <TableContainer label="部署別勤務状況">
              <Table stackedOnMobile>
                <TableHeader>
                  <TableRow>
                    <TableHead>部署</TableHead>
                    <TableHead>在籍</TableHead>
                    <TableHead>出勤</TableHead>
                    <TableHead>休暇</TableHead>
                    <TableHead>要確認</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {departmentRows.map((department) => (
                    <TableRow key={department.id}>
                      <TableCell label="部署"><strong>{department.name}</strong></TableCell>
                      <TableCell label="在籍" numeric>{department.members}人</TableCell>
                      <TableCell label="出勤" numeric>{department.present}人</TableCell>
                      <TableCell label="休暇" numeric>{department.onLeave}人</TableCell>
                      <TableCell label="要確認" numeric>
                        <Badge tone={department.attention > 0 ? "danger" : "neutral"}>{department.attention}件</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Card className="dashboard-span-5" variant="solid">
          <CardHeader>
            <div>
              <CardTitle>打刻漏れ</CardTitle>
              <CardDescription>月次提出前に修正が必要な勤怠</CardDescription>
            </div>
            <AlertTriangle aria-hidden="true" style={{ color: "var(--ui-warning)" }} />
          </CardHeader>
          <CardContent>
            {missingRecords.length === 0 ? (
              <EmptyState compact icon={<CheckCircle2 />} title="打刻漏れはありません" />
            ) : (
              <div style={compactGrid}>
                {missingRecords.slice(0, 5).map((record) => {
                  const user = state.users.find((item) => item.id === record.userId);
                  const issues = detectAttendanceIssues(record);
                  return (
                    <div key={record.id} style={{ ...insetPanel, display: "grid", gap: "0.35rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", alignItems: "center" }}>
                        <strong>{user?.name ?? "不明な社員"}</strong>
                        <Badge tone="danger">要修正</Badge>
                      </div>
                      <span style={mutedText}>{formatLongDate(record.workDate)}</span>
                      <span style={{ ...mutedText, color: "var(--ui-danger)" }}>
                        {issues[0]?.message ?? "打刻状態を確認してください。"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="dashboard-span-12" variant="solid">
          <CardHeader>
            <div>
              <CardTitle>未承認申請</CardTitle>
              <CardDescription>申請日時の新しい順に表示しています</CardDescription>
            </div>
            <FileCheck2 aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
          </CardHeader>
          <CardContent>
            {pendingCount === 0 ? (
              <EmptyState compact icon={<Inbox />} title="未承認申請はありません" />
            ) : (
              <TableContainer label="未承認申請一覧">
                <Table stackedOnMobile>
                  <TableHeader>
                    <TableRow>
                      <TableHead>社員</TableHead>
                      <TableHead>種別</TableHead>
                      <TableHead>内容</TableHead>
                      <TableHead>申請日時</TableHead>
                      <TableHead>状態</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingCorrections.slice(0, 3).map((request) => {
                      const user = state.users.find((item) => item.id === request.userId);
                      const record = state.attendanceRecords.find((item) => item.id === request.attendanceRecordId);
                      return (
                        <TableRow key={request.id}>
                          <TableCell label="社員"><strong>{user?.name ?? "不明"}</strong></TableCell>
                          <TableCell label="種別">勤怠修正</TableCell>
                          <TableCell label="内容" muted>{record ? formatLongDate(record.workDate) : "対象勤怠なし"}</TableCell>
                          <TableCell label="申請日時" muted>{dateTimeFromIso(request.submittedAt)}</TableCell>
                          <TableCell label="状態"><Badge tone="warning">申請中</Badge></TableCell>
                        </TableRow>
                      );
                    })}
                    {pendingLeaves.slice(0, 3).map((request) => {
                      const user = state.users.find((item) => item.id === request.userId);
                      return (
                        <TableRow key={request.id}>
                          <TableCell label="社員"><strong>{user?.name ?? "不明"}</strong></TableCell>
                          <TableCell label="種別">休暇</TableCell>
                          <TableCell label="内容" muted>{leaveTypeLabels[request.type]}・{formatLongDate(request.startDate)}</TableCell>
                          <TableCell label="申請日時" muted>{dateTimeFromIso(request.submittedAt)}</TableCell>
                          <TableCell label="状態"><Badge tone="warning">申請中</Badge></TableCell>
                        </TableRow>
                      );
                    })}
                    {pendingOther.slice(0, 3).map((request) => {
                      const user = state.users.find((item) => item.id === request.userId);
                      return (
                        <TableRow key={request.id}>
                          <TableCell label="社員"><strong>{user?.name ?? "不明"}</strong></TableCell>
                          <TableCell label="種別">その他</TableCell>
                          <TableCell label="内容" muted>{request.title}</TableCell>
                          <TableCell label="申請日時" muted>{dateTimeFromIso(request.submittedAt)}</TableCell>
                          <TableCell label="状態"><Badge tone="warning">申請中</Badge></TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>

        <Card className="dashboard-span-12" variant="solid">
          <CardHeader>
            <div>
              <CardTitle>遅刻・早退候補の確認</CardTitle>
              <CardDescription>勤務パターンとの差分を候補表示し、最終状態は管理者が確定できます。</CardDescription>
            </div>
            <Settings2 aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
          </CardHeader>
          <CardContent>
            {statusReviewRows.length === 0 ? (
              <EmptyState compact icon={<CheckCircle2 />} title="確認対象の勤怠はありません" description="退勤済みの勤怠が記録されると候補を表示します。" />
            ) : (
              <TableContainer label="遅刻・早退候補と最終状態">
                <Table stackedOnMobile>
                  <TableHeader>
                    <TableRow>
                      <TableHead>日付</TableHead>
                      <TableHead>社員</TableHead>
                      <TableHead>出退勤</TableHead>
                      <TableHead>判定候補</TableHead>
                      <TableHead>最終状態</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {statusReviewRows.map(({ record, user, calculation, locked }) => (
                      <TableRow key={record.id}>
                        <TableCell label="日付"><strong>{formatLongDate(record.workDate)}</strong></TableCell>
                        <TableCell label="社員">{user.name}</TableCell>
                        <TableCell label="出退勤">{timeFromIso(record.clockInAt)}–{timeFromIso(record.clockOutAt)}</TableCell>
                        <TableCell label="判定候補">
                          <div className="button-row">
                            {(calculation.lateCandidateMinutes ?? 0) > 0 ? <Badge tone="warning">遅刻 +{formatMinutes(calculation.lateCandidateMinutes ?? 0, true)}</Badge> : null}
                            {(calculation.earlyLeaveCandidateMinutes ?? 0) > 0 ? <Badge tone="warning">早退 +{formatMinutes(calculation.earlyLeaveCandidateMinutes ?? 0, true)}</Badge> : null}
                            {(calculation.lateCandidateMinutes ?? 0) === 0 && (calculation.earlyLeaveCandidateMinutes ?? 0) === 0 ? <Badge tone="neutral">候補なし</Badge> : null}
                          </div>
                        </TableCell>
                        <TableCell label="最終状態" actions>
                          <Select
                            aria-label={`${user.name} ${formatLongDate(record.workDate)}の最終状態`}
                            value={record.dayStatus}
                            disabled={locked}
                            title={locked ? "月次提出後のため、締め解除後に変更できます" : undefined}
                            onChange={(event) => handleDayStatus(record, event.target.value as AttendanceDayStatus)}
                            style={{ minWidth: "9rem" }}
                          >
                            {(["normal", "late", "early_leave"] as AttendanceDayStatus[]).map((status) => (
                              <option key={status} value={status}>{dayStatusLabel[status]}</option>
                            ))}
                          </Select>
                          {locked ? <Badge tone="neutral">ロック中</Badge> : <Badge tone={statusTone(record.dayStatus)}>{dayStatusLabel[record.dayStatus]}</Badge>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type ApprovalCategory = "all" | "correction" | "leave" | "other";
type ApprovalStatusFilter = RequestStatus;
type ApprovalItem =
  | { kind: "correction"; request: CorrectionRequest }
  | { kind: "leave"; request: LeaveRequest }
  | { kind: "other"; request: GeneralRequest };

interface DecisionTarget {
  kind: Exclude<ApprovalCategory, "all">;
  id: string;
  decision: "approved" | "rejected";
  label: string;
}

function ApprovalActions({
  canDecide,
  onDecision,
}: {
  canDecide: boolean;
  onDecision: (decision: "approved" | "rejected") => void;
}) {
  if (!canDecide) return null;
  return (
    <div className="button-row">
      <Button variant="primary" startIcon={<Check />} onClick={() => onDecision("approved")}>
        承認する
      </Button>
      <Button variant="outline" startIcon={<X />} onClick={() => onDecision("rejected")}>
        却下する
      </Button>
    </div>
  );
}

export function ApprovalsView() {
  const { activeUser, decideRequest, isAdmin, state } = useAttendance();
  const { toast } = useToast();
  const [category, setCategory] = useState<ApprovalCategory>("all");
  const [status, setStatus] = useState<ApprovalStatusFilter>("pending");
  const [decisionTarget, setDecisionTarget] = useState<DecisionTarget | null>(null);
  const [decisionComment, setDecisionComment] = useState("");
  const [decisionError, setDecisionError] = useState("");

  if (!state || !activeUser) return <PageUnavailable />;
  if (!isAdmin) return <PageUnavailable adminOnly />;
  const manager = activeUser;

  const visibleUsers = visibleUsersFor(state, activeUser);
  const visibleIds = new Set(visibleUsers.map((user) => user.id));
  const allItems: ApprovalItem[] = [
    ...state.correctionRequests
      .filter((request) => visibleIds.has(request.userId))
      .map((request): ApprovalItem => ({ kind: "correction", request })),
    ...state.leaveRequests
      .filter((request) => visibleIds.has(request.userId))
      .map((request): ApprovalItem => ({ kind: "leave", request })),
    ...state.generalRequests
      .filter((request) => visibleIds.has(request.userId))
      .map((request): ApprovalItem => ({ kind: "other", request })),
  ].sort((left, right) => right.request.submittedAt.localeCompare(left.request.submittedAt));
  const displayedItems = allItems.filter(
    (item) => (category === "all" || item.kind === category) && item.request.status === status,
  );
  const pendingCount = allItems.filter((item) => item.request.status === "pending").length;

  function beginDecision(item: ApprovalItem, decision: "approved" | "rejected") {
    const user = state?.users.find((candidate) => candidate.id === item.request.userId);
    setDecisionComment("");
    setDecisionError("");
    setDecisionTarget({
      kind: item.kind,
      id: item.request.id,
      decision,
      label: `${user?.name ?? "不明な社員"}の${item.kind === "correction" ? "勤怠修正" : item.kind === "leave" ? "休暇" : "その他"}申請`,
    });
  }

  function handleDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decisionTarget) return;
    if (decisionTarget.decision === "rejected" && decisionComment.trim().length < 2) {
      setDecisionError("却下理由を2文字以上で入力してください。");
      return;
    }
    try {
      decideRequest(
        decisionTarget.kind,
        decisionTarget.id,
        decisionTarget.decision,
        decisionComment.trim(),
      );
      toast({
        tone: "success",
        title: decisionTarget.decision === "approved" ? "申請を承認しました" : "申請を却下しました",
        description: decisionTarget.label,
      });
      setDecisionTarget(null);
      setDecisionComment("");
      setDecisionError("");
    } catch (error) {
      const message = errorMessage(error);
      setDecisionError(message);
      toast({ tone: "danger", title: "申請を処理できませんでした", description: message });
    }
  }

  function canDecideFor(user: User | undefined): boolean {
    if (!user) return false;
    return canActor(
      { id: manager.id, role: manager.role, departmentId: manager.departmentId },
      "approve_requests",
      { targetUserId: user.id, targetDepartmentId: user.departmentId },
    );
  }

  return (
    <div className="section-stack">
      <PageIntro
        eyebrow="承認ワークフロー"
        title="申請承認"
        description="元データと変更後データを比較し、申請理由を確認して承認または却下します。"
        actions={<Badge tone={pendingCount > 0 ? "warning" : "success"} dot>{pendingCount}件 未承認</Badge>}
      />

      <Card variant="solid">
        <CardContent style={{ paddingTop: "1.25rem" }}>
          <div style={responsiveTwoColumn}>
            <div>
              <span className="ui-field__label" id="approval-category-label">申請種別</span>
              <div style={{ marginTop: "0.45rem" }}>
                <SegmentedControl
                  label="申請種別"
                  value={category}
                  onValueChange={setCategory}
                  fullWidth
                  options={[
                    { value: "all", label: "すべて" },
                    { value: "correction", label: "勤怠修正" },
                    { value: "leave", label: "休暇" },
                    { value: "other", label: "その他" },
                  ]}
                />
              </div>
            </div>
            <div>
              <span className="ui-field__label">処理状態</span>
              <div style={{ marginTop: "0.45rem" }}>
                <SegmentedControl
                  label="処理状態"
                  value={status}
                  onValueChange={setStatus}
                  fullWidth
                  options={[
                    { value: "pending", label: "申請中" },
                    { value: "approved", label: "承認" },
                    { value: "rejected", label: "却下" },
                  ]}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <section aria-label="申請一覧" aria-live="polite" style={compactGrid}>
        {displayedItems.length === 0 ? (
          <EmptyState
            icon={<Inbox />}
            title="該当する申請はありません"
            description="申請種別または処理状態を切り替えて確認できます。"
          />
        ) : displayedItems.map((item) => {
          const user = state.users.find((candidate) => candidate.id === item.request.userId);
          const department = state.departments.find((candidate) => candidate.id === user?.departmentId);
          const canDecide = item.request.status === "pending" && canDecideFor(user);

          if (item.kind === "correction") {
            const record = state.attendanceRecords.find(
              (candidate) => candidate.id === item.request.attendanceRecordId,
            );
            return (
              <Card key={item.request.id} variant="solid">
                <CardHeader>
                  <div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.5rem" }}>
                      <Badge tone="info">勤怠修正</Badge>
                      <Badge tone={requestTone(item.request.status)} dot>{requestStatusLabels[item.request.status]}</Badge>
                    </div>
                    <CardTitle>{user?.name ?? "不明な社員"}</CardTitle>
                    <CardDescription>
                      {department?.name ?? "部署未設定"} ・ {record ? formatLongDate(record.workDate) : "対象勤怠なし"} ・ {dateTimeFromIso(item.request.submittedAt)}申請
                    </CardDescription>
                  </div>
                  <FileClock aria-hidden="true" style={{ color: "var(--ui-info)" }} />
                </CardHeader>
                <CardContent style={compactGrid}>
                  <div style={responsiveTwoColumn}>
                    <SnapshotPanel label="元データ" snapshot={item.request.original} />
                    <SnapshotPanel label="変更後データ" snapshot={item.request.proposed} changedFrom={item.request.original} />
                  </div>
                  <div style={insetPanel}>
                    <strong style={{ display: "block", fontSize: "var(--ui-text-sm)", marginBottom: "0.35rem" }}>申請理由</strong>
                    <p style={{ ...mutedText, whiteSpace: "pre-wrap" }}>{item.request.reason}</p>
                  </div>
                </CardContent>
                {canDecide ? (
                  <CardFooter>
                    <ApprovalActions canDecide onDecision={(decision) => beginDecision(item, decision)} />
                  </CardFooter>
                ) : null}
              </Card>
            );
          }

          if (item.kind === "leave") {
            return (
              <Card key={item.request.id} variant="solid">
                <CardHeader>
                  <div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.5rem" }}>
                      <Badge tone="accent">休暇</Badge>
                      <Badge tone={requestTone(item.request.status)} dot>{requestStatusLabels[item.request.status]}</Badge>
                    </div>
                    <CardTitle>{user?.name ?? "不明な社員"}</CardTitle>
                    <CardDescription>{department?.name ?? "部署未設定"} ・ {dateTimeFromIso(item.request.submittedAt)}申請</CardDescription>
                  </div>
                  <Palmtree aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
                </CardHeader>
                <CardContent>
                  <dl style={{ ...responsiveThreeColumn, margin: 0 }}>
                    <div style={insetPanel}>
                      <dt style={mutedText}>休暇区分</dt>
                      <dd style={{ margin: "0.25rem 0 0", fontWeight: 700 }}>{leaveTypeLabels[item.request.type]}</dd>
                    </div>
                    <div style={insetPanel}>
                      <dt style={mutedText}>期間</dt>
                      <dd style={{ margin: "0.25rem 0 0", fontWeight: 700 }}>
                        {formatLongDate(item.request.startDate)}
                        {item.request.endDate !== item.request.startDate ? ` 〜 ${formatLongDate(item.request.endDate)}` : ""}
                      </dd>
                    </div>
                    <div style={insetPanel}>
                      <dt style={mutedText}>申請理由</dt>
                      <dd style={{ margin: "0.25rem 0 0", whiteSpace: "pre-wrap" }}>{item.request.reason}</dd>
                    </div>
                  </dl>
                </CardContent>
                {canDecide ? (
                  <CardFooter>
                    <ApprovalActions canDecide onDecision={(decision) => beginDecision(item, decision)} />
                  </CardFooter>
                ) : null}
              </Card>
            );
          }

          return (
            <Card key={item.request.id} variant="solid">
              <CardHeader>
                <div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.5rem" }}>
                    <Badge tone="neutral">その他</Badge>
                    <Badge tone={requestTone(item.request.status)} dot>{requestStatusLabels[item.request.status]}</Badge>
                  </div>
                  <CardTitle>{item.request.title}</CardTitle>
                  <CardDescription>
                    {user?.name ?? "不明な社員"} ・ {department?.name ?? "部署未設定"} ・ {dateTimeFromIso(item.request.submittedAt)}申請
                  </CardDescription>
                </div>
                <BriefcaseBusiness aria-hidden="true" style={{ color: "var(--ui-text-secondary)" }} />
              </CardHeader>
              <CardContent>
                <div style={insetPanel}>
                  <strong style={{ display: "block", fontSize: "var(--ui-text-sm)", marginBottom: "0.35rem" }}>申請内容</strong>
                  <p style={{ ...mutedText, whiteSpace: "pre-wrap" }}>{item.request.detail}</p>
                </div>
              </CardContent>
              {canDecide ? (
                <CardFooter>
                  <ApprovalActions canDecide onDecision={(decision) => beginDecision(item, decision)} />
                </CardFooter>
              ) : null}
            </Card>
          );
        })}
      </section>

      <Modal
        open={Boolean(decisionTarget)}
        onClose={() => {
          setDecisionTarget(null);
          setDecisionComment("");
          setDecisionError("");
        }}
        title={decisionTarget?.decision === "approved" ? "申請を承認" : "申請を却下"}
        description={decisionTarget?.label}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDecisionTarget(null)}>キャンセル</Button>
            <Button
              form="approval-decision-form"
              type="submit"
              variant={decisionTarget?.decision === "rejected" ? "danger" : "primary"}
              startIcon={decisionTarget?.decision === "rejected" ? <X /> : <Check />}
            >
              {decisionTarget?.decision === "rejected" ? "却下を確定" : "承認を確定"}
            </Button>
          </>
        }
      >
        <form id="approval-decision-form" onSubmit={handleDecision} style={compactGrid}>
          <FeedbackBanner
            tone={decisionTarget?.decision === "rejected" ? "warning" : "info"}
            title={decisionTarget?.decision === "rejected" ? "却下理由は申請者へ共有されます" : "承認後、対象データへ反映されます"}
            description={decisionTarget?.decision === "rejected" ? "具体的な確認事項や再申請方法を記載してください。" : "勤怠修正申請の場合は、承認と同時に変更後データが勤怠へ反映されます。"}
          />
          <Field
            label={decisionTarget?.decision === "rejected" ? "却下理由" : "承認コメント"}
            required={decisionTarget?.decision === "rejected"}
            optionalLabel={decisionTarget?.decision === "approved" ? "任意" : undefined}
            error={decisionError || undefined}
          >
            <Textarea
              value={decisionComment}
              minLength={decisionTarget?.decision === "rejected" ? 2 : undefined}
              onChange={(event) => {
                setDecisionComment(event.target.value);
                if (decisionError) setDecisionError("");
              }}
              placeholder={decisionTarget?.decision === "rejected" ? "例：退勤時刻を確認できる資料を添えて再申請してください。" : "確認内容を記録できます。"}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}

type MonthlyOperation = "approve" | "close" | "reopen";

interface MonthlyActionTarget {
  closing: MonthlyClosing;
  operation: MonthlyOperation;
  userName: string;
}

function monthlyOperationCopy(operation: MonthlyOperation) {
  if (operation === "approve") {
    return {
      title: "月次勤怠を承認",
      description: "社員の提出内容を確認済みとして承認します。承認後に締め処理へ進めます。",
      button: "承認を確定",
    };
  }
  if (operation === "close") {
    return {
      title: "月次勤怠を締める",
      description: "締め後は社員が勤怠を変更できません。必要な申請がすべて処理済みか確認してください。",
      button: "締めを確定",
    };
  }
  return {
    title: "月次締めを解除",
    description: "社員が再提出できる状態へ戻します。解除理由は操作履歴へ記録されます。",
    button: "締め解除を確定",
  };
}

export function MonthlyAdminView() {
  const {
    activeUser,
    approveMonth,
    closeMonth,
    isAdmin,
    reopenMonth,
    state,
  } = useAttendance();
  const { toast } = useToast();
  const [month, setMonth] = useState(() => localDateKey(new Date()).slice(0, 7));
  const [actionTarget, setActionTarget] = useState<MonthlyActionTarget | null>(null);
  const [reopenReason, setReopenReason] = useState("");
  const [actionError, setActionError] = useState("");

  if (!state || !activeUser) return <PageUnavailable />;
  if (!isAdmin) return <PageUnavailable adminOnly />;
  const currentState = state;

  const visibleUsers = visibleUsersFor(state, activeUser);
  const visibleUserIds = new Set(visibleUsers.map((user) => user.id));
  const closings = state.monthlyClosings
    .filter((closing) => visibleUserIds.has(closing.userId) && closing.month === month)
    .sort((left, right) => {
      const leftUser = state.users.find((user) => user.id === left.userId);
      const rightUser = state.users.find((user) => user.id === right.userId);
      return (leftUser?.employeeNumber ?? "").localeCompare(rightUser?.employeeNumber ?? "", "ja");
    });
  const submittedCount = closings.filter((closing) => closing.status === "submitted").length;
  const approvedCount = closings.filter((closing) => closing.status === "approved").length;
  const closedCount = closings.filter((closing) => closing.status === "closed").length;
  const waitingCount = closings.filter((closing) => closing.status === "draft" || closing.status === "reopened").length;
  const exportAllowed = can(activeUser.role, "export_attendance");

  function canOperate(closing: MonthlyClosing, operation: MonthlyOperation): boolean {
    const user = state?.users.find((item) => item.id === closing.userId);
    if (!user || !activeUser) return false;
    const permission = operation === "approve" ? "approve_monthly" : operation === "close" ? "close_monthly" : "reopen_monthly";
    return canActor(
      { id: activeUser.id, role: activeUser.role, departmentId: activeUser.departmentId },
      permission,
      { targetUserId: user.id, targetDepartmentId: user.departmentId },
    );
  }

  function beginMonthlyAction(closing: MonthlyClosing, operation: MonthlyOperation) {
    const user = state?.users.find((item) => item.id === closing.userId);
    setActionTarget({ closing, operation, userName: user?.name ?? "不明な社員" });
    setReopenReason("");
    setActionError("");
  }

  function handleMonthlyAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actionTarget) return;
    if (actionTarget.operation === "reopen" && reopenReason.trim().length < 3) {
      setActionError("締め解除理由を3文字以上で入力してください。");
      return;
    }

    try {
      if (actionTarget.operation === "approve") approveMonth(actionTarget.closing.id);
      else if (actionTarget.operation === "close") closeMonth(actionTarget.closing.id);
      else reopenMonth(actionTarget.closing.id, reopenReason.trim());

      const copy = monthlyOperationCopy(actionTarget.operation);
      toast({
        tone: "success",
        title: copy.title.replace("を", "を正常に"),
        description: `${actionTarget.userName}・${formatMonthKey(actionTarget.closing.month)}`,
      });
      setActionTarget(null);
      setReopenReason("");
      setActionError("");
    } catch (error) {
      const message = errorMessage(error);
      setActionError(message);
      toast({ tone: "danger", title: "月次処理を完了できませんでした", description: message });
    }
  }

  function handleCsvExport() {
    try {
      if (!exportAllowed) throw new Error("CSV出力の権限がありません。");
      const rows = visibleUsers
        .filter((user) => user.status === "active" || currentState.attendanceRecords.some((record) => record.userId === user.id && record.workDate.startsWith(month)))
        .map((user) => monthlyRowFor(currentState, user, month));
      const csv = createMonthlyAttendanceCsv(rows);
      downloadTextFile(`勤怠_${month}.csv`, csv, "text/csv;charset=utf-8");
      toast({
        tone: "success",
        title: "CSVを出力しました",
        description: `${formatMonthKey(month)}・${rows.length}名分`,
      });
    } catch (error) {
      toast({ tone: "danger", title: "CSVを出力できませんでした", description: errorMessage(error) });
    }
  }

  const modalCopy = actionTarget ? monthlyOperationCopy(actionTarget.operation) : monthlyOperationCopy("approve");

  return (
    <div className="section-stack">
      <PageIntro
        eyebrow="月次締めワークフロー"
        title="月次勤怠"
        description="社員の月次提出を承認し、確認済みの勤怠を締めます。締め解除は理由とともに操作履歴へ残ります。"
        actions={
          <Button
            variant="outline"
            startIcon={<Download />}
            onClick={handleCsvExport}
            disabled={!exportAllowed}
          >
            CSV出力
          </Button>
        }
      />

      <Card variant="solid">
        <CardHeader>
          <div>
            <CardTitle>締め処理の流れ</CardTitle>
            <CardDescription>各段階を順番に完了すると、勤怠データが変更不可になります。</CardDescription>
          </div>
          <ShieldCheck aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
        </CardHeader>
        <CardContent>
          <ol style={{ ...responsiveThreeColumn, listStyle: "none", margin: 0, padding: 0 }} aria-label="月次締めの手順">
            {[
              ["1", "社員が確認", "打刻漏れ・申請状況を確認"],
              ["2", "月次提出", "社員が対象月を提出"],
              ["3", "管理者承認", "内容と申請を最終確認"],
              ["4", "月次締め", "社員からの変更をロック"],
            ].map(([number, title, description], index) => (
              <li key={number} style={{ ...insetPanel, display: "grid", gridTemplateColumns: "2rem 1fr auto", gap: "0.65rem", alignItems: "center" }}>
                <span style={{ display: "grid", width: "2rem", height: "2rem", placeItems: "center", borderRadius: "50%", background: "var(--ui-accent-soft)", color: "var(--ui-accent)", fontWeight: 750 }} aria-hidden="true">{number}</span>
                <div>
                  <strong style={{ display: "block", fontSize: "var(--ui-text-sm)" }}>{title}</strong>
                  <span style={{ ...mutedText, fontSize: "var(--ui-text-xs)" }}>{description}</span>
                </div>
                {index < 3 ? <ArrowRight aria-hidden="true" size={16} style={{ color: "var(--ui-text-tertiary)" }} /> : <LockKeyhole aria-hidden="true" size={16} style={{ color: "var(--ui-success)" }} />}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <section className="stats-grid" aria-label="月次処理状況">
        <StatCard label="提出待ち" value={waitingCount} unit="名" icon={<FileClock />} tone={waitingCount > 0 ? "warning" : "success"} />
        <StatCard label="承認待ち" value={submittedCount} unit="名" icon={<UserCog />} tone={submittedCount > 0 ? "warning" : "success"} />
        <StatCard label="締め待ち" value={approvedCount} unit="名" icon={<CalendarCheck2 />} tone={approvedCount > 0 ? "info" : "success"} />
        <StatCard label="締め済み" value={closedCount} unit="名" icon={<LockKeyhole />} tone="success" />
      </section>

      <Card variant="solid">
        <CardHeader>
          <div>
            <CardTitle>{formatMonthKey(month)}の締め状況</CardTitle>
            <CardDescription>実働・残業は勤怠記録から決定論的に再集計しています。</CardDescription>
          </div>
          <div style={{ width: "min(100%, 12rem)" }} className="no-print">
            <Field label="対象月" optionalLabel={null}>
              <Input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
            </Field>
          </div>
        </CardHeader>
        <CardContent>
          {closings.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck2 />}
              title="対象月の月次データがありません"
              description="別の月を選択して確認してください。"
            />
          ) : (
            <TableContainer label={`${formatMonthKey(month)}の月次勤怠一覧`}>
              <Table stackedOnMobile>
                <TableHeader>
                  <TableRow>
                    <TableHead>社員</TableHead>
                    <TableHead>部署</TableHead>
                    <TableHead>勤務日数</TableHead>
                    <TableHead>実働</TableHead>
                    <TableHead>残業候補</TableHead>
                    <TableHead>休暇</TableHead>
                    <TableHead>状態</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {closings.map((closing) => {
                    const user = state.users.find((item) => item.id === closing.userId);
                    if (!user) return null;
                    const department = state.departments.find((item) => item.id === user.departmentId);
                    const summary = monthlyRowFor(state, user, month);
                    const unresolvedCount = state.attendanceRecords
                      .filter((record) => record.userId === user.id && record.workDate.startsWith(month))
                      .filter((record) => record.dayStatus === "missing_punch" || detectAttendanceIssues(record).some((issue) => issue.severity === "error"))
                      .length;
                    return (
                      <TableRow key={closing.id}>
                        <TableCell label="社員">
                          <strong style={{ display: "block" }}>{user.name}</strong>
                          <span style={{ ...mutedText, fontSize: "var(--ui-text-xs)" }}>{user.employeeNumber}</span>
                        </TableCell>
                        <TableCell label="部署" muted>{department?.name ?? "未設定"}</TableCell>
                        <TableCell label="勤務日数" numeric>{summary.workDays}日</TableCell>
                        <TableCell label="実働" numeric>{formatMinutes(summary.workedMinutes, true)}</TableCell>
                        <TableCell label="残業候補" numeric>{formatMinutes(summary.overtimeMinutes, true)}</TableCell>
                        <TableCell label="休暇" numeric>{summary.leaveDays}日</TableCell>
                        <TableCell label="状態">
                          <div style={{ display: "grid", justifyItems: "start", gap: "0.3rem" }}>
                            <Badge tone={closingTone(closing.status)} dot>{closingStatusLabels[closing.status]}</Badge>
                            {unresolvedCount > 0 ? <Badge tone="danger">打刻漏れ {unresolvedCount}</Badge> : null}
                          </div>
                        </TableCell>
                        <TableCell label="操作" actions>
                          {closing.status === "submitted" && canOperate(closing, "approve") ? (
                            <Button size="sm" startIcon={<Check />} onClick={() => beginMonthlyAction(closing, "approve")}>承認</Button>
                          ) : closing.status === "approved" && canOperate(closing, "close") ? (
                            <Button size="sm" startIcon={<LockKeyhole />} onClick={() => beginMonthlyAction(closing, "close")}>締め</Button>
                          ) : closing.status === "closed" && canOperate(closing, "reopen") ? (
                            <Button size="sm" variant="outline" startIcon={<RotateCcw />} onClick={() => beginMonthlyAction(closing, "reopen")}>締め解除</Button>
                          ) : (
                            <span style={{ ...mutedText, fontSize: "var(--ui-text-xs)" }}>
                              {closing.status === "draft" || closing.status === "reopened" ? "社員提出待ち" : "操作なし"}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(actionTarget)}
        onClose={() => {
          setActionTarget(null);
          setReopenReason("");
          setActionError("");
        }}
        title={modalCopy.title}
        description={actionTarget ? `${actionTarget.userName}・${formatMonthKey(actionTarget.closing.month)}` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setActionTarget(null)}>キャンセル</Button>
            <Button
              form="monthly-action-form"
              type="submit"
              variant={actionTarget?.operation === "reopen" ? "danger" : "primary"}
              startIcon={actionTarget?.operation === "reopen" ? <RotateCcw /> : actionTarget?.operation === "close" ? <LockKeyhole /> : <Check />}
            >
              {modalCopy.button}
            </Button>
          </>
        }
      >
        <form id="monthly-action-form" onSubmit={handleMonthlyAction} style={compactGrid}>
          <FeedbackBanner
            tone={actionTarget?.operation === "close" || actionTarget?.operation === "reopen" ? "warning" : "info"}
            title={modalCopy.title}
            description={modalCopy.description}
          />
          {actionTarget?.operation === "reopen" ? (
            <Field label="締め解除理由" required error={actionError || undefined}>
              <Textarea
                value={reopenReason}
                minLength={3}
                onChange={(event) => {
                  setReopenReason(event.target.value);
                  if (actionError) setActionError("");
                }}
                placeholder="例：承認済みの勤怠修正を反映するため"
              />
            </Field>
          ) : actionError ? (
            <FeedbackBanner tone="danger" title="処理できません" description={actionError} />
          ) : null}
        </form>
      </Modal>
    </div>
  );
}

type SettingsTab = "employees" | "departments" | "patterns" | "leave-balances";
type NewUserDraft = Omit<User, "id">;

interface WorkPatternEditDraft {
  id: string;
  name: string;
  start: string;
  end: string;
  prescribedMinutes: string;
  breakMinutes: string;
  timezoneOffsetMinutes: number;
}

export function PeopleSettingsView() {
  const {
    activeUser,
    addDepartment,
    addUser,
    addWorkPattern,
    isAdmin,
    state,
    updateDepartment,
    updateLeaveBalance,
    updateUser,
    updateWorkPattern,
  } = useAttendance();
  const { toast } = useToast();
  const [tab, setTab] = useState<SettingsTab>("employees");
  const [search, setSearch] = useState("");
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUser, setNewUser] = useState<NewUserDraft>({
    employeeNumber: "",
    name: "",
    email: "",
    departmentId: "",
    employmentType: "正社員",
    joinedOn: "",
    workPatternId: "",
    role: "employee",
    status: "active",
  });
  const [newUserError, setNewUserError] = useState("");
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [employeeError, setEmployeeError] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [departmentCode, setDepartmentCode] = useState("");
  const [departmentError, setDepartmentError] = useState("");
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [departmentEditError, setDepartmentEditError] = useState("");
  const [patternName, setPatternName] = useState("");
  const [patternStart, setPatternStart] = useState("09:00");
  const [patternEnd, setPatternEnd] = useState("18:00");
  const [patternMinutes, setPatternMinutes] = useState("480");
  const [patternError, setPatternError] = useState("");
  const [editingPattern, setEditingPattern] = useState<WorkPatternEditDraft | null>(null);
  const [patternEditError, setPatternEditError] = useState("");
  const [editingLeaveBalance, setEditingLeaveBalance] = useState<LeaveBalance | null>(null);
  const [leaveBalanceError, setLeaveBalanceError] = useState("");

  if (!state || !activeUser) return <PageUnavailable />;
  if (!isAdmin) return <PageUnavailable adminOnly />;
  const currentState = state;

  const canManageDepartments = can(activeUser.role, "manage_departments");
  const canManagePatterns = can(activeUser.role, "manage_work_patterns");
  const canManageLeaveBalances = can(activeUser.role, "manage_employees");
  const visibleUsers = visibleUsersFor(state, activeUser);
  const normalizedSearch = search.trim().toLocaleLowerCase("ja");
  const filteredUsers = visibleUsers
    .filter((user) => {
      if (!normalizedSearch) return true;
      const department = state.departments.find((item) => item.id === user.departmentId);
      return [user.name, user.employeeNumber, user.email, department?.name ?? ""]
        .some((value) => value.toLocaleLowerCase("ja").includes(normalizedSearch));
    })
    .sort((left, right) => left.employeeNumber.localeCompare(right.employeeNumber, "ja"));
  const settingsOptions: Array<{ value: SettingsTab; label: string; disabled?: boolean }> = [
    { value: "employees", label: "従業員" },
    { value: "departments", label: "部署", disabled: !canManageDepartments },
    { value: "patterns", label: "勤務パターン", disabled: !canManagePatterns },
    { value: "leave-balances", label: "有給管理", disabled: !canManageLeaveBalances },
  ];
  const assignableDepartments = state.departments.filter(
    (department) => department.status === "active" &&
      (activeUser.role !== "department_manager" || department.id === activeUser.departmentId),
  );
  const assignableRoles = (activeUser.role === "department_manager"
    ? ["employee"]
    : Object.keys(roleLabels)) as UserRole[];

  function canEditUser(user: User): boolean {
    return canActor(
      { id: activeUser!.id, role: activeUser!.role, departmentId: activeUser!.departmentId },
      "manage_employees",
      { targetUserId: user.id, targetDepartmentId: user.departmentId },
    );
  }

  function beginUserCreate() {
    const departmentId = assignableDepartments[0]?.id ?? "";
    const workPatternId = currentState.workPatterns[0]?.id ?? "";
    setNewUser({
      employeeNumber: "",
      name: "",
      email: "",
      departmentId,
      employmentType: "正社員",
      joinedOn: localDateKey(new Date()),
      workPatternId,
      role: "employee",
      status: "active",
    });
    setNewUserError("");
    setCreatingUser(true);
  }

  function handleUserAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized: NewUserDraft = {
      ...newUser,
      employeeNumber: newUser.employeeNumber.trim().toUpperCase(),
      name: newUser.name.trim(),
      email: newUser.email.trim(),
      employmentType: newUser.employmentType.trim(),
    };
    if (
      !normalized.name ||
      !normalized.employeeNumber ||
      !normalized.email ||
      !normalized.departmentId ||
      !normalized.employmentType ||
      !normalized.joinedOn ||
      !normalized.workPatternId
    ) {
      setNewUserError("すべての必須項目を入力してください。");
      return;
    }
    if (
      currentState.users.some(
        (user) => user.employeeNumber.trim().toUpperCase() === normalized.employeeNumber,
      )
    ) {
      setNewUserError("同じ社員番号がすでに登録されています。");
      return;
    }
    if (!canActor(
      { id: activeUser!.id, role: activeUser!.role, departmentId: activeUser!.departmentId },
      "manage_employees",
      { targetDepartmentId: normalized.departmentId },
    )) {
      setNewUserError("この部署へ従業員を追加する権限がありません。");
      return;
    }

    try {
      addUser(normalized);
      toast({ tone: "success", title: "従業員を追加しました", description: `${normalized.name}・${normalized.employeeNumber}` });
      setCreatingUser(false);
      setNewUserError("");
    } catch (error) {
      const message = errorMessage(error);
      setNewUserError(message);
      toast({ tone: "danger", title: "従業員を追加できませんでした", description: message });
    }
  }

  function beginUserEdit(user: User) {
    setEmployeeError("");
    setEditingUser({ ...user });
  }

  function handleUserSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser) return;
    if (!editingUser.name.trim() || !editingUser.employeeNumber.trim() || !editingUser.email.trim()) {
      setEmployeeError("氏名、社員番号、メールアドレスを入力してください。");
      return;
    }
    if (
      currentState.users.some(
        (user) => user.id !== editingUser.id &&
          user.employeeNumber.trim().toUpperCase() === editingUser.employeeNumber.trim().toUpperCase(),
      )
    ) {
      setEmployeeError("同じ社員番号がすでに登録されています。");
      return;
    }
    if (!canEditUser(editingUser)) {
      setEmployeeError("この社員を編集する権限がありません。");
      return;
    }

    const activeAdministrators = currentState.users.filter(
      (user) => user.status === "active" && isAdministrativeRole(user.role),
    );
    const original = currentState.users.find((user) => user.id === editingUser.id);
    const removesLastAdministrator =
      original &&
      original.status === "active" &&
      isAdministrativeRole(original.role) &&
      activeAdministrators.length === 1 &&
      (editingUser.status !== "active" || !isAdministrativeRole(editingUser.role));
    if (removesLastAdministrator) {
      setEmployeeError("最後の有効な管理者を一般社員または利用停止には変更できません。");
      return;
    }

    try {
      updateUser({
        ...editingUser,
        name: editingUser.name.trim(),
        employeeNumber: editingUser.employeeNumber.trim(),
        email: editingUser.email.trim(),
        employmentType: editingUser.employmentType.trim(),
      });
      toast({ tone: "success", title: "従業員情報を更新しました", description: editingUser.name.trim() });
      setEditingUser(null);
      setEmployeeError("");
    } catch (error) {
      const message = errorMessage(error);
      setEmployeeError(message);
      toast({ tone: "danger", title: "従業員情報を更新できませんでした", description: message });
    }
  }

  function handleDepartmentAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = departmentName.trim();
    const code = departmentCode.trim().toUpperCase();
    if (!name || !code) {
      setDepartmentError("部署名と部署コードを入力してください。");
      return;
    }
    if (currentState.departments.some((department) => department.code.toUpperCase() === code)) {
      setDepartmentError("同じ部署コードがすでに登録されています。");
      return;
    }
    try {
      addDepartment(name, code);
      toast({ tone: "success", title: "部署を追加しました", description: `${name}（${code}）` });
      setDepartmentName("");
      setDepartmentCode("");
      setDepartmentError("");
    } catch (error) {
      const message = errorMessage(error);
      setDepartmentError(message);
      toast({ tone: "danger", title: "部署を追加できませんでした", description: message });
    }
  }

  function beginDepartmentEdit(department: Department) {
    setEditingDepartment({ ...department });
    setDepartmentEditError("");
  }

  function handleDepartmentEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDepartment) return;
    const name = editingDepartment.name.trim();
    const code = editingDepartment.code.trim().toUpperCase();
    if (!name || !code) {
      setDepartmentEditError("部署名と部署コードを入力してください。");
      return;
    }
    if (
      currentState.departments.some(
        (department) => department.id !== editingDepartment.id && department.code.toUpperCase() === code,
      )
    ) {
      setDepartmentEditError("同じ部署コードがすでに登録されています。");
      return;
    }
    try {
      updateDepartment({ ...editingDepartment, name, code });
      toast({ tone: "success", title: "部署情報を更新しました", description: `${name}（${code}）` });
      setEditingDepartment(null);
      setDepartmentEditError("");
    } catch (error) {
      const message = errorMessage(error);
      setDepartmentEditError(message);
      toast({ tone: "danger", title: "部署情報を更新できませんでした", description: message });
    }
  }

  function handlePatternAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prescribedMinutes = Number(patternMinutes);
    if (!patternName.trim() || !patternStart || !patternEnd || !Number.isInteger(prescribedMinutes) || prescribedMinutes <= 0) {
      setPatternError("名称、開始・終了時刻、所定勤務時間を正しく入力してください。");
      return;
    }
    try {
      addWorkPattern({
        name: patternName.trim(),
        start: patternStart,
        end: patternEnd,
        prescribedMinutes,
      });
      toast({ tone: "success", title: "勤務パターンを追加しました", description: patternName.trim() });
      setPatternName("");
      setPatternStart("09:00");
      setPatternEnd("18:00");
      setPatternMinutes("480");
      setPatternError("");
    } catch (error) {
      const message = errorMessage(error);
      setPatternError(message);
      toast({ tone: "danger", title: "勤務パターンを追加できませんでした", description: message });
    }
  }

  function beginPatternEdit(pattern: WorkPattern) {
    setEditingPattern({
      id: pattern.id,
      name: pattern.name,
      start: pattern.scheduledStartTime,
      end: pattern.scheduledEndTime,
      prescribedMinutes: String(pattern.prescribedWorkMinutes),
      breakMinutes: String(pattern.scheduledBreakMinutes),
      timezoneOffsetMinutes: pattern.timezoneOffsetMinutes,
    });
    setPatternEditError("");
  }

  function handlePatternEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPattern) return;
    const prescribedMinutes = Number(editingPattern.prescribedMinutes);
    const scheduledBreakMinutes = Number(editingPattern.breakMinutes);
    if (
      !editingPattern.name.trim() ||
      !editingPattern.start ||
      !editingPattern.end ||
      !Number.isInteger(prescribedMinutes) ||
      prescribedMinutes <= 0 ||
      prescribedMinutes > 1440 ||
      !Number.isInteger(scheduledBreakMinutes) ||
      scheduledBreakMinutes < 0 ||
      scheduledBreakMinutes > 1440
    ) {
      setPatternEditError("名称、時刻、所定勤務時間、休憩時間を正しく入力してください。");
      return;
    }
    try {
      updateWorkPattern({
        id: editingPattern.id,
        name: editingPattern.name.trim(),
        scheduledStartTime: editingPattern.start,
        scheduledEndTime: editingPattern.end,
        prescribedWorkMinutes: prescribedMinutes,
        scheduledBreakMinutes,
        timezoneOffsetMinutes: editingPattern.timezoneOffsetMinutes,
      });
      toast({ tone: "success", title: "勤務パターンを更新しました", description: editingPattern.name.trim() });
      setEditingPattern(null);
      setPatternEditError("");
    } catch (error) {
      const message = errorMessage(error);
      setPatternEditError(message);
      toast({ tone: "danger", title: "勤務パターンを更新できませんでした", description: message });
    }
  }

  function beginLeaveBalanceEdit(balance: LeaveBalance) {
    setEditingLeaveBalance({ ...balance });
    setLeaveBalanceError("");
  }

  function handleLeaveBalanceEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingLeaveBalance) return;
    const grantedDays = Number(editingLeaveBalance.grantedDays);
    const usedDays = Number(editingLeaveBalance.usedDays);
    if (
      !editingLeaveBalance.grantedOn ||
      !Number.isFinite(grantedDays) ||
      !Number.isFinite(usedDays) ||
      grantedDays < 0 ||
      usedDays < 0 ||
      usedDays > grantedDays ||
      !Number.isInteger(grantedDays * 2) ||
      !Number.isInteger(usedDays * 2)
    ) {
      setLeaveBalanceError("付与日と、0.5日単位の付与・取得日数を確認してください。");
      return;
    }
    try {
      updateLeaveBalance({ ...editingLeaveBalance, grantedDays, usedDays });
      const target = currentState.users.find((user) => user.id === editingLeaveBalance.userId);
      toast({ tone: "success", title: "有給情報を更新しました", description: target?.name });
      setEditingLeaveBalance(null);
      setLeaveBalanceError("");
    } catch (error) {
      const message = errorMessage(error);
      setLeaveBalanceError(message);
      toast({ tone: "danger", title: "有給情報を更新できませんでした", description: message });
    }
  }

  return (
    <div className="section-stack">
      <PageIntro
        eyebrow="組織・勤務設定"
        title="従業員管理"
        description="従業員の所属・勤務設定・権限・利用状態を管理し、部署と勤務パターンを登録します。"
      />

      <SegmentedControl
        label="設定カテゴリ"
        value={tab}
        onValueChange={setTab}
        options={settingsOptions}
      />

      {tab === "employees" ? (
        <Card variant="solid">
          <CardHeader>
            <div>
              <CardTitle>従業員</CardTitle>
              <CardDescription>社員番号、部署、勤務設定、権限、利用状態を確認・編集できます。</CardDescription>
            </div>
            <Button
              size="sm"
              startIcon={<Plus />}
              disabled={assignableDepartments.length === 0 || state.workPatterns.length === 0}
              onClick={beginUserCreate}
            >
              従業員を追加
            </Button>
          </CardHeader>
          <CardContent style={compactGrid}>
            <div style={{ width: "min(100%, 28rem)" }}>
              <Field label="従業員を検索" optionalLabel={null}>
                <Input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="氏名・社員番号・メール・部署"
                />
              </Field>
            </div>
            {filteredUsers.length === 0 ? (
              <EmptyState compact icon={<Search />} title="該当する従業員はいません" description="検索条件を変更してください。" />
            ) : (
              <TableContainer label="従業員一覧">
                <Table stackedOnMobile>
                  <TableHeader>
                    <TableRow>
                      <TableHead>社員</TableHead>
                      <TableHead>部署</TableHead>
                      <TableHead>雇用区分</TableHead>
                      <TableHead>勤務設定</TableHead>
                      <TableHead>権限</TableHead>
                      <TableHead>状態</TableHead>
                      <TableHead>操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((user) => {
                      const department = state.departments.find((item) => item.id === user.departmentId);
                      const pattern = state.workPatterns.find((item) => item.id === user.workPatternId);
                      const editable = canEditUser(user);
                      return (
                        <TableRow key={user.id}>
                          <TableCell label="社員">
                            <strong style={{ display: "block" }}>{user.name}</strong>
                            <span style={{ ...mutedText, fontSize: "var(--ui-text-xs)" }}>{user.employeeNumber} ・ {user.email}</span>
                          </TableCell>
                          <TableCell label="部署">{department?.name ?? "未設定"}</TableCell>
                          <TableCell label="雇用区分">{user.employmentType}</TableCell>
                          <TableCell label="勤務設定">
                            <span style={{ display: "block" }}>{pattern?.name ?? "未設定"}</span>
                            {pattern ? <span style={{ ...mutedText, fontSize: "var(--ui-text-xs)" }}>{pattern.scheduledStartTime}〜{pattern.scheduledEndTime}</span> : null}
                          </TableCell>
                          <TableCell label="権限"><Badge tone={isAdministrativeRole(user.role) ? "accent" : "neutral"}>{roleLabels[user.role]}</Badge></TableCell>
                          <TableCell label="状態"><Badge tone={userStatusTone(user.status)} dot>{userStatusLabels[user.status]}</Badge></TableCell>
                          <TableCell label="操作" actions>
                            <Button size="sm" variant="outline" startIcon={<Settings2 />} disabled={!editable} onClick={() => beginUserEdit(user)}>
                              編集
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "departments" && canManageDepartments ? (
        <div style={responsiveTwoColumn}>
          <Card variant="solid">
            <CardHeader>
              <div>
                <CardTitle>登録済み部署</CardTitle>
                <CardDescription>組織内で使用する部署コードと名称</CardDescription>
              </div>
              <Building2 aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
            </CardHeader>
            <CardContent>
              <TableContainer label="部署一覧">
                <Table stackedOnMobile>
                  <TableHeader>
                    <TableRow>
                      <TableHead>コード</TableHead>
                      <TableHead>部署名</TableHead>
                      <TableHead>所属</TableHead>
                      <TableHead>状態</TableHead>
                      <TableHead>操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {state.departments.map((department) => (
                      <TableRow key={department.id}>
                        <TableCell label="コード"><code style={monoText}>{department.code}</code></TableCell>
                        <TableCell label="部署名"><strong>{department.name}</strong></TableCell>
                        <TableCell label="所属" numeric>{state.users.filter((user) => user.departmentId === department.id && user.status === "active").length}人</TableCell>
                        <TableCell label="状態"><Badge tone={department.status === "active" ? "success" : "neutral"}>{department.status === "active" ? "有効" : "無効"}</Badge></TableCell>
                        <TableCell label="操作" actions>
                          <Button
                            size="sm"
                            variant="outline"
                            startIcon={<Settings2 />}
                            aria-label={`${department.name}を編集`}
                            onClick={() => beginDepartmentEdit(department)}
                          >
                            編集
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>

          <Card variant="solid">
            <CardHeader>
              <div>
                <CardTitle>部署を追加</CardTitle>
                <CardDescription>部署コードは一覧やCSVで識別しやすい短い英数字を推奨します。</CardDescription>
              </div>
              <Plus aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
            </CardHeader>
            <CardContent>
              <form id="department-add-form" onSubmit={handleDepartmentAdd} style={compactGrid}>
                <Field label="部署名" required>
                  <Input value={departmentName} onChange={(event) => { setDepartmentName(event.target.value); setDepartmentError(""); }} placeholder="例：企画部" />
                </Field>
                <Field label="部署コード" required description="半角英数字の短いコード" error={departmentError || undefined}>
                  <Input value={departmentCode} onChange={(event) => { setDepartmentCode(event.target.value.toUpperCase()); setDepartmentError(""); }} maxLength={10} placeholder="例：PLN" />
                </Field>
                <Button type="submit" startIcon={<Plus />}>部署を追加</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "patterns" && canManagePatterns ? (
        <div style={responsiveTwoColumn}>
          <Card variant="solid">
            <CardHeader>
              <div>
                <CardTitle>勤務パターン</CardTitle>
                <CardDescription>遅刻・早退・残業候補の判定基準</CardDescription>
              </div>
              <Clock3 aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
            </CardHeader>
            <CardContent style={compactGrid}>
              {state.workPatterns.map((pattern) => (
                <div key={pattern.id} style={{ ...insetPanel, display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "0.75rem", alignItems: "center" }}>
                  <div>
                    <strong style={{ display: "block" }}>{pattern.name}</strong>
                    <span style={mutedText}>{pattern.scheduledStartTime}〜{pattern.scheduledEndTime} ・ 休憩 {formatMinutes(pattern.scheduledBreakMinutes)}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "0.5rem", flexWrap: "wrap" }}>
                    <Badge tone="outline">所定 {formatMinutes(pattern.prescribedWorkMinutes)}</Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      startIcon={<Settings2 />}
                      aria-label={`${pattern.name}を編集`}
                      onClick={() => beginPatternEdit(pattern)}
                    >
                      編集
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card variant="solid">
            <CardHeader>
              <div>
                <CardTitle>勤務パターンを追加</CardTitle>
                <CardDescription>日跨ぎ勤務は終了時刻が開始時刻以前になる設定で扱えます。</CardDescription>
              </div>
              <Plus aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
            </CardHeader>
            <CardContent>
              <form id="pattern-add-form" onSubmit={handlePatternAdd} className="ui-form-grid">
                <Field label="パターン名" required className="ui-form-span-full">
                  <Input value={patternName} onChange={(event) => { setPatternName(event.target.value); setPatternError(""); }} placeholder="例：早番勤務" />
                </Field>
                <Field label="始業時刻" required>
                  <Input type="time" value={patternStart} onChange={(event) => { setPatternStart(event.target.value); setPatternError(""); }} />
                </Field>
                <Field label="終業時刻" required>
                  <Input type="time" value={patternEnd} onChange={(event) => { setPatternEnd(event.target.value); setPatternError(""); }} />
                </Field>
                <Field label="所定勤務時間（分）" required className="ui-form-span-full" error={patternError || undefined}>
                  <Input type="number" min={1} max={1440} step={15} value={patternMinutes} onChange={(event) => { setPatternMinutes(event.target.value); setPatternError(""); }} />
                </Field>
                <Button type="submit" startIcon={<Plus />} className="ui-form-span-full">勤務パターンを追加</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "leave-balances" && canManageLeaveBalances ? (
        <Card variant="solid">
          <CardHeader>
            <div>
              <CardTitle>有給管理</CardTitle>
              <CardDescription>付与日・付与日数・取得日数・残日数を勤怠システム上の管理値として確認します。</CardDescription>
            </div>
            <Palmtree aria-hidden="true" style={{ color: "var(--ui-accent)" }} />
          </CardHeader>
          <CardContent style={compactGrid}>
            <FeedbackBanner
              tone="info"
              title="管理上の参考値です"
              description="法令に基づく付与計算を自動保証する機能ではありません。付与根拠は就業規則や人事制度と照合してください。"
            />
            <TableContainer label="従業員別の有給管理一覧">
              <Table stackedOnMobile>
                <TableHeader>
                  <TableRow>
                    <TableHead>社員</TableHead>
                    <TableHead>付与日</TableHead>
                    <TableHead>付与日数</TableHead>
                    <TableHead>取得日数</TableHead>
                    <TableHead>残日数</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.leaveBalances
                    .map((balance) => ({ balance, user: state.users.find((user) => user.id === balance.userId) }))
                    .filter((item): item is { balance: LeaveBalance; user: User } => {
                      if (!item.user) return false;
                      return visibleUsers.some((user) => user.id === item.user!.id);
                    })
                    .sort((left, right) => left.user.employeeNumber.localeCompare(right.user.employeeNumber, "ja"))
                    .map(({ balance, user }) => (
                      <TableRow key={balance.id}>
                        <TableCell label="社員"><strong>{user.name}</strong><span style={{ ...mutedText, display: "block" }}>{user.employeeNumber}</span></TableCell>
                        <TableCell label="付与日">{formatLongDate(balance.grantedOn)}</TableCell>
                        <TableCell label="付与日数" numeric>{balance.grantedDays.toFixed(1)}日</TableCell>
                        <TableCell label="取得日数" numeric>{balance.usedDays.toFixed(1)}日</TableCell>
                        <TableCell label="残日数" numeric><Badge tone={balance.grantedDays - balance.usedDays <= 3 ? "warning" : "success"}>{(balance.grantedDays - balance.usedDays).toFixed(1)}日</Badge></TableCell>
                        <TableCell label="操作" actions>
                          <Button size="sm" variant="outline" startIcon={<Settings2 />} onClick={() => beginLeaveBalanceEdit(balance)}>編集</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      ) : null}

      <Modal
        open={creatingUser}
        onClose={() => { setCreatingUser(false); setNewUserError(""); }}
        title="従業員を追加"
        description="所属、勤務設定、権限を含む従業員アカウントを登録します。"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => { setCreatingUser(false); setNewUserError(""); }}>キャンセル</Button>
            <Button form="employee-add-form" type="submit" startIcon={<Plus />}>従業員を追加</Button>
          </>
        }
      >
        <form id="employee-add-form" onSubmit={handleUserAdd} className="ui-form-grid">
          {newUserError ? <FeedbackBanner className="ui-form-span-full" tone="danger" title="入力内容を確認してください" description={newUserError} /> : null}
          <Field label="氏名" required>
            <Input value={newUser.name} onChange={(event) => { setNewUser({ ...newUser, name: event.target.value }); setNewUserError(""); }} autoComplete="name" />
          </Field>
          <Field label="社員番号" required description="組織内で重複しない番号">
            <Input value={newUser.employeeNumber} onChange={(event) => { setNewUser({ ...newUser, employeeNumber: event.target.value.toUpperCase() }); setNewUserError(""); }} autoComplete="off" placeholder="例：E-1201" />
          </Field>
          <Field label="メールアドレス" required className="ui-form-span-full">
            <Input type="email" value={newUser.email} onChange={(event) => { setNewUser({ ...newUser, email: event.target.value }); setNewUserError(""); }} autoComplete="email" placeholder="name@example.jp" />
          </Field>
          <Field label="部署" required>
            <Select value={newUser.departmentId} onChange={(event) => { setNewUser({ ...newUser, departmentId: event.target.value }); setNewUserError(""); }}>
              {assignableDepartments.map((department) => (
                <option key={department.id} value={department.id}>{department.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="雇用区分" required>
            <Input value={newUser.employmentType} onChange={(event) => { setNewUser({ ...newUser, employmentType: event.target.value }); setNewUserError(""); }} placeholder="例：正社員" />
          </Field>
          <Field label="入社日" required>
            <Input type="date" value={newUser.joinedOn} onChange={(event) => { setNewUser({ ...newUser, joinedOn: event.target.value }); setNewUserError(""); }} />
          </Field>
          <Field label="勤務設定" required>
            <Select value={newUser.workPatternId} onChange={(event) => { setNewUser({ ...newUser, workPatternId: event.target.value }); setNewUserError(""); }}>
              {state.workPatterns.map((pattern) => (
                <option key={pattern.id} value={pattern.id}>{pattern.name}（{pattern.scheduledStartTime}〜{pattern.scheduledEndTime}）</option>
              ))}
            </Select>
          </Field>
          <Field label="権限" required description="将来の多段承認に対応できる権限構造です。">
            <Select value={newUser.role} onChange={(event) => { setNewUser({ ...newUser, role: event.target.value as UserRole }); setNewUserError(""); }}>
              {assignableRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
            </Select>
          </Field>
          <Field label="ステータス" required>
            <Select value={newUser.status} onChange={(event) => { setNewUser({ ...newUser, status: event.target.value as UserStatus }); setNewUserError(""); }}>
              {(Object.keys(userStatusLabels) as UserStatus[]).map((statusValue) => <option key={statusValue} value={statusValue}>{userStatusLabels[statusValue]}</option>)}
            </Select>
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingUser)}
        onClose={() => { setEditingUser(null); setEmployeeError(""); }}
        title="従業員情報を編集"
        description={editingUser ? `${editingUser.name}・${editingUser.employeeNumber}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditingUser(null)}>キャンセル</Button>
            <Button form="employee-edit-form" type="submit" startIcon={<Check />}>変更を保存</Button>
          </>
        }
      >
        {editingUser ? (
          <form id="employee-edit-form" onSubmit={handleUserSave} className="ui-form-grid">
            {employeeError ? <FeedbackBanner className="ui-form-span-full" tone="danger" title="入力内容を確認してください" description={employeeError} /> : null}
            <Field label="氏名" required>
              <Input value={editingUser.name} onChange={(event) => { setEditingUser({ ...editingUser, name: event.target.value }); setEmployeeError(""); }} />
            </Field>
            <Field label="社員番号" required>
              <Input value={editingUser.employeeNumber} onChange={(event) => { setEditingUser({ ...editingUser, employeeNumber: event.target.value }); setEmployeeError(""); }} />
            </Field>
            <Field label="メールアドレス" required className="ui-form-span-full">
              <Input type="email" value={editingUser.email} onChange={(event) => { setEditingUser({ ...editingUser, email: event.target.value }); setEmployeeError(""); }} />
            </Field>
            <Field label="部署" required>
              <Select value={editingUser.departmentId} onChange={(event) => setEditingUser({ ...editingUser, departmentId: event.target.value })}>
                {state.departments.filter(
                  (department) =>
                    (department.status === "active" || department.id === editingUser.departmentId) &&
                    (activeUser.role !== "department_manager" || department.id === activeUser.departmentId),
                ).map((department) => (
                  <option key={department.id} value={department.id}>{department.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="雇用区分" required>
              <Input value={editingUser.employmentType} onChange={(event) => setEditingUser({ ...editingUser, employmentType: event.target.value })} placeholder="例：正社員" />
            </Field>
            <Field label="入社日" required>
              <Input type="date" value={editingUser.joinedOn} onChange={(event) => setEditingUser({ ...editingUser, joinedOn: event.target.value })} />
            </Field>
            <Field label="勤務設定" required>
              <Select value={editingUser.workPatternId} onChange={(event) => setEditingUser({ ...editingUser, workPatternId: event.target.value })}>
                {state.workPatterns.map((pattern) => (
                  <option key={pattern.id} value={pattern.id}>{pattern.name}（{pattern.scheduledStartTime}〜{pattern.scheduledEndTime}）</option>
                ))}
              </Select>
            </Field>
            <Field
              label="権限"
              required
              description={
                editingUser.id === activeUser.id
                  ? "操作中の自分自身の権限は、この画面では変更できません。"
                  : activeUser.role === "department_manager"
                    ? "部門管理者は従業員の権限を変更できません。"
                    : "将来の多段承認に対応できる権限構造です。"
              }
            >
              <Select
                value={editingUser.role}
                disabled={editingUser.id === activeUser.id || activeUser.role === "department_manager"}
                onChange={(event) => setEditingUser({ ...editingUser, role: event.target.value as UserRole })}
              >
                {(Object.keys(roleLabels) as UserRole[]).map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
              </Select>
            </Field>
            <Field
              label="ステータス"
              required
              description={editingUser.id === activeUser.id ? "操作中のアカウントは停止できません。" : undefined}
            >
              <Select
                value={editingUser.status}
                disabled={editingUser.id === activeUser.id}
                onChange={(event) => setEditingUser({ ...editingUser, status: event.target.value as UserStatus })}
              >
                {(Object.keys(userStatusLabels) as UserStatus[]).map((statusValue) => <option key={statusValue} value={statusValue}>{userStatusLabels[statusValue]}</option>)}
              </Select>
            </Field>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editingDepartment)}
        onClose={() => { setEditingDepartment(null); setDepartmentEditError(""); }}
        title="部署情報を編集"
        description={editingDepartment ? `${editingDepartment.name}・${editingDepartment.code}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setEditingDepartment(null); setDepartmentEditError(""); }}>キャンセル</Button>
            <Button form="department-edit-form" type="submit" startIcon={<Check />}>変更を保存</Button>
          </>
        }
      >
        {editingDepartment ? (
          <form id="department-edit-form" onSubmit={handleDepartmentEdit} style={compactGrid}>
            {departmentEditError ? <FeedbackBanner tone="danger" title="入力内容を確認してください" description={departmentEditError} /> : null}
            <Field label="部署名" required>
              <Input value={editingDepartment.name} onChange={(event) => { setEditingDepartment({ ...editingDepartment, name: event.target.value }); setDepartmentEditError(""); }} />
            </Field>
            <Field label="部署コード" required description="一覧やCSVで識別する短い英数字">
              <Input value={editingDepartment.code} onChange={(event) => { setEditingDepartment({ ...editingDepartment, code: event.target.value.toUpperCase() }); setDepartmentEditError(""); }} maxLength={10} />
            </Field>
            <Field label="ステータス" required>
              <Select value={editingDepartment.status} onChange={(event) => { setEditingDepartment({ ...editingDepartment, status: event.target.value as Department["status"] }); setDepartmentEditError(""); }}>
                <option value="active">有効</option>
                <option value="inactive">無効</option>
              </Select>
            </Field>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editingPattern)}
        onClose={() => { setEditingPattern(null); setPatternEditError(""); }}
        title="勤務パターンを編集"
        description={editingPattern?.name}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => { setEditingPattern(null); setPatternEditError(""); }}>キャンセル</Button>
            <Button form="pattern-edit-form" type="submit" startIcon={<Check />}>変更を保存</Button>
          </>
        }
      >
        {editingPattern ? (
          <form id="pattern-edit-form" onSubmit={handlePatternEdit} className="ui-form-grid">
            {patternEditError ? <FeedbackBanner className="ui-form-span-full" tone="danger" title="入力内容を確認してください" description={patternEditError} /> : null}
            <Field label="パターン名" required className="ui-form-span-full">
              <Input value={editingPattern.name} onChange={(event) => { setEditingPattern({ ...editingPattern, name: event.target.value }); setPatternEditError(""); }} />
            </Field>
            <Field label="始業時刻" required>
              <Input type="time" value={editingPattern.start} onChange={(event) => { setEditingPattern({ ...editingPattern, start: event.target.value }); setPatternEditError(""); }} />
            </Field>
            <Field label="終業時刻" required>
              <Input type="time" value={editingPattern.end} onChange={(event) => { setEditingPattern({ ...editingPattern, end: event.target.value }); setPatternEditError(""); }} />
            </Field>
            <Field label="所定勤務時間（分）" required>
              <Input type="number" min={1} max={1440} step={15} value={editingPattern.prescribedMinutes} onChange={(event) => { setEditingPattern({ ...editingPattern, prescribedMinutes: event.target.value }); setPatternEditError(""); }} />
            </Field>
            <Field label="予定休憩時間（分）" required description="実際の実働時間は打刻された休憩時間から集計します。">
              <Input type="number" min={0} max={1440} step={15} value={editingPattern.breakMinutes} onChange={(event) => { setEditingPattern({ ...editingPattern, breakMinutes: event.target.value }); setPatternEditError(""); }} />
            </Field>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editingLeaveBalance)}
        onClose={() => { setEditingLeaveBalance(null); setLeaveBalanceError(""); }}
        title="有給情報を編集"
        description={editingLeaveBalance ? state.users.find((user) => user.id === editingLeaveBalance.userId)?.name : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setEditingLeaveBalance(null); setLeaveBalanceError(""); }}>キャンセル</Button>
            <Button form="leave-balance-edit-form" type="submit" startIcon={<Check />}>変更を保存</Button>
          </>
        }
      >
        {editingLeaveBalance ? (
          <form id="leave-balance-edit-form" onSubmit={handleLeaveBalanceEdit} className="ui-form-grid">
            {leaveBalanceError ? <FeedbackBanner className="ui-form-span-full" tone="danger" title="入力内容を確認してください" description={leaveBalanceError} /> : null}
            <Field label="付与日" required className="ui-form-span-full">
              <Input type="date" required value={editingLeaveBalance.grantedOn} onChange={(event) => { setEditingLeaveBalance({ ...editingLeaveBalance, grantedOn: event.target.value }); setLeaveBalanceError(""); }} />
            </Field>
            <Field label="付与日数" required description="0.5日単位">
              <Input type="number" required min={0} max={100} step={0.5} value={editingLeaveBalance.grantedDays} onChange={(event) => { setEditingLeaveBalance({ ...editingLeaveBalance, grantedDays: Number(event.target.value) }); setLeaveBalanceError(""); }} />
            </Field>
            <Field label="取得日数" required description="付与日数を超えない値">
              <Input type="number" required min={0} max={100} step={0.5} value={editingLeaveBalance.usedDays} onChange={(event) => { setEditingLeaveBalance({ ...editingLeaveBalance, usedDays: Number(event.target.value) }); setLeaveBalanceError(""); }} />
            </Field>
            <div className="change-compare ui-form-span-full">
              <div><span>残日数</span><strong>{Math.max(0, editingLeaveBalance.grantedDays - editingLeaveBalance.usedDays).toFixed(1)}日</strong></div>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}

type AuditActionFilter = "all" | AuditAction;

function objectValue(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object" || !(key in value)) return undefined;
  return (value as Record<string, unknown>)[key];
}

function stringValue(value: unknown, key: string): string | undefined {
  const result = objectValue(value, key);
  return typeof result === "string" ? result : undefined;
}

function humanWorkflowStatus(value?: string): string {
  if (!value) return "なし";
  const request = requestStatusLabels[value as RequestStatus];
  if (request) return request;
  const closing = closingStatusLabels[value as MonthlyClosingStatus];
  if (closing) return closing;
  if (value === "working") return "勤務中";
  if (value === "on_break") return "休憩中";
  if (value === "completed") return "退勤済み";
  return value;
}

function auditTargetUserId(log: AuditLog): string | undefined {
  return (
    stringValue(log.after, "userId") ??
    stringValue(log.before, "userId") ??
    stringValue(objectValue(log.after, "after"), "userId") ??
    stringValue(objectValue(log.before, "before"), "userId")
  );
}

function describeAuditChange(log: AuditLog): string {
  const beforeStatus = stringValue(log.before, "status");
  const afterStatus = stringValue(log.after, "status");
  if (beforeStatus || afterStatus) {
    return `${humanWorkflowStatus(beforeStatus)} → ${humanWorkflowStatus(afterStatus)}`;
  }

  const beforeClockIn = stringValue(log.before, "clockInAt");
  const afterClockIn = stringValue(log.after, "clockInAt");
  const beforeClockOut = stringValue(log.before, "clockOutAt");
  const afterClockOut = stringValue(log.after, "clockOutAt");
  if (beforeClockIn || afterClockIn || beforeClockOut || afterClockOut) {
    const changes: string[] = [];
    if (beforeClockIn !== afterClockIn) changes.push(`出勤 ${timeFromIso(beforeClockIn)} → ${timeFromIso(afterClockIn)}`);
    if (beforeClockOut !== afterClockOut) changes.push(`退勤 ${timeFromIso(beforeClockOut)} → ${timeFromIso(afterClockOut)}`);
    return changes.length > 0 ? changes.join(" / ") : "勤怠内容を確認・更新";
  }

  if (log.action === "request_submitted") return "申請データを新規作成";
  return log.summary;
}

function auditTone(action: AuditAction): "neutral" | "info" | "success" | "warning" | "danger" | "accent" {
  if (action === "request_rejected") return "danger";
  if (action === "monthly_reopened") return "warning";
  if (action === "request_approved" || action === "monthly_approved" || action === "monthly_closed") return "success";
  if (action === "attendance_corrected") return "accent";
  if (action === "request_submitted" || action === "monthly_submitted") return "info";
  return "neutral";
}

function jsonDetail(value: unknown): string {
  if (value === null || value === undefined) return "（データなし）";
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

export function AuditLogView() {
  const { activeUser, isAdmin, state } = useAttendance();
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<AuditActionFilter>("all");
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const filteredLogs = useMemo(() => {
    if (!state || !activeUser) return [];
    const visibleIds = new Set(visibleUsersFor(state, activeUser).map((user) => user.id));
    const query = search.trim().toLocaleLowerCase("ja");
    return state.auditLogs
      .filter((log) => {
        const targetUserId = auditTargetUserId(log);
        if (activeUser.role === "department_manager" && targetUserId && !visibleIds.has(targetUserId)) return false;
        if (actionFilter !== "all" && log.action !== actionFilter) return false;
        if (!query) return true;
        const actor = state.users.find((user) => user.id === log.actorUserId);
        return [
          actor?.name ?? "",
          actor?.employeeNumber ?? "",
          log.summary,
          actionLabels[log.action],
          entityLabels[log.entityType],
          log.entityId,
          describeAuditChange(log),
        ].some((value) => value.toLocaleLowerCase("ja").includes(query));
      })
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt));
  }, [actionFilter, activeUser, search, state]);

  if (!state || !activeUser) return <PageUnavailable />;
  if (!isAdmin || !can(activeUser.role, "view_audit_logs")) return <PageUnavailable adminOnly />;

  const actionOptions: Array<{ value: AuditActionFilter; label: string }> = [
    { value: "all", label: "すべての操作" },
    ...(Object.keys(actionLabels) as AuditAction[]).map((action) => ({ value: action, label: actionLabels[action] })),
  ];

  return (
    <div className="section-stack">
      <PageIntro
        eyebrow="Audit Log"
        title="操作履歴"
        description="誰が、いつ、何を、どのように変更したかを時系列で確認できます。"
        actions={<Badge tone="outline">{filteredLogs.length}件</Badge>}
      />

      <FeedbackBanner
        tone="info"
        title="履歴は追跡可能な記録として保持されます"
        description="打刻修正、申請、承認・却下、月次提出・締め・締め解除を記録しています。"
      />

      <Card variant="solid">
        <CardContent style={{ paddingTop: "1.25rem" }}>
          <div className="filter-row">
            <Field label="履歴を検索" optionalLabel={null} style={{ flex: "2 1 20rem" }}>
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="操作者・対象・操作内容"
              />
            </Field>
            <Field label="操作種別" optionalLabel={null} style={{ flex: "1 1 14rem" }}>
              <Select value={actionFilter} onChange={(event) => setActionFilter(event.target.value as AuditActionFilter)}>
                {actionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Select>
            </Field>
          </div>
        </CardContent>
      </Card>

      {filteredLogs.length === 0 ? (
        <EmptyState icon={<History />} title="該当する操作履歴はありません" description="検索条件または操作種別を変更してください。" />
      ) : (
        <Card variant="solid">
          <CardContent style={{ paddingTop: "1.25rem" }}>
            <TableContainer label="操作履歴一覧">
              <Table stackedOnMobile>
                <TableHeader>
                  <TableRow>
                    <TableHead>日時</TableHead>
                    <TableHead>操作者</TableHead>
                    <TableHead>操作</TableHead>
                    <TableHead>対象</TableHead>
                    <TableHead>変更内容</TableHead>
                    <TableHead>詳細</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((log) => {
                    const actor = state.users.find((user) => user.id === log.actorUserId);
                    return (
                      <TableRow key={log.id}>
                        <TableCell label="日時" muted>{dateTimeFromIso(log.occurredAt)}</TableCell>
                        <TableCell label="操作者">
                          <strong style={{ display: "block" }}>{actor?.name ?? "不明なユーザー"}</strong>
                          <span style={{ ...mutedText, fontSize: "var(--ui-text-xs)" }}>{actor?.employeeNumber ?? log.actorUserId}</span>
                        </TableCell>
                        <TableCell label="操作"><Badge tone={auditTone(log.action)}>{actionLabels[log.action]}</Badge></TableCell>
                        <TableCell label="対象">
                          <span style={{ display: "block" }}>{entityLabels[log.entityType]}</span>
                          <code style={{ ...monoText, color: "var(--ui-text-tertiary)" }}>{log.entityId}</code>
                        </TableCell>
                        <TableCell label="変更内容">
                          <strong style={{ display: "block", fontSize: "var(--ui-text-sm)" }}>{describeAuditChange(log)}</strong>
                          <span style={{ ...mutedText, fontSize: "var(--ui-text-xs)" }}>{log.summary}</span>
                        </TableCell>
                        <TableCell label="詳細" actions>
                          <Button size="sm" variant="outline" startIcon={<History />} onClick={() => setSelectedLog(log)}>確認</Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="操作履歴の詳細"
        description={selectedLog ? `${actionLabels[selectedLog.action]}・${dateTimeFromIso(selectedLog.occurredAt)}` : undefined}
        size="lg"
        footer={<Button variant="primary" onClick={() => setSelectedLog(null)}>閉じる</Button>}
      >
        {selectedLog ? (
          <div style={compactGrid}>
            <dl style={{ ...responsiveTwoColumn, margin: 0 }}>
              <div style={insetPanel}>
                <dt style={mutedText}>操作者</dt>
                <dd style={{ margin: "0.25rem 0 0", fontWeight: 700 }}>
                  {state.users.find((user) => user.id === selectedLog.actorUserId)?.name ?? selectedLog.actorUserId}
                </dd>
              </div>
              <div style={insetPanel}>
                <dt style={mutedText}>対象</dt>
                <dd style={{ margin: "0.25rem 0 0", fontWeight: 700 }}>{entityLabels[selectedLog.entityType]}</dd>
                <dd style={{ ...monoText, margin: "0.2rem 0 0", color: "var(--ui-text-tertiary)" }}>{selectedLog.entityId}</dd>
              </div>
            </dl>
            <div style={insetPanel}>
              <strong style={{ display: "block", fontSize: "var(--ui-text-sm)", marginBottom: "0.35rem" }}>操作内容</strong>
              <p style={mutedText}>{selectedLog.summary}</p>
              <p style={{ marginTop: "0.35rem", fontWeight: 700 }}>{describeAuditChange(selectedLog)}</p>
            </div>
            <div style={responsiveTwoColumn}>
              <section aria-label="変更前データ" style={insetPanel}>
                <h3 style={{ fontSize: "var(--ui-text-sm)", marginBottom: "0.65rem" }}>変更前</h3>
                <pre style={{ ...monoText, margin: 0, overflow: "auto", maxHeight: "22rem", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {jsonDetail(selectedLog.before)}
                </pre>
              </section>
              <section aria-label="変更後データ" style={insetPanel}>
                <h3 style={{ fontSize: "var(--ui-text-sm)", marginBottom: "0.65rem" }}>変更後</h3>
                <pre style={{ ...monoText, margin: 0, overflow: "auto", maxHeight: "22rem", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {jsonDetail(selectedLog.after)}
                </pre>
              </section>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
