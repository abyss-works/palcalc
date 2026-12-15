"use client";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  badge?: string;
}

export function Tabs<T extends string>({
  ariaLabel,
  items,
  activeId,
  onChange,
}: {
  ariaLabel: string;
  items: readonly TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 border-b border-[var(--border-subtle)] max-w-full"
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={[
              "relative shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-3.5 sm:py-2.5 text-[12px] sm:text-[13px] whitespace-nowrap cursor-pointer",
              "border-b-2 -mb-px transition-colors duration-150",
              isActive
                ? "border-[var(--accent-bridge)] text-[var(--ink-primary)] font-bold"
                : "border-transparent text-[var(--ink-muted)] font-medium hover:text-[var(--ink-primary)] hover:bg-[var(--surface-panel)]",
            ].join(" ")}
          >
            <span>{item.label}</span>
            {item.badge ? (
              <span
                className={[
                  "px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-mono tabular-nums",
                  isActive
                    ? "bg-[var(--accent-bridge-tint)] text-[var(--accent-bridge-hover)]"
                    : "bg-[var(--surface-panel)] text-[var(--ink-secondary)]",
                ].join(" ")}
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
