import Link from "next/link";

const FOOTER_LINKS = [
  { href: "/", label: "교배 계산기" },
  { href: "/pals", label: "팰 도감" },
  { href: "/combinations", label: "특수 교배표" },
  { href: "/guide", label: "사용 안내" },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-rail)] mt-10 pb-20 md:pb-6">
      <div className="max-w-[1440px] mx-auto px-4 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[12px] text-[var(--ink-muted)]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <Link
              href="/"
              className="text-[13px] font-bold text-[var(--ink-primary)] hover:text-[var(--accent-signal)] transition-colors"
            >
              PalCalc
            </Link>
            <span>팰월드 교배 계산기와 팰 도감</span>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            팬이 제작한 비공식 도구이며 게임 자산과 저작권은 Pocketpair에 있습니다.
          </p>
        </div>

        <nav aria-label="하단 메뉴" className="hidden md:flex flex-wrap items-center gap-4">
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors whitespace-nowrap"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
