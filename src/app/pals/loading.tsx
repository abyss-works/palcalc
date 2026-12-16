import { SkeletonLine } from "@/components/ui";

export default function PalsLoading() {
  return (
    <main
      className="max-w-[1440px] w-full mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4"
      aria-label="팰 도감 불러오는 중"
      aria-busy="true"
    >
      <div className="flex items-baseline justify-between gap-2">
        <SkeletonLine className="h-6 w-28" />
        <SkeletonLine className="hidden sm:block h-4 w-64" />
      </div>

      <section className="p-3 sm:p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <SkeletonLine className="h-9 flex-1" />
          <SkeletonLine className="h-9 w-16" />
          <SkeletonLine className="h-9 w-28" />
        </div>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
        {Array.from({ length: 16 }).map((_, idx) => (
          <div
            key={idx}
            className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-10 h-10 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] animate-status-pulse shrink-0" />
              <div className="flex-1 space-y-1.5">
                <SkeletonLine className="h-4 w-24" />
                <SkeletonLine className="h-4 w-16" />
              </div>
            </div>
            <SkeletonLine className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    </main>
  );
}
