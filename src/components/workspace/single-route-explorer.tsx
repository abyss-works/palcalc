"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Button, GraphSkeleton, PalAvatar, SearchInput } from "@/components/ui";
import type { PalSpecies } from "@/data/schema";
import type {
  TargetRouteDepthBucket,
  TargetRouteOption,
  TargetRoutesResult,
} from "@/engine/types";

type RouteSortKey = "recommended" | "partners-desc" | "special-first" | "dex-asc";

const ROUTE_SORT_OPTIONS: ReadonlyArray<{ id: RouteSortKey; label: string }> = [
  { id: "recommended", label: "추천순" },
  { id: "partners-desc", label: "파트너 많은 순" },
  { id: "special-first", label: "특수 교배 우선" },
  { id: "dex-asc", label: "도감순" },
];

const INITIAL_VISIBLE = 12;

export interface SingleRouteExplorerProps {
  result: TargetRoutesResult | null;
  loading: boolean;
  speciesById: ReadonlyMap<string, PalSpecies>;
  ownedSet: ReadonlySet<string>;
  activeBucket: TargetRouteDepthBucket | null;
  selectedRoute: TargetRouteOption | null;
  onSelectSteps: (steps: number) => void;
  onSelectRoute: (route: TargetRouteOption) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  maxDepth: number;
  onIncreaseMaxDepth?: () => void;
  graphNode: ReactNode;
  onInspectPal: (palId: string) => void;
  onHoverPal: (sp: PalSpecies, rect: DOMRect, allow?: boolean) => void;
  onLeavePal: () => void;
}

