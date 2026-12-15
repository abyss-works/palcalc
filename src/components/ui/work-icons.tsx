"use client";

import type { PassiveSkill, WorkSuitabilityId } from "@/data/schema";

export interface WorkSuitabilityMeta {
  id: WorkSuitabilityId;
  labelKo: string;
  color: string;
}

export const WORK_SUITABILITIES: readonly WorkSuitabilityMeta[] = [
  { id: "kindling", labelKo: "불 피우기", color: "#F97316" },
  { id: "watering", labelKo: "관개", color: "#38BDF8" },
  { id: "planting", labelKo: "파종", color: "#4ADE80" },
  { id: "electricity", labelKo: "발전", color: "#FACC15" },
  { id: "handiwork", labelKo: "수작업", color: "#FBBF24" },
  { id: "gathering", labelKo: "채집", color: "#34D399" },
  { id: "lumbering", labelKo: "벌목", color: "#D97706" },
  { id: "mining", labelKo: "채굴", color: "#94A3B8" },
  { id: "medicine", labelKo: "제약", color: "#A3E635" },
  { id: "cooling", labelKo: "냉각", color: "#67E8F9" },
  { id: "transporting", labelKo: "운반", color: "#CBD5E1" },
  { id: "farming", labelKo: "목장", color: "#F59E0B" },
] as const;

export const WORK_SUITABILITY_MAP: Readonly<
  Record<WorkSuitabilityId, WorkSuitabilityMeta>
> = Object.fromEntries(
  WORK_SUITABILITIES.map((item) => [item.id, item]),
) as Record<WorkSuitabilityId, WorkSuitabilityMeta>;

