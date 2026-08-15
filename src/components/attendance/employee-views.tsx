"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coffee,
  FilePenLine,
  FileText,
  ListFilter,
  Palmtree,
  Plus,
  Search,
  Send,
  TimerReset,
} from "lucide-react";
import type { AttendanceRecord, LeaveType, PunchType } from "@/domain/types";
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
import {
  calculateRecord,
  closingStatusLabel,
  dayStatusLabel,
  issuesForRecord,
  leaveTypeLabel,
  requestStatusLabel,
  statusTone,
  summarizeUserMonth,
} from "@/lib/attendance-selectors";
import {
  formatLongDate,
  formatMinutes,
  formatMonthKey,
  formatShortDate,
  localDateKey,
  timeFromIso,
} from "@/lib/format";

export type EmployeeViewId = "dashboard" | "attendance" | "requests" | "monthly";

function currentMonthKey(date = new Date()): string {
  return localDateKey(date).slice(0, 7);
}

function PageIntro({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="page-heading">
        <p className="page-eyebrow">{eyebrow}</p>
        <h1 className="page-title">{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

function runWithToast(
  action: () => void,
  toast: ReturnType<typeof useToast>["toast"],
  successTitle: string,
  description?: string,
): boolean {
  try {
    action();
    toast({ title: successTitle, description, tone: "success" });
    return true;
  } catch (caught) {
    toast({
      title: "操作を完了できませんでした",
      description: caught instanceof Error ? caught.message : "入力内容をご確認ください。",
      tone: "danger",
      duration: 7000,
    });
    return false;
  }
}

function TodayClock({ value }: { value: Date }) {
  return (
    <div className="today-clock" aria-live="off">
      <time dateTime={value.toISOString()}>
        {timeFromIso(value.toISOString())}
      </time>
      <span>{formatLongDate(value)}</span>
    </div>
  );
}

function AttendanceStatus({ record }: { record: AttendanceRecord | undefined }) {
  if (!record) return <Badge tone="neutral" dot>出勤前</Badge>;
  if (record.workflowStatus === "on_break") return <Badge tone="warning" dot>休憩中</Badge>;
  if (record.workflowStatus === "working") return <Badge tone="accent" dot>勤務中</Badge>;
  return <Badge tone="success" dot>退勤済み</Badge>;
}

export function EmployeeDashboardView({ onNavigate }: { onNavigate: (view: EmployeeViewId) => void }) {
  const { state, activeUser, punch } = useAttendance();
  const { toast } = useToast();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setNow(new Date()));
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, []);

  if (!state || !activeUser || !now) return <div className="app-page"><div className="ui-skeleton" style={{ height: "24rem" }} aria-label="現在時刻を読み込んでいます" /></div>;
  const today = localDateKey(now);
  const month = today.slice(0, 7);
  const todayRecord = state.attendanceRecords.find((item) => item.userId === activeUser.id && item.workDate === today);
  const carriedOpenRecord = state.attendanceRecords
    .filter((item) => item.userId === activeUser.id && !item.clockOutAt && item.workDate < today)
    .sort((left, right) => right.workDate.localeCompare(left.workDate))[0];
  const activeRecord = carriedOpenRecord ?? todayRecord;
  const summary = summarizeUserMonth(state, activeUser.id, month);
  const balance = state.leaveBalances.find((item) => item.userId === activeUser.id);
  const pendingRequests = state.correctionRequests.filter((item) => item.userId === activeUser.id && item.status === "pending").length
    + state.leaveRequests.filter((item) => item.userId === activeUser.id && item.status === "pending").length
    + state.generalRequests.filter((item) => item.userId === activeUser.id && item.status === "pending").length;
  const issueRecords = state.attendanceRecords
    .filter((record) => record.userId === activeUser.id && record.id !== carriedOpenRecord?.id && record.workDate < today && (record.dayStatus === "missing_punch" || issuesForRecord(record).length > 0))
    .sort((a, b) => b.workDate.localeCompare(a.workDate));
  const recentRecords = state.attendanceRecords
    .filter((record) => record.userId === activeUser.id)
    .sort((a, b) => b.workDate.localeCompare(a.workDate))
    .slice(0, 5);

  function handlePunch(type: PunchType, success: string) {
    runWithToast(() => punch(type), toast, success, "打刻時刻とユーザーを記録しました。");
  }

  return (
    <div className="app-page">
      <PageIntro
        eyebrow="Employee dashboard"
        title={`${activeUser.name.split(/[\s　]/)[0]}さん、おはようございます`}
        description="今日の勤務状況と、対応が必要な項目を確認できます。"
        actions={<Badge tone="outline">{formatMonthKey(month)}</Badge>}
      />

      {issueRecords.length > 0 ? (
        <FeedbackBanner
          tone="warning"
          title={`${issueRecords.length}件の打刻漏れがあります`}
          description={`${formatShortDate(issueRecords[0]!.workDate)}の退勤または休憩終了を確認し、必要なら修正申請してください。`}
          action={<Button variant="outline" size="sm" onClick={() => onNavigate("attendance")} endIcon={<ArrowRight />}>確認する</Button>}
        />
      ) : null}

      {carriedOpenRecord ? (
        <FeedbackBanner
          tone="info"
          title={`${formatShortDate(carriedOpenRecord.workDate)}からの勤務を継続中です`}
          description="日跨ぎ勤務として、休憩終了または退勤をこの画面から記録できます。"
        />
      ) : null}

      <div className="employee-dashboard-grid">
        <Card className="punch-card">
          <CardContent>
            <div className="punch-card__top">
              <TodayClock value={now} />
              <AttendanceStatus record={activeRecord} />
            </div>
            <div className="punch-card__timeline" aria-label={carriedOpenRecord ? "日跨ぎ勤務の打刻状況" : "本日の打刻状況"}>
              <div><span>出勤</span><strong>{timeFromIso(activeRecord?.clockInAt)}</strong></div>
              <i aria-hidden="true" />
              <div><span>休憩</span><strong>{activeRecord?.breaks.length ? `${activeRecord.breaks.length}回` : "—"}</strong></div>
              <i aria-hidden="true" />
              <div><span>退勤</span><strong>{timeFromIso(activeRecord?.clockOutAt)}</strong></div>
            </div>
            <div className="punch-actions" aria-label="打刻操作">
              {!activeRecord ? (
                <Button size="lg" fullWidth startIcon={<Clock3 />} onClick={() => handlePunch("clock_in", "出勤しました")}>出勤する</Button>
              ) : activeRecord.workflowStatus === "on_break" ? (
                <Button size="lg" fullWidth startIcon={<Coffee />} onClick={() => handlePunch("break_end", "休憩を終了しました")}>休憩を終了</Button>
              ) : activeRecord.workflowStatus === "working" ? (
                <>
                  <Button size="lg" variant="secondary" startIcon={<Coffee />} onClick={() => handlePunch("break_start", "休憩を開始しました")}>休憩開始</Button>
                  <Button size="lg" startIcon={<CheckCircle2 />} onClick={() => handlePunch("clock_out", "退勤しました")}>退勤する</Button>
                </>
              ) : (
                <div className="punch-complete"><CheckCircle2 aria-hidden="true" /><div><strong>本日の勤務は終了しました</strong><span>お疲れさまでした。</span></div></div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="employee-stat-grid">
          <StatCard label="今月の勤務時間" value={formatMinutes(summary.workedMinutes, true)} unit="時間" icon={<BriefcaseBusiness />} support={`${summary.workDays}勤務日`} />
          <StatCard label="残業時間（候補）" value={formatMinutes(summary.overtimeMinutes, true)} unit="時間" icon={<TimerReset />} support="所定時間との差分" tone={summary.overtimeMinutes > 600 ? "warning" : "info"} />
          <StatCard label="有給残日数" value={(balance ? balance.grantedDays - balance.usedDays : 0).toFixed(1)} unit="日" icon={<Palmtree />} support={`付与 ${balance?.grantedDays ?? 0}日 / 取得 ${balance?.usedDays ?? 0}日`} tone="success" />
          <StatCard label="申請状況" value={pendingRequests} unit="件" icon={<FilePenLine />} support="現在の承認待ち" tone={pendingRequests > 0 ? "warning" : "accent"} />
        </div>
      </div>

      <div className="dashboard-grid">
        <Card className="dashboard-span-8">
          <CardHeader>
            <div><CardTitle>最近の勤怠</CardTitle><CardDescription>直近5日分の出退勤と実働時間</CardDescription></div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("attendance")} endIcon={<ArrowRight />}>すべて見る</Button>
          </CardHeader>
          <CardContent>
            <TableContainer label="最近の勤怠">
              <Table stackedOnMobile>
                <TableHeader><TableRow><TableHead>日付</TableHead><TableHead>出勤</TableHead><TableHead>退勤</TableHead><TableHead>実働</TableHead><TableHead>状態</TableHead></TableRow></TableHeader>
                <TableBody>
                  {recentRecords.map((record) => {
                    const calculation = calculateRecord(state, record);
                    return (
                      <TableRow key={record.id}>
                        <TableCell label="日付"><strong>{formatShortDate(record.workDate)}</strong></TableCell>
                        <TableCell label="出勤">{timeFromIso(record.clockInAt)}</TableCell>
                        <TableCell label="退勤">{timeFromIso(record.clockOutAt)}</TableCell>
                        <TableCell label="実働">{calculation.workedMinutes === null ? "—" : formatMinutes(calculation.workedMinutes, true)}</TableCell>
                        <TableCell label="状態"><Badge tone={statusTone(record.dayStatus)}>{dayStatusLabel[record.dayStatus]}</Badge></TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Card className="dashboard-span-4">
          <CardHeader><div><CardTitle>今月の確認</CardTitle><CardDescription>提出前に確認する項目</CardDescription></div></CardHeader>
          <CardContent>
            <ul className="check-list">
              <li className={summary.missingCount ? "is-warning" : "is-done"}><span>{summary.missingCount ? <AlertTriangle /> : <CheckCircle2 />}</span><div><strong>打刻漏れ</strong><small>{summary.missingCount}件</small></div></li>
              <li className="is-done"><span><CheckCircle2 /></span><div><strong>申請中</strong><small>{pendingRequests}件</small></div></li>
              <li><span><CalendarCheck2 /></span><div><strong>月次提出</strong><small>{closingStatusLabel[state.monthlyClosings.find((item) => item.userId === activeUser.id && item.month === month)?.status ?? "draft"]}</small></div></li>
            </ul>
          </CardContent>
          <CardFooter><Button variant="outline" fullWidth onClick={() => onNavigate("monthly")}>月次確認へ</Button></CardFooter>
        </Card>
      </div>
    </div>
  );
}

function calendarDays(month: string): Array<string | null> {
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(year!, monthNumber! - 1, 1);
  const lastDate = new Date(year!, monthNumber!, 0).getDate();
  const cells: Array<string | null> = Array(first.getDay()).fill(null);
  for (let day = 1; day <= lastDate; day += 1) cells.push(`${month}-${String(day).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function monthEndDate(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year!, monthNumber!, 0)).getUTCDate();
  return `${month}-${String(lastDay).padStart(2, "0")}`;
}

interface CorrectionModalProps {
  record: AttendanceRecord | null;
  onClose: () => void;
}

function CorrectionModal({ record, onClose }: CorrectionModalProps) {
  return record ? <CorrectionModalForm key={record.id} record={record} onClose={onClose} /> : null;
}

function CorrectionModalForm({ record, onClose }: { record: AttendanceRecord; onClose: () => void }) {
  const { submitCorrection } = useAttendance();
  const { toast } = useToast();
  const [clockIn, setClockIn] = useState(timeFromIso(record.clockInAt).replace("—", ""));
  const [clockOut, setClockOut] = useState(timeFromIso(record.clockOutAt).replace("—", ""));
  const [breakEndTimes, setBreakEndTimes] = useState<Record<string, string>>(
    Object.fromEntries(record.breaks.filter((interval) => !interval.endedAt).map((interval) => [interval.id, ""])),
  );
  const [reason, setReason] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (runWithToast(() => submitCorrection({ recordId: record.id, clockInTime: clockIn, clockOutTime: clockOut, breakEndTimes, reason }), toast, "修正申請を送信しました", "管理者の確認後、勤怠へ反映されます。")) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="勤怠修正を申請"
      description="元データは変更せず、希望内容との差分を管理者へ提出します。"
      footer={<><Button variant="ghost" onClick={onClose}>キャンセル</Button><Button type="submit" form="correction-form" startIcon={<Send />}>申請する</Button></>}
    >
      <form id="correction-form" className="ui-form-grid" onSubmit={handleSubmit}>
          <div className="change-compare ui-form-span-full">
            <div><span>対象日</span><strong>{formatLongDate(record.workDate)}</strong></div>
            <div><span>元の出勤</span><strong>{timeFromIso(record.clockInAt)}</strong></div>
            <div><span>元の退勤</span><strong>{timeFromIso(record.clockOutAt)}</strong></div>
          </div>
          <Field label="修正後の出勤" required><Input required type="text" inputMode="numeric" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" placeholder="09:00" value={clockIn} onChange={(event) => setClockIn(event.target.value)} /></Field>
          <Field label="修正後の退勤" required description="日跨ぎ勤務は翌日の時刻（例 06:00）を入力"><Input required type="text" inputMode="numeric" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" placeholder="18:00" value={clockOut} onChange={(event) => setClockOut(event.target.value)} /></Field>
          {record.breaks.filter((interval) => !interval.endedAt).map((interval, index) => (
            <Field key={interval.id} className="ui-form-span-full" label={`未終了の休憩 ${index + 1}・終了時刻`} required description={`開始 ${timeFromIso(interval.startedAt)}。日跨ぎは翌日の時刻を入力します。`}>
              <Input
                required
                type="text"
                inputMode="numeric"
                pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]"
                placeholder="13:00"
                value={breakEndTimes[interval.id] ?? ""}
                onChange={(event) => setBreakEndTimes({ ...breakEndTimes, [interval.id]: event.target.value })}
              />
            </Field>
          ))}
          <Field className="ui-form-span-full" label="修正理由" required description="事実確認に必要な情報を具体的に入力してください。">
            <Textarea required minLength={5} rows={4} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="例：客先から直帰し、退勤打刻を忘れたため" />
          </Field>
      </form>
    </Modal>
  );
}

export function AttendanceView() {
  const { state, activeUser } = useAttendance();
  const [display, setDisplay] = useState<"calendar" | "list">("calendar");
  const [month, setMonth] = useState(currentMonthKey());
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState(`${currentMonthKey()}-01`);
  const [to, setTo] = useState(localDateKey(new Date()));
  const [correctionRecord, setCorrectionRecord] = useState<AttendanceRecord | null>(null);
  if (!state || !activeUser) return null;

  const records = state.attendanceRecords
    .filter((item) => item.userId === activeUser.id && item.workDate.startsWith(month))
    .sort((a, b) => b.workDate.localeCompare(a.workDate));
  const filteredRecords = records.filter((record) => {
    const haystack = `${record.workDate} ${dayStatusLabel[record.dayStatus]} ${timeFromIso(record.clockInAt)} ${timeFromIso(record.clockOutAt)}`.toLowerCase();
    return (!query || haystack.includes(query.toLowerCase())) && (!from || record.workDate >= from) && (!to || record.workDate <= to);
  });
  const recordByDate = new Map(records.map((record) => [record.workDate, record]));
  const approvedLeaves = state.leaveRequests.filter((item) => item.userId === activeUser.id && item.status === "approved");

  return (
    <div className="app-page">
      <PageIntro
        eyebrow="Attendance"
        title="勤怠カレンダー"
        description="出退勤・休憩・実働・休暇・状態を月単位で確認できます。"
        actions={<SegmentedControl label="表示形式" value={display} onValueChange={setDisplay} options={[{ value: "calendar", label: "カレンダー", icon: <CalendarDays /> }, { value: "list", label: "一覧", icon: <ListFilter /> }]} />}
      />

      <Card>
        <CardContent className="attendance-toolbar">
          <Field label="対象月" optionalLabel={null}><Input type="month" value={month} onChange={(event) => { setMonth(event.target.value); setFrom(`${event.target.value}-01`); setTo(monthEndDate(event.target.value)); }} /></Field>
          {display === "list" ? (
            <>
              <Field label="検索" optionalLabel={null}><Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="日付・状態・時刻" /></Field>
              <Field label="開始日" optionalLabel={null}><Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
              <Field label="終了日" optionalLabel={null}><Input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
            </>
          ) : null}
        </CardContent>
      </Card>

      {display === "calendar" ? (
        <Card className="calendar-card">
          <CardHeader><div><CardTitle>{formatMonthKey(month)}</CardTitle><CardDescription>各日を選択すると修正申請へ進めます</CardDescription></div><Badge tone="outline">実働 = 拘束 − 休憩</Badge></CardHeader>
          <CardContent>
            <div className="attendance-calendar" role="group" aria-label={`${formatMonthKey(month)}の勤怠カレンダー`}>
              {["日", "月", "火", "水", "木", "金", "土"].map((weekday) => <div className="calendar-weekday" aria-hidden="true" key={weekday}>{weekday}</div>)}
              {calendarDays(month).map((date, index) => {
                if (!date) return <div className="calendar-day is-empty" aria-hidden="true" key={`empty-${index}`} />;
                const record = recordByDate.get(date);
                const leave = approvedLeaves.find((item) => item.startDate <= date && item.endDate >= date);
                const calculation = record ? calculateRecord(state, record) : null;
                const today = date === localDateKey(new Date());
                return (
                  <button type="button" className={`calendar-day${today ? " is-today" : ""}${record ? " has-record" : ""}`} key={date} onClick={() => record && setCorrectionRecord(record)} disabled={!record} aria-label={`${formatLongDate(date)} ${record ? dayStatusLabel[record.dayStatus] : leave ? leaveTypeLabel[leave.type] : "記録なし"}`}>
                    <span className="calendar-day__number">{Number(date.slice(-2))}</span>
                    {record ? (
                      <>
                        <Badge tone={statusTone(record.dayStatus)}>{dayStatusLabel[record.dayStatus]}</Badge>
                        <span className="calendar-day__time">{timeFromIso(record.clockInAt)}–{timeFromIso(record.clockOutAt)}</span>
                        <strong>{calculation?.workedMinutes === null ? "未確定" : formatMinutes(calculation?.workedMinutes ?? 0, true)}</strong>
                        <small>休憩 {formatMinutes(calculation?.breakMinutes ?? 0, true)}</small>
                      </>
                    ) : leave ? <Badge tone="info">{leaveTypeLabel[leave.type]}</Badge> : <span className="calendar-day__empty">—</span>}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader><div><CardTitle>月間勤怠</CardTitle><CardDescription>{filteredRecords.length}件を表示</CardDescription></div></CardHeader>
          <CardContent>
            {filteredRecords.length === 0 ? <EmptyState compact title="該当する勤怠がありません" description="検索条件または期間を変更してください。" icon={<Search />} /> : (
              <TableContainer label="月間勤怠一覧">
                <Table stackedOnMobile>
                  <TableHeader><TableRow><TableHead>日付</TableHead><TableHead>出勤</TableHead><TableHead>退勤</TableHead><TableHead>休憩</TableHead><TableHead>実働</TableHead><TableHead>残業</TableHead><TableHead>状態</TableHead><TableHead><span className="sr-only">操作</span></TableHead></TableRow></TableHeader>
                  <TableBody>
                    {filteredRecords.map((record) => {
                      const calculation = calculateRecord(state, record);
                      return (
                        <TableRow key={record.id}>
                          <TableCell label="日付"><strong>{formatShortDate(record.workDate)}</strong></TableCell>
                          <TableCell label="出勤">{timeFromIso(record.clockInAt)}</TableCell>
                          <TableCell label="退勤">{timeFromIso(record.clockOutAt)}</TableCell>
                          <TableCell label="休憩">{formatMinutes(calculation.breakMinutes, true)}</TableCell>
                          <TableCell label="実働"><strong>{calculation.workedMinutes === null ? "—" : formatMinutes(calculation.workedMinutes, true)}</strong></TableCell>
                          <TableCell label="残業">{calculation.overtimeCandidateMinutes === null ? "—" : formatMinutes(calculation.overtimeCandidateMinutes, true)}</TableCell>
                          <TableCell label="状態"><Badge tone={statusTone(record.dayStatus)}>{dayStatusLabel[record.dayStatus]}</Badge></TableCell>
                          <TableCell label="操作" actions><Button size="sm" variant="ghost" onClick={() => setCorrectionRecord(record)}>修正申請</Button></TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}
      <CorrectionModal record={correctionRecord} onClose={() => setCorrectionRecord(null)} />
    </div>
  );
}

type RequestModal = "correction" | "leave" | "other" | null;

export function RequestsView() {
  const { state, activeUser, submitLeave, submitOther } = useAttendance();
  const { toast } = useToast();
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [modal, setModal] = useState<RequestModal>(null);
  const [correctionRecord, setCorrectionRecord] = useState<AttendanceRecord | null>(null);
  const [leaveType, setLeaveType] = useState<LeaveType>("paid_leave");
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");
  const [reason, setReason] = useState("");
  const [otherTitle, setOtherTitle] = useState("");
  const [otherDetail, setOtherDetail] = useState("");
  if (!state || !activeUser) return null;

  const employeeRecords = state.attendanceRecords.filter((item) => item.userId === activeUser.id).sort((a, b) => b.workDate.localeCompare(a.workDate));
  const allRequests = [
    ...state.correctionRequests.filter((item) => item.userId === activeUser.id).map((item) => ({ id: item.id, kind: "勤怠修正", title: `${formatShortDate(employeeRecords.find((record) => record.id === item.attendanceRecordId)?.workDate ?? item.submittedAt.slice(0, 10))}の勤怠修正`, detail: item.reason, status: item.status, submittedAt: item.submittedAt })),
    ...state.leaveRequests.filter((item) => item.userId === activeUser.id).map((item) => ({ id: item.id, kind: "休暇", title: leaveTypeLabel[item.type], detail: `${item.startDate}〜${item.endDate} / ${item.reason}`, status: item.status, submittedAt: item.submittedAt })),
    ...state.generalRequests.filter((item) => item.userId === activeUser.id).map((item) => ({ id: item.id, kind: "その他", title: item.title, detail: item.detail, status: item.status, submittedAt: item.submittedAt })),
  ].filter((item) => filter === "all" || item.status === filter).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  function handleLeave(event: FormEvent) {
    event.preventDefault();
    if (runWithToast(() => submitLeave({ type: leaveType, startDate: leaveStart, endDate: leaveEnd, reason }), toast, "休暇申請を送信しました")) {
      setModal(null); setReason("");
    }
  }

  function handleOther(event: FormEvent) {
    event.preventDefault();
    if (runWithToast(() => submitOther(otherTitle, otherDetail), toast, "申請を送信しました")) {
      setModal(null); setOtherTitle(""); setOtherDetail("");
    }
  }

  return (
    <div className="app-page">
      <PageIntro eyebrow="Requests" title="申請一覧" description="勤怠修正・休暇・その他の申請と承認状況をまとめて確認できます。" />
      <div className="request-actions-grid">
        <button type="button" onClick={() => setModal("correction")}><span><FilePenLine /></span><div><strong>勤怠修正</strong><small>打刻忘れや時刻の訂正</small></div><Plus /></button>
        <button type="button" onClick={() => setModal("leave")}><span><Palmtree /></span><div><strong>休暇申請</strong><small>有給・半休・欠勤・特別休暇</small></div><Plus /></button>
        <button type="button" onClick={() => setModal("other")}><span><FileText /></span><div><strong>その他</strong><small>勤怠に関する連絡・相談</small></div><Plus /></button>
      </div>

      <Card>
        <CardHeader>
          <div><CardTitle>申請履歴</CardTitle><CardDescription>{allRequests.length}件を表示</CardDescription></div>
          <SegmentedControl size="sm" label="申請状態" value={filter} onValueChange={setFilter} options={[{ value: "all", label: "すべて" }, { value: "pending", label: "申請中" }, { value: "approved", label: "承認" }, { value: "rejected", label: "却下" }]} />
        </CardHeader>
        <CardContent>
          {allRequests.length === 0 ? <EmptyState title="該当する申請はありません" description="新しい申請は上のメニューから作成できます。" icon={<FileText />} compact /> : (
            <div className="request-list">
              {allRequests.map((item) => (
                <article key={item.id} className="request-list__item">
                  <span className="request-kind">{item.kind}</span>
                  <div><strong>{item.title}</strong><p>{item.detail}</p><small>{formatLongDate(item.submittedAt.slice(0, 10))} 申請</small></div>
                  <Badge tone={statusTone(item.status)} dot>{requestStatusLabel[item.status]}</Badge>
                </article>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={modal === "correction"} onClose={() => setModal(null)} title="修正する日を選択" description="一覧から元データを選び、修正内容を入力します。" size="lg">
        <div className="select-record-list">
          {employeeRecords.slice(0, 12).map((record) => (
            <button type="button" key={record.id} onClick={() => { setModal(null); setCorrectionRecord(record); }}>
              <span><strong>{formatShortDate(record.workDate)}</strong><small>{timeFromIso(record.clockInAt)} — {timeFromIso(record.clockOutAt)}</small></span>
              <Badge tone={statusTone(record.dayStatus)}>{dayStatusLabel[record.dayStatus]}</Badge><ArrowRight />
            </button>
          ))}
        </div>
      </Modal>
      <CorrectionModal record={correctionRecord} onClose={() => setCorrectionRecord(null)} />

      <Modal open={modal === "leave"} onClose={() => setModal(null)} title="休暇を申請" description="制度上の最終判定は社内規程と管理者確認に従います。" footer={<><Button variant="ghost" onClick={() => setModal(null)}>キャンセル</Button><Button type="submit" form="leave-form" startIcon={<Send />}>申請する</Button></>}>
        <form id="leave-form" className="ui-form-grid" onSubmit={handleLeave}>
          <Field className="ui-form-span-full" label="休暇種別" required><Select value={leaveType} onChange={(event) => setLeaveType(event.target.value as LeaveType)}>{Object.entries(leaveTypeLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</Select></Field>
          <Field label="開始日" required><Input required type="date" value={leaveStart} onChange={(event) => { setLeaveStart(event.target.value); if (leaveType === "half_day") setLeaveEnd(event.target.value); }} /></Field>
          <Field label="終了日" required description={leaveType === "half_day" ? "半休は1日単位です" : undefined}><Input required type="date" value={leaveEnd} min={leaveStart} disabled={leaveType === "half_day"} onChange={(event) => setLeaveEnd(event.target.value)} /></Field>
          <Field className="ui-form-span-full" label="理由" required><Textarea required minLength={2} rows={4} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="例：私用のため" /></Field>
        </form>
      </Modal>

      <Modal open={modal === "other"} onClose={() => setModal(null)} title="その他の申請" footer={<><Button variant="ghost" onClick={() => setModal(null)}>キャンセル</Button><Button type="submit" form="other-form">申請する</Button></>}>
        <form id="other-form" className="section-stack" onSubmit={handleOther}>
          <Field label="件名" required><Input required minLength={2} value={otherTitle} onChange={(event) => setOtherTitle(event.target.value)} placeholder="例：勤務パターン変更の相談" /></Field>
          <Field label="内容" required><Textarea required minLength={3} rows={5} value={otherDetail} onChange={(event) => setOtherDetail(event.target.value)} placeholder="管理者へ伝える内容を入力" /></Field>
        </form>
      </Modal>
    </div>
  );
}

export function MonthlyEmployeeView({ onNavigate }: { onNavigate: (view: EmployeeViewId) => void }) {
  const { state, activeUser, ensureMonthlyClosing, submitMonth } = useAttendance();
  const { toast } = useToast();
  const [month, setMonth] = useState(currentMonthKey());
  useEffect(() => {
    if (activeUser) ensureMonthlyClosing(month);
  }, [activeUser, ensureMonthlyClosing, month]);
  if (!state || !activeUser) return null;
  const closing = state.monthlyClosings.find((item) => item.userId === activeUser.id && item.month === month);
  const summary = summarizeUserMonth(state, activeUser.id, month);
  const issueRecords = state.attendanceRecords.filter((record) => record.userId === activeUser.id && record.workDate.startsWith(month) && (record.dayStatus === "missing_punch" || issuesForRecord(record).length > 0));
  const monthRecordIds = new Set(state.attendanceRecords.filter((record) => record.userId === activeUser.id && record.workDate.startsWith(month)).map((record) => record.id));
  const pendingCorrections = state.correctionRequests.filter((request) => request.userId === activeUser.id && request.status === "pending" && monthRecordIds.has(request.attendanceRecordId)).length;
  const pendingLeaves = state.leaveRequests.filter((request) => request.userId === activeUser.id && request.status === "pending" && request.startDate <= `${month}-31` && request.endDate >= `${month}-01`).length;
  const pendingMonthlyRequests = pendingCorrections + pendingLeaves;
  const steps = [
    { key: "review", label: "勤怠確認", complete: issueRecords.length === 0, detail: issueRecords.length ? `打刻漏れ ${issueRecords.length}件` : "確認済み" },
    { key: "submit", label: "月次提出", complete: Boolean(closing && ["submitted", "approved", "closed"].includes(closing.status)), detail: closing?.submittedAt ? `${formatLongDate(closing.submittedAt.slice(0, 10))} 提出` : "未提出" },
    { key: "approve", label: "管理者確認", complete: Boolean(closing && ["approved", "closed"].includes(closing.status)), detail: closing?.approvedAt ? "承認済み" : "確認待ち" },
    { key: "close", label: "月次締め", complete: closing?.status === "closed", detail: closing?.status === "closed" ? "変更ロック中" : "未締め" },
  ];

  return (
    <div className="app-page">
      <PageIntro eyebrow="Monthly closing" title="月次確認・提出" description="1か月の勤怠を確認し、管理者へ提出します。締め後は一般社員から変更できません。" actions={<Field label="対象月" optionalLabel={null}><Input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></Field>} />

      {closing?.status === "closed" ? <FeedbackBanner tone="success" title="この月は締め済みです" description="勤怠データはロックされています。変更が必要な場合は管理者へ締め解除を依頼してください。" /> : issueRecords.length > 0 ? <FeedbackBanner tone="warning" title="提出前に打刻漏れを解消してください" description={`${issueRecords.map((record) => formatShortDate(record.workDate)).join("、")} を確認してください。`} action={<Button size="sm" variant="outline" onClick={() => onNavigate("attendance")}>勤怠を確認</Button>} /> : pendingMonthlyRequests > 0 ? <FeedbackBanner tone="warning" title="承認待ちの対象月申請があります" description={`勤怠修正 ${pendingCorrections}件、休暇 ${pendingLeaves}件の承認完了後に月次提出できます。`} action={<Button size="sm" variant="outline" onClick={() => onNavigate("requests")}>申請を確認</Button>} /> : <FeedbackBanner tone="success" title="提出前チェックが完了しました" description="打刻漏れと承認待ち申請はありません。内容を確認して月次提出してください。" />}

      <div className="stats-grid">
        <StatCard label="勤務日数" value={summary.workDays} unit="日" icon={<CalendarCheck2 />} />
        <StatCard label="実働時間" value={formatMinutes(summary.workedMinutes, true)} unit="時間" icon={<BriefcaseBusiness />} />
        <StatCard label="残業時間（候補）" value={formatMinutes(summary.overtimeMinutes, true)} unit="時間" icon={<TimerReset />} tone="info" />
        <StatCard label="休暇" value={summary.leaveDays} unit="日" icon={<Palmtree />} tone="success" />
      </div>

      <div className="dashboard-grid">
        <Card className="dashboard-span-7">
          <CardHeader><div><CardTitle>月次ワークフロー</CardTitle><CardDescription>現在：{closingStatusLabel[closing?.status ?? "draft"]}</CardDescription></div><Badge tone={statusTone(closing?.status ?? "draft")} dot>{closingStatusLabel[closing?.status ?? "draft"]}</Badge></CardHeader>
          <CardContent>
            <ol className="workflow-timeline">
              {steps.map((step, index) => <li key={step.key} className={step.complete ? "is-complete" : index === steps.findIndex((item) => !item.complete) ? "is-current" : ""}><span>{step.complete ? <CheckCircle2 /> : index + 1}</span><div><strong>{step.label}</strong><small>{step.detail}</small></div></li>)}
            </ol>
          </CardContent>
          <CardFooter>
            <p className="footer-note"><AlertTriangle aria-hidden="true" /> 提出後は変更できません。締め完了後に管理者が解除すると再編集・再提出できます。</p>
            <Button disabled={!closing || !["draft", "reopened"].includes(closing.status) || issueRecords.length > 0 || pendingMonthlyRequests > 0} startIcon={<Send />} onClick={() => runWithToast(() => submitMonth(month), toast, "月次勤怠を提出しました", "管理者の確認待ちになりました。")}>月次提出</Button>
          </CardFooter>
        </Card>

        <Card className="dashboard-span-5">
          <CardHeader><div><CardTitle>確認サマリー</CardTitle><CardDescription>候補判定を含む集計</CardDescription></div></CardHeader>
          <CardContent>
            <dl className="summary-list">
              <div><dt>所定勤務との差分（残業候補）</dt><dd>{formatMinutes(summary.overtimeMinutes)}</dd></div>
              <div><dt>休憩時間</dt><dd>{formatMinutes(summary.breakMinutes)}</dd></div>
              <div><dt>遅刻候補</dt><dd>{summary.lateCount}回</dd></div>
              <div><dt>早退候補</dt><dd>{summary.earlyLeaveCount}回</dd></div>
              <div><dt>打刻漏れ</dt><dd className={summary.missingCount ? "text-danger" : ""}>{summary.missingCount}件</dd></div>
            </dl>
          </CardContent>
          <CardFooter><p className="legal-note">本作品の残業・遅刻・早退は勤怠データ上の候補です。法定時間外労働等の法的判定を保証しません。</p></CardFooter>
        </Card>
      </div>
    </div>
  );
}