export function SingleRouteExplorer({
  result,
  loading,
  speciesById,
  ownedSet,
  activeBucket,
  selectedRoute,
  onSelectSteps,
  onSelectRoute,
  searchQuery,
  onSearchChange,
  maxDepth,
  onIncreaseMaxDepth,
  graphNode,
  onInspectPal,
  onHoverPal,
  onLeavePal,
}: SingleRouteExplorerProps) {
  const [sortKey, setSortKey] = useState<RouteSortKey>("recommended");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  const sortedRoutes = useMemo(() => {
    const list = activeBucket?.routes ?? [];
    if (list.length <= 1) return list;

    return [...list].sort((a, b) => {
      if (sortKey === "partners-desc") {
        if (a.minPartnerCount !== b.minPartnerCount) {
          return b.minPartnerCount - a.minPartnerCount;
        }
        if (a.totalPartnerCount !== b.totalPartnerCount) {
          return b.totalPartnerCount - a.totalPartnerCount;
        }
      } else if (sortKey === "special-first") {
        if (a.hasSpecial !== b.hasSpecial) {
          return a.hasSpecial ? -1 : 1;
        }
        if (a.minPartnerCount !== b.minPartnerCount) {
          return b.minPartnerCount - a.minPartnerCount;
        }
      } else if (sortKey === "dex-asc") {
        const len = Math.min(a.palIds.length, b.palIds.length);
        for (let i = 1; i < len - 1; i++) {
          const da = speciesById.get(a.palIds[i]!)?.dexNumber ?? 9999;
          const db = speciesById.get(b.palIds[i]!)?.dexNumber ?? 9999;
          if (da !== db) return da - db;
        }
      } else {
        const ownedA = a.ownedIntermediateCount + a.ownedPartnerHopCount;
        const ownedB = b.ownedIntermediateCount + b.ownedPartnerHopCount;
        if (ownedA !== ownedB) return ownedB - ownedA;
        if (a.hasSpecial !== b.hasSpecial) return a.hasSpecial ? -1 : 1;
        if (a.minPartnerCount !== b.minPartnerCount) {
          return b.minPartnerCount - a.minPartnerCount;
        }
        if (a.totalPartnerCount !== b.totalPartnerCount) {
          return b.totalPartnerCount - a.totalPartnerCount;
        }
      }
      return a.id.localeCompare(b.id);
    });
  }, [activeBucket, sortKey, speciesById]);

  const buckets = result?.buckets ?? [];
  const visibleRoutes = sortedRoutes.slice(0, visibleCount);
  const remainingCount = Math.max(0, sortedRoutes.length - visibleCount);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
        <div
          role="tablist"
          aria-label="교배 단계별 경로"
          className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 max-w-full"
        >
          {buckets.map((bucket) => {
            const active = activeBucket?.steps === bucket.steps;
            const countLabel = `${bucket.totalCount}${bucket.truncated ? "+" : ""}건`;
            return (
              <button
                key={bucket.steps}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setVisibleCount(INITIAL_VISIBLE);
                  onSelectSteps(bucket.steps);
                }}
                className={[
                  "shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border text-[12px] sm:text-[13px] whitespace-nowrap transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)] font-bold"
                    : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]",
                ].join(" ")}
              >
                <span>{bucket.steps}단계</span>
                <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                  {countLabel}
                </span>
              </button>
            );
          })}
          {!loading && buckets.length === 0 && (
            <span className="text-[12px] text-[var(--ink-muted)]">
              조건에 맞는 단계별 경로가 없습니다.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--ink-muted)]">
              <span className="w-2 h-2 rounded-full bg-[var(--accent-signal)] animate-pulse" />
              <span>경로 탐색 중</span>
            </span>
          )}
          {maxDepth < 5 && onIncreaseMaxDepth && (
            <Button variant="ghost" size="sm" onClick={onIncreaseMaxDepth}>
              + {maxDepth + 1}단계까지 탐색
            </Button>
          )}
        </div>
      </div>

      {loading && !selectedRoute ? (
        <GraphSkeleton />
      ) : selectedRoute ? (
        <div className="rounded-[var(--radius-sm)] bg-[var(--surface-base)] border border-[var(--border-subtle)] p-3">
          {graphNode}
        </div>
      ) : (
        <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-[13px] text-[var(--ink-muted)]">
            {searchQuery.trim()
              ? `"${searchQuery.trim()}" 조건에 맞는 경로가 없습니다.`
              : "현재 교배 조건으로 도달할 수 있는 경로가 없습니다."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {searchQuery.trim() && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setVisibleCount(INITIAL_VISIBLE);
                  onSearchChange("");
                }}
              >
                검색 초기화
              </Button>
            )}
            {maxDepth < 5 && onIncreaseMaxDepth && (
              <Button variant="secondary" size="sm" onClick={onIncreaseMaxDepth}>
                최대 단계 늘리기
              </Button>
            )}
          </div>
        </div>
      )}

      {(buckets.length > 0 || searchQuery.trim().length > 0) && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex-1 min-w-[180px]">
              <SearchInput
                label="경로 내 팰 검색"
                value={searchQuery}
                onChange={(val) => {
                  setVisibleCount(INITIAL_VISIBLE);
                  onSearchChange(val);
                }}
                placeholder="중간 팰 또는 파트너 이름으로 경로 찾기"
              />
            </div>
            <div className="flex items-center gap-2">
              {activeBucket && (
                <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
                  {activeBucket.steps}단계 {activeBucket.totalCount}
                  {activeBucket.truncated ? "+" : ""}건
                </span>
              )}
              <select
                aria-label="경로 정렬 기준"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as RouteSortKey)}
                className="h-9 px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-input)] border border-[var(--border-default)] text-[12px] text-[var(--ink-primary)] cursor-pointer"
              >
                {ROUTE_SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {visibleRoutes.length > 0 && (
            <div className="space-y-1.5">
              {visibleRoutes.map((route) => {
                const isSelected = selectedRoute?.id === route.id;
                const ownedScore =
                  route.ownedIntermediateCount + route.ownedPartnerHopCount;
                const hopCounts = route.edges
                  .map((e) => `${e.partners.length}종`)
                  .join(" / ");

                return (
                  <div
                    key={route.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => onSelectRoute(route)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectRoute(route);
                      }
                    }}
                    className={[
                      "w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border transition-colors cursor-pointer",
                      isSelected
                        ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)]"
                        : "bg-[var(--surface-canvas)] border-[var(--border-subtle)] hover:bg-[var(--surface-raised)] hover:border-[var(--border-strong)]",
                    ].join(" ")}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {route.palIds.map((palId, idx) => {
                        const sp = speciesById.get(palId);
                        const isMid = idx > 0 && idx < route.palIds.length - 1;
                        const isOwnedMid = isMid && ownedSet.has(palId);
                        return (
                          <div
                            key={`${route.id}-${idx}`}
                            className="inline-flex items-center gap-1.5 min-w-0"
                          >
                            {idx > 0 && (
                              <span
                                aria-hidden="true"
                                className="text-[11px] text-[var(--ink-muted)]"
                              >
                                →
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectPal(palId);
                              }}
                              onMouseEnter={(e) => {
                                if (sp) {
                                  onHoverPal(
                                    sp,
                                    e.currentTarget.getBoundingClientRect(),
                                    true,
                                  );
                                }
                              }}
                              onMouseLeave={onLeavePal}
                              className={[
                                "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[12px] sm:text-[13px] hover:bg-[var(--surface-panel)] cursor-pointer min-w-0",
                                idx === 0 || idx === route.palIds.length - 1
                                  ? "font-semibold text-[var(--ink-primary)]"
                                  : isOwnedMid
                                    ? "font-semibold text-[var(--status-ok-ink)]"
                                    : "font-medium text-[var(--ink-secondary)]",
                              ].join(" ")}
                            >
                              <PalAvatar
                                nameKo={sp?.nameKo ?? palId}
                                elements={sp?.elements ?? ["neutral"]}
                                iconUrl={sp?.iconUrl}
                                size="sm"
                              />
                              <span className="truncate">
                                {sp?.nameKo ?? palId}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {ownedScore > 0 && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-ok-bg)] border border-[var(--status-ok-border)] text-[10px] font-semibold text-[var(--status-ok-ink)]">
                          보유 {ownedScore}
                        </span>
                      )}
                      {route.hasSpecial && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/70 text-[10px] font-bold text-[var(--accent-bridge-hover)]">
                          특수
                        </span>
                      )}
                      <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                        파트너 {hopCounts}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {remainingCount > 0 && (
            <div className="flex justify-center pt-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setVisibleCount((n) => n + 16)}
              >
                더 보기 ({remainingCount}건 남음)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
