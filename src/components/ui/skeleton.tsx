export function SkeletonLine({
  className = "h-4 w-full",
}: {
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[var(--radius-xs)] bg-[var(--surface-raised)] animate-status-pulse ${className}`}
    />
  );
}

export function TableSkeleton({ rows = 4, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="flex flex-col gap-2.5 p-3" aria-label="표 데이터 불러오는 중" aria-busy="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="grid gap-3 items-center"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <SkeletonLine key={c} className={c === 0 ? "h-4 w-4/5" : "h-3.5 w-3/5"} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function GraphSkeleton() {
  return (
    <div
      className="h-full min-h-[260px] w-full flex items-center justify-around px-8 py-10"
      aria-label="교배 트리 계산 중"
      aria-busy="true"
    >
      <div className="w-44 h-20 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-3 flex flex-col gap-2">
        <SkeletonLine className="h-4 w-24" />
        <SkeletonLine className="h-3 w-32" />
      </div>
      <div className="w-48 h-24 rounded-[var(--radius-md)] border border-[var(--accent-bridge-tint)] bg-[var(--surface-bridge)] p-3 flex flex-col gap-2">
        <SkeletonLine className="h-4 w-28" />
        <SkeletonLine className="h-3 w-36" />
        <SkeletonLine className="h-3 w-20" />
      </div>
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-44 h-16 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-3 flex flex-col gap-1.5"
          >
            <SkeletonLine className="h-3.5 w-24" />
            <SkeletonLine className="h-3 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}
