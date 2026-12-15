import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="flex-1 flex items-center justify-center px-4 py-20">
      <div className="w-full max-w-[480px] rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-6 text-center space-y-4">
        <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-input)] border border-[var(--border-default)] font-mono tabular-nums text-[12px] font-semibold text-[var(--accent-bridge)]">
          404
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[18px] font-bold text-[var(--ink-primary)]">
            페이지를 찾을 수 없습니다
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
            입력한 주소가 잘못되었거나 이동된 페이지입니다. 교배 계산기나 팰 도감으로 이동해 계속 이용하실 수 있습니다.
          </p>
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            className="inline-flex items-center justify-center h-9 px-4 rounded-[var(--radius-sm)] bg-[var(--accent-bridge)] text-[var(--ink-inverse)] text-[13px] font-bold hover:bg-[var(--accent-bridge-hover)] transition-colors"
          >
            교배 계산기로 이동
          </Link>
          <Link
            href="/pals"
            className="inline-flex items-center justify-center h-9 px-4 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border-default)] text-[var(--ink-primary)] text-[13px] font-semibold hover:border-[var(--border-strong)] transition-colors"
          >
            팰 도감 보기
          </Link>
        </div>
      </div>
    </main>
  );
}
