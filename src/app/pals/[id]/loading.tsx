import { SkeletonLine } from "@/components/ui";

export default function PalDetailLoading() {
  return (
    <main
      className="max-w-[1440px] w-full mx-auto px-4 py-6 space-y-5"
      aria-label="팰 상세 정보 불러오는 중"
      aria-busy="true"
    >
      <div className="flex items-center gap-2">
        <SkeletonLine className="h-3.5 w-14" />
        <SkeletonLine className="h-3.5 w-24" />
      </div>

      <section className="p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-[var(--radius-md)] bg-[var(--surface-raised)] animate-status-pulse shrink-0" />
          <div className="space-y-2 min-w-0">
            <SkeletonLine className="h-6 w-44" />
            <div className="flex items-center gap-2">
              <SkeletonLine className="h-5 w-16" />
              <SkeletonLine className="h-5 w-20" />
            </div>
            <SkeletonLine className="h-3.5 w-52" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SkeletonLine className="h-8 w-32" />
          <SkeletonLine className="h-8 w-32" />
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-5 items-start">
        <div className="p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-4">
          <SkeletonLine className="h-4 w-24" />
          <SkeletonLine className="h-10 w-full" />
          <SkeletonLine className="h-4 w-28" />
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <SkeletonLine key={i} className="h-14 w-full" />
            ))}
          </div>
          <SkeletonLine className="h-20 w-full" />
        </div>

        <div className="p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-3">
          <SkeletonLine className="h-4 w-36" />
          <div className="aspect-square w-full max-w-[540px] mx-auto rounded-[var(--radius-md)] bg-[var(--surface-raised)] animate-status-pulse" />
        </div>
      </section>
    </main>
  );
}
