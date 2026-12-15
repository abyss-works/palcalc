"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface SiteNavItem {
  href: string;
  label: string;
  match: (pathname: string) => boolean;
}

const SITE_NAV_ITEMS: readonly SiteNavItem[] = [
  {
    href: "/",
    label: "교배 계산기",
    match: (pathname) => pathname === "/",
  },
  {
    href: "/pals",
    label: "팰 도감",
    match: (pathname) => pathname === "/pals" || pathname.startsWith("/pals/"),
  },
  {
    href: "/combinations",
    label: "특수 교배표",
    match: (pathname) => pathname === "/combinations",
  },
  {
    href: "/guide",
    label: "사용 안내",
    match: (pathname) => pathname === "/guide",
  },
];

export function SiteHeader() {
  const pathname = usePathname() ?? "/";

  const handleBrandClick = () => {
    if (pathname === "/" && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-rail)]/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-4">
        <div className="h-12 md:h-14 flex items-center justify-between gap-4">
          <Link
            href="/"
            onClick={handleBrandClick}
            className="inline-flex items-baseline gap-2.5 min-w-0 group rounded-[var(--radius-xs)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
          >
            <span className="text-[18px] font-bold tracking-tight text-[var(--ink-primary)] group-hover:text-[var(--accent-signal)] transition-colors whitespace-nowrap">
              PalCalc
            </span>
            <span className="text-[12px] text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)] transition-colors truncate">
              팰월드 교배 계산기
            </span>
          </Link>

          <nav aria-label="주 메뉴" className="hidden md:flex items-center gap-1 h-full">
            {SITE_NAV_ITEMS.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "relative h-full inline-flex items-center px-3.5 text-[13px] whitespace-nowrap transition-colors",
                    active
                      ? "font-semibold text-[var(--ink-primary)]"
                      : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)]/60",
                  ].join(" ")}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2px] bg-[var(--accent-bridge)] rounded-t-full"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <nav
          aria-label="모바일 주 메뉴"
          className="md:hidden grid grid-cols-4 border-t border-[var(--border-subtle)]/70 -mx-4 px-1"
        >
          {SITE_NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "relative h-10 flex items-center justify-center px-1 text-[12px] whitespace-nowrap transition-colors",
                  active
                    ? "font-semibold text-[var(--ink-primary)]"
                    : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[2px] bg-[var(--accent-bridge)] rounded-t-full"
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
