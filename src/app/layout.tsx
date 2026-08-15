import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://attendance-management-system.kinjo653222.chatgpt.site"),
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
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: "/",
    siteName: "勤怠管理システム",
    title: "勤怠管理システム",
    description: "打刻・申請・承認・月次締めを一元管理できる勤怠管理Web業務システムの公開デモです。",
    images: [{
      url: "/og.png",
      width: 1730,
      height: 909,
      alt: "勤怠管理システム — 打刻・申請・承認・月次締めを一元管理",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "勤怠管理システム",
    description: "打刻・申請・承認・月次締めを一元管理できる勤怠管理Web業務システムの公開デモです。",
    images: ["/og.png"],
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
