"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavIconId = "calc" | "pals" | "combo" | "guide";

interface SiteNavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: NavIconId;
  match: (pathname: string) => boolean;
}

const SITE_NAV_ITEMS: readonly SiteNavItem[] = [
  {
    href: "/",
    label: "교배 계산기",
    mobileLabel: "계산기",
    icon: "calc",
    match: (pathname) => pathname === "/",
  },
  {
    href: "/pals",
    label: "팰 도감",
    mobileLabel: "팰 도감",
    icon: "pals",
    match: (pathname) => pathname === "/pals" || pathname.startsWith("/pals/"),
  },
  {
    href: "/combinations",
    label: "특수 교배표",
    mobileLabel: "특수 교배",
    icon: "combo",
    match: (pathname) => pathname === "/combinations",
  },
  {
    href: "/guide",
    label: "사용 안내",
    mobileLabel: "안내",
    icon: "guide",
    match: (pathname) => pathname === "/guide",
  },
];

function NavIcon({ id }: { id: NavIconId }) {
  if (id === "calc") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="6" r="3" />
        <circle cx="18" cy="18" r="3" />
        <path d="M9 11l6-3.5M9 13l6 3.5" />
      </svg>
    );
  }
  if (id === "pals") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="7" height="7" rx="1.5" />
        <rect x="13" y="4" width="7" height="7" rx="1.5" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" />
        <rect x="13" y="13" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (id === "combo") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8z" />
      </svg>
    );
  }
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 10v6" />
      <circle cx="12" cy="7.2" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SiteHeader() {
  const pathname = usePathname() ?? "/";

  const handleBrandClick = () => {
    if (pathname === "/" && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <>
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
              <span className="hidden sm:inline text-[12px] text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)] transition-colors truncate">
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
        </div>
      </header>

      <nav
        aria-label="모바일 하단 메뉴"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-rail)]/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-14">
          {SITE_NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "relative flex flex-col items-center justify-center gap-0.5 text-[11px] whitespace-nowrap transition-colors",
                  active
                    ? "font-bold text-[var(--accent-bridge-hover)]"
                    : "font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-[2px] bg-[var(--accent-bridge)] rounded-b-full"
                  />
                )}
                <NavIcon id={item.icon} />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
