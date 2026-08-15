"use client";

import Link from "next/link";
import Image from "next/image";
import {
  BarChart3,
  Bell,
  CalendarCheck2,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  History,
  LayoutDashboard,
  RefreshCw,
  UsersRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  SegmentedControl,
  ToastProvider,
  useToast,
} from "@/components/ui";
import { AttendanceProvider, useAttendance } from "@/lib/attendance-context";
import { initials } from "@/lib/format";
import {
  AttendanceView,
  EmployeeDashboardView,
  MonthlyEmployeeView,
  RequestsView,
  type EmployeeViewId,
} from "./employee-views";
import {
  AdminDashboardView,
  ApprovalsView,
  AuditLogView,
  MonthlyAdminView,
  PeopleSettingsView,
} from "./admin-views";

type AdminViewId = "admin-dashboard" | "approvals" | "admin-monthly" | "people" | "audit";
type ViewId = EmployeeViewId | AdminViewId;

interface NavItem {
  id: ViewId;
  label: string;
  icon: typeof LayoutDashboard;
}

const employeeNav: NavItem[] = [
  { id: "dashboard", label: "ダッシュボード", icon: LayoutDashboard },
  { id: "attendance", label: "勤怠", icon: CalendarDays },
  { id: "requests", label: "申請", icon: FileCheck2 },
  { id: "monthly", label: "月次確認", icon: CalendarCheck2 },
];

const adminNav: NavItem[] = [
  { id: "admin-dashboard", label: "管理者概要", icon: BarChart3 },
  { id: "approvals", label: "承認", icon: ClipboardCheck },
  { id: "admin-monthly", label: "月次締め", icon: CalendarCheck2 },
  { id: "people", label: "従業員・設定", icon: UsersRound },
  { id: "audit", label: "操作履歴", icon: History },
];

const viewLabels: Record<ViewId, string> = Object.fromEntries(
  [...employeeNav, ...adminNav].map((item) => [item.id, item.label]),
) as Record<ViewId, string>;

function LoadingShell() {
  return (
    <div className="demo-loading" role="status" aria-label="デモデータを読み込んでいます">
      <Image src="/brand/attendance-icon.svg" alt="" width={58} height={58} priority />
      <span className="ui-spinner" aria-hidden="true" />
      <p>勤怠データを準備しています</p>
    </div>
  );
}

function Sidebar({
  items,
  view,
  setView,
}: {
  items: NavItem[];
  view: ViewId;
  setView: (view: ViewId) => void;
}) {
  const { activeUser, state } = useAttendance();
  if (!activeUser || !state) return null;
  const department = state.departments.find((item) => item.id === activeUser.departmentId);
  return (
    <aside className="app-sidebar demo-sidebar" aria-label="アプリナビゲーション">
      <Link href="/" prefetch={false} className="sidebar-brand" aria-label="勤怠管理システム トップへ戻る">
        <Image src="/brand/attendance-icon.svg" alt="" width={40} height={40} />
        <span><strong>勤怠管理システム</strong><small>Demo workspace</small></span>
      </Link>
      <div className="demo-label"><span>DEMO MODE</span><p>変更はこのブラウザだけに保存</p></div>
      <nav className="sidebar-nav">
        <p>{activeUser.role === "employee" ? "社員メニュー" : "管理者メニュー"}</p>
        {items.map(({ id, label, icon: Icon }) => (
          <button type="button" key={id} className={view === id ? "is-active" : ""} aria-label={label} aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}>
            <Icon aria-hidden="true" /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-help">
        <span><Clock3 aria-hidden="true" /></span>
        <div><strong>業務フローを体験</strong><p>社員で申請し、管理者で承認できます。</p></div>
      </div>
      <div className="sidebar-user">
        <span className="avatar">{initials(activeUser.name)}</span>
        <div><strong>{activeUser.name}</strong><small>{department?.name} · {activeUser.role === "employee" ? "一般社員" : "管理者"}</small></div>
      </div>
    </aside>
  );
}

function MobileNav({ items, view, setView }: { items: NavItem[]; view: ViewId; setView: (view: ViewId) => void }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="モバイルナビゲーション">
      {items.slice(0, 5).map(({ id, label, icon: Icon }) => (
        <button type="button" key={id} className={view === id ? "is-active" : ""} aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}>
          <Icon aria-hidden="true" /><span>{label.replace("ダッシュボード", "概要").replace("管理者", "")}</span>
        </button>
      ))}
    </nav>
  );
}

