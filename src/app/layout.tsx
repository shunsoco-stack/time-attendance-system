import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "勤怠管理システム",
    template: "%s | 勤怠管理システム",
  },
  description:
    "出退勤・休憩・申請・承認・月次締めまでを一元管理する、企業向け勤怠管理システムのデモです。",
  applicationName: "勤怠管理システム",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4f7f8",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ja">
      <body>
        <a className="skip-link" href="#main-content">
          メインコンテンツへ移動
        </a>
        {children}
      </body>
    </html>
  );
}
