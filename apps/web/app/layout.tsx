import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = {
  title: "易捷售｜短视频获客内容助手",
  description: "帮助个人商户快速生成能直接拍摄的抖音获客内容。",
  icons: {
    icon: "/images/yijieshou-app-icon.png",
    apple: "/images/yijieshou-app-icon.png"
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