function DemoTopbar({ view }: { view: ViewId }) {
  const { state, activeUser, isAdmin, switchRole, resetDemo } = useAttendance();
  const { toast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRootRef = useRef<HTMLDivElement>(null);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);
  const firstMenuItemRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const frame = window.requestAnimationFrame(() => firstMenuItemRef.current?.focus());
    function closeFromOutside(event: PointerEvent) {
      if (!menuRootRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function closeFromKeyboard(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      profileTriggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", closeFromOutside);
    document.addEventListener("keydown", closeFromKeyboard);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", closeFromOutside);
      document.removeEventListener("keydown", closeFromKeyboard);
    };
  }, [menuOpen]);
  if (!state || !activeUser) return null;
  const visibleUserIds = activeUser.role === "employee"
    ? new Set([activeUser.id])
    : activeUser.role === "department_manager"
      ? new Set(state.users.filter((user) => user.departmentId === activeUser.departmentId).map((user) => user.id))
      : new Set(state.users.map((user) => user.id));
  const pending = state.correctionRequests.filter((item) => item.status === "pending" && visibleUserIds.has(item.userId)).length
    + state.leaveRequests.filter((item) => item.status === "pending" && visibleUserIds.has(item.userId)).length
    + state.generalRequests.filter((item) => item.status === "pending" && visibleUserIds.has(item.userId)).length;

  function handleReset() {
    resetDemo();
    setMenuOpen(false);
    toast({ title: "デモデータを初期化しました", description: "最初のサンプル状態に戻りました。", tone: "success" });
  }

  return (
    <header className="app-topbar demo-topbar">
      <div className="topbar-mobile-brand">
        <Image src="/brand/attendance-icon.svg" alt="" width={34} height={34} />
        <div><strong>{viewLabels[view]}</strong><small>勤怠管理システム</small></div>
      </div>
      <div className="topbar-role-switch">
        <span>表示モード</span>
        <SegmentedControl
          size="sm"
          label="ユーザー種別を切り替え"
          value={isAdmin ? "manager" : "employee"}
          onValueChange={(role) => switchRole(role)}
          options={[{ value: "employee", label: "一般社員" }, { value: "manager", label: "管理者" }]}
        />
      </div>
      <div className="topbar-actions" ref={menuRootRef}>
        <button type="button" className="icon-button notification-button" aria-label={`承認待ち申請 ${pending}件`} onClick={() => toast({ tone: pending > 0 ? "info" : "success", title: pending > 0 ? `承認待ち申請が${pending}件あります` : "承認待ち申請はありません", description: isAdmin ? "承認画面で内容を確認できます。" : "申請画面で現在の状態を確認できます。" })}><Bell aria-hidden="true" />{pending > 0 && <span>{pending}</span>}</button>
        <button ref={profileTriggerRef} type="button" className="profile-trigger" onClick={() => setMenuOpen((current) => !current)} aria-expanded={menuOpen} aria-haspopup="menu" aria-controls="profile-menu">
          <span className="avatar">{initials(activeUser.name)}</span><span className="profile-trigger__copy"><strong>{activeUser.name}</strong><small>{isAdmin ? "管理者" : "一般社員"}</small></span><ChevronDown aria-hidden="true" />
        </button>
        {menuOpen ? (
          <div id="profile-menu" className="profile-menu" role="menu">
            <button ref={firstMenuItemRef} type="button" role="menuitem" onClick={handleReset}><RefreshCw aria-hidden="true" />デモを初期化</button>
            <Link href="/" prefetch={false} role="menuitem"><X aria-hidden="true" />デモを終了</Link>
          </div>
        ) : null}
      </div>
    </header>
  );
}

function ViewOutlet({ view, setView }: { view: ViewId; setView: (view: ViewId) => void }) {
  switch (view) {
    case "dashboard": return <EmployeeDashboardView onNavigate={setView} />;
    case "attendance": return <AttendanceView />;
    case "requests": return <RequestsView />;
    case "monthly": return <MonthlyEmployeeView onNavigate={setView} />;
    case "admin-dashboard": return <AdminDashboardView />;
    case "approvals": return <ApprovalsView />;
    case "admin-monthly": return <MonthlyAdminView />;
    case "people": return <PeopleSettingsView />;
    case "audit": return <AuditLogView />;
  }
}

function AttendanceWorkspace() {
  const { ready, isAdmin } = useAttendance();
  const [view, setView] = useState<ViewId>("dashboard");
  const items = isAdmin ? adminNav : employeeNav;
  const normalizedView: ViewId = isAdmin
    ? adminNav.some((item) => item.id === view) ? view : "admin-dashboard"
    : employeeNav.some((item) => item.id === view) ? view : "dashboard";

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [normalizedView]);

  if (!ready) return <LoadingShell />;
  return (
    <div className="app-shell">
      <Sidebar items={items} view={normalizedView} setView={setView} />
      <div className="app-main">
        <DemoTopbar view={normalizedView} />
        <main id="main-content"><ViewOutlet view={normalizedView} setView={setView} /></main>
      </div>
      <MobileNav items={items} view={normalizedView} setView={setView} />
    </div>
  );
}

export function AttendanceApplication() {
  return (
    <ToastProvider closeLabel="通知を閉じる">
      <AttendanceProvider>
        <AttendanceWorkspace />
      </AttendanceProvider>
    </ToastProvider>
  );
}
