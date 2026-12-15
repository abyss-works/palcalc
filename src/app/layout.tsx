import type { Metadata, Viewport } from "next";
import "@fontsource/noto-sans-kr/400.css";
import "@fontsource/noto-sans-kr/500.css";
import "@fontsource/noto-sans-kr/700.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import { SiteShell } from "@/components/site/site-shell";
import "./globals.css";

const SITE_DESCRIPTION =
  "출발 팰에서 여러 목표 팰까지 다단계 교배 경로와 공통 중간 팰을 찾아주는 팰월드 교배 계산기와 팰 도감입니다.";

export const metadata: Metadata = {
  ...(process.env.NEXT_PUBLIC_SITE_URL
    ? { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL) }
    : {}),
  title: {
    default: "PalCalc | 팰월드 교배 계산기",
    template: "%s | PalCalc",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "PalCalc",
    title: "PalCalc | 팰월드 교배 계산기",
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary",
    title: "PalCalc | 팰월드 교배 계산기",
    description: SITE_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
