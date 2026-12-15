import type { Metadata } from "next";
import "@fontsource/noto-sans-kr/400.css";
import "@fontsource/noto-sans-kr/500.css";
import "@fontsource/noto-sans-kr/700.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "palcalc — 팰월드 1:N 교배 트리 & 공통 다리 계산기",
  description:
    "단일 출발 팰에서 복수 목적지 팰까지 다단계 교배 트리 전체 탐색과 공통 중간 다리(브릿지 팰) 최적화를 제공하는 팰월드 교배 계산기입니다.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
