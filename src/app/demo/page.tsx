import type { Metadata } from "next";
import { AttendanceApplication } from "@/components/attendance/attendance-application";

export const metadata: Metadata = {
  title: "デモ",
  description: "社員の打刻から管理者の月次締めまで操作できる勤怠管理システムのデモ",
};

export default function DemoPage() {
  return <AttendanceApplication />;
}
