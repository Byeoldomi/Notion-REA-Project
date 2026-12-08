import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "개인 일정 관리 — Notion Style",
  description: "로컬 SQLite 기반 노션 스타일 개인 일정 관리 앱",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body
        className="min-h-screen bg-white text-[#111111] antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
