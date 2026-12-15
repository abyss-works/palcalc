"use client";

import Link from "next/link";
import { Button } from "@/components/ui";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex-1 flex items-center justify-center px-4 py-20">
      <div className="w-full max-w-[480px] rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--status-error-border)] p-6 text-center space-y-4">
        <div className="space-y-1.5">
          <h1 className="text-[18px] font-bold text-[var(--ink-primary)]">
            화면을 불러오는 중 문제가 발생했습니다
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
            잠시 후 다시 시도하거나 교배 계산기 홈으로 이동해 주세요.
          </p>
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          <Button variant="primary" size="sm" onClick={reset}>
            다시 시도
          </Button>
          <Link
            href="/"
            className="inline-flex items-center justify-center h-8 px-3.5 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border-default)] text-[13px] font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            홈으로 이동
          </Link>
        </div>
      </div>
    </main>
  );
}