export function WorkSuitabilityIcon({
  id,
  size = 18,
  active = true,
}: {
  id: WorkSuitabilityId;
  size?: number;
  active?: boolean;
}) {
  const color = active ? WORK_SUITABILITY_MAP[id].color : "currentColor";
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none",
    "aria-hidden": true as const,
  };

  switch (id) {
    case "kindling":
      return (
        <svg {...common}>
          <path
            d="M10.5 2.5C11.5 5.4 15 6.8 15 11a5 5 0 0 1-10 0c0-2.6 1.6-4.3 2.8-5.4-.1 1.6.7 2.5 1.5 2.8.1-2.2.7-4.2 1.2-5.9Z"
            fill={color}
          />
          <path d="M5 17h10" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "watering":
      return (
        <svg {...common}>
          <path
            d="M10 2.5C7 6.8 5 9.4 5 12.2a5 5 0 0 0 10 0C15 9.4 13 6.8 10 2.5Z"
            fill={color}
          />
        </svg>
      );
    case "planting":
      return (
        <svg {...common}>
          <path
            d="M10 16.5V9M10 10.5C10 7.2 7.5 5 4.2 5c0 3.3 2.2 5.5 5.8 5.5Zm0-1.5c0-3 2.4-5.2 5.8-5.2 0 3.2-2.2 5.2-5.8 5.2Z"
            stroke={color}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "electricity":
      return (
        <svg {...common}>
          <path
            d="M11.2 2.2 5 11h4.6l-.8 6.8L15 9h-4.6l.8-6.8Z"
            fill={color}
          />
        </svg>
      );
    case "handiwork":
      return (
        <svg {...common}>
          <path
            d="M6.2 10.5V5.8a1 1 0 1 1 2 0V9.5m0-4.7a1 1 0 1 1 2 0V9.5m0-3.9a1 1 0 1 1 2 0V10m0-3.2a1 1 0 1 1 2 0V12a5 5 0 0 1-5 5H8.5a4.3 4.3 0 0 1-4-2.8l-1-2.7a1 1 0 0 1 1.7-1l1 .8Z"
            stroke={color}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "gathering":
      return (
        <svg {...common}>
          <path
            d="M10 17V4M10 7 6.5 4.5M10 10.5 6 8M10 14 6.5 11.5M10 7l3.5-2.5M10 10.5l4-2.5M10 14l3.5-2.5"
            stroke={color}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "lumbering":
      return (
        <svg {...common}>
          <circle cx="6.5" cy="13.5" r="2.7" stroke={color} strokeWidth="1.6" />
          <circle cx="13" cy="13.5" r="2.7" stroke={color} strokeWidth="1.6" />
          <circle cx="9.8" cy="8.2" r="2.7" stroke={color} strokeWidth="1.6" />
        </svg>
      );
    case "mining":
      return (
        <svg {...common}>
          <path
            d="M4.2 6.8C6.6 4.2 10.6 3.8 14.2 5.4l1.6 1.6-2 1.2-2.1-1.3-6.6 8.9-1.5-1.4 6.7-8.4-2.5-.6-2.4 2.4-1.2-1Z"
            fill={color}
          />
        </svg>
      );
    case "medicine":
      return (
        <svg {...common}>
          <path
            d="M8 3.5h4M9 3.5v3.2L5.2 13.8A2 2 0 0 0 7 16.5h6a2 2 0 0 0 1.8-2.7L11 6.7V3.5"
            stroke={color}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M6.8 12.5h6.4" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "cooling":
      return (
        <svg {...common}>
          <path
            d="M10 2.5v15M3.5 6.2l13 7.6M16.5 6.2l-13 7.6M8.2 4.2 10 5.8l1.8-1.6M8.2 15.8 10 14.2l1.8 1.6"
            stroke={color}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "transporting":
      return (
        <svg {...common}>
          <path
            d="M10 3 16.5 6.5v7L10 17l-6.5-3.5v-7L10 3Z"
            stroke={color}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M3.5 6.5 10 10l6.5-3.5M10 10v7"
            stroke={color}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "farming":
      return (
        <svg {...common}>
          <path
            d="M4.5 5.5v9M10 5.5v9M15.5 5.5v9M2.8 8.2h14.4M2.8 12.2h14.4"
            stroke={color}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

export function WorkSuitabilityStrip({
  workSuitabilities,
  compact = false,
}: {
  workSuitabilities: Partial<Record<WorkSuitabilityId, number>>;
  compact?: boolean;
}) {
  return (
    <div
      className={[
        "grid grid-cols-6 sm:grid-cols-12 rounded-[var(--radius-sm)] bg-[var(--surface-base)] border border-[var(--border-subtle)]",
        compact ? "gap-1 px-2 py-1.5" : "gap-1.5 px-2.5 py-2",
      ].join(" ")}
      aria-label="작업 적성"
    >
      {WORK_SUITABILITIES.map((work) => {
        const level = workSuitabilities[work.id] ?? 0;
        const active = level > 0;
        return (
          <div
            key={work.id}
            aria-label={active ? `${work.labelKo} ${level}` : `${work.labelKo} 없음`}
            className={[
              "relative flex items-center justify-center rounded-[var(--radius-xs)]",
              compact ? "h-7" : "h-8",
              active ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)] opacity-25",
            ].join(" ")}
          >
            <WorkSuitabilityIcon id={work.id} size={compact ? 15 : 18} active={active} />
            {active && (
              <span className="absolute -bottom-0.5 -right-0.5 font-mono tabular-nums text-[11px] font-bold leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {level}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FoodAmountMeter({
  foodAmount,
  max = 10,
}: {
  foodAmount: number;
  max?: number;
}) {
  const clamped = Math.max(0, Math.min(max, foodAmount));
  return (
    <div
      className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-base)] border border-[var(--border-subtle)]"
      aria-label={`식사량 ${clamped} / ${max}`}
    >
      <span className="text-[12px] font-medium text-[var(--ink-secondary)] shrink-0">
        식사량
      </span>
      <div className="flex items-center gap-1">
        {Array.from({ length: max }).map((_, idx) => {
          const filled = idx < clamped;
          return (
            <svg
              key={idx}
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3.2 11.4C2 10.2 2.4 7.7 4.6 5.5 6.8 3.3 9.8 2.4 11.6 3.2c1.8.8 2 3.3-.2 5.5-2.2 2.2-6.8 4-8.2 2.7Z"
                fill={filled ? "#F59E0B" : "#334155"}
              />
              {filled && (
                <path
                  d="M6.2 5.8 8 7.2M8.4 4.4 10 5.6"
                  stroke="#FEF3C7"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
              )}
            </svg>
          );
        })}
        <span className="ml-1.5 font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
          {clamped}/{max}
        </span>
      </div>
    </div>
  );
}

export function PassiveTierBadge({
  passive,
  onRemove,
}: {
  passive: Pick<PassiveSkill, "id" | "nameKo" | "rank">;
  onRemove?: () => void;
}) {
  const tierStyle =
    passive.rank >= 4
      ? "bg-gradient-to-r from-cyan-500/20 via-fuchsia-500/20 to-amber-400/20 border-cyan-300/60 text-cyan-100"
      : passive.rank >= 2
        ? "bg-amber-500/15 border-amber-400/50 text-amber-200"
        : passive.rank < 0
          ? "bg-rose-500/15 border-rose-400/50 text-rose-200"
          : "bg-[var(--surface-raised)] border-[var(--border-strong)] text-[var(--ink-primary)]";

  const chevron =
    passive.rank >= 3
      ? "▲▲▲"
      : passive.rank === 2
        ? "▲▲"
        : passive.rank >= 1
          ? "▲"
          : passive.rank <= -2
            ? "▼▼"
            : "▼";

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-xs)] border text-[12px] font-semibold",
        tierStyle,
      ].join(" ")}
    >
      <span className="text-[9px] tracking-tighter opacity-90" aria-hidden="true">
        {chevron}
      </span>
      <span>{passive.nameKo}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${passive.nameKo} 제거`}
          className="ml-0.5 opacity-75 hover:opacity-100 cursor-pointer"
        >
          ×
        </button>
      )}
    </span>
  );
}
