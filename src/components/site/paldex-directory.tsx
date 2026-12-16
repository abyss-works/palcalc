"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  ElementBadge,
  FilterChip,
  PalAvatar,
  SearchInput,
  WORK_SUITABILITIES,
} from "@/components/ui";
import type { WorkSuitabilityId } from "@/data/schema";
import { PAL_ELEMENTS, type PalElementId } from "@/design-system/tokens";

type SortKey = "dex-asc" | "rank-asc" | "rank-desc" | "food-asc";

const INITIAL_VISIBLE = 48;

const WORK_LABEL_BY_ID: Readonly<Record<WorkSuitabilityId, string>> =
  Object.fromEntries(WORK_SUITABILITIES.map((w) => [w.id, w.labelKo])) as Record<
    WorkSuitabilityId,
    string
  >;

const SORT_OPTIONS: ReadonlyArray<{ id: SortKey; label: string }> = [
  { id: "dex-asc", label: "도감 번호순" },
  { id: "rank-asc", label: "교배력 낮은순" },
  { id: "rank-desc", label: "교배력 높은순" },
  { id: "food-asc", label: "식사량 적은순" },
];

export interface PaldexItem {
  id: string;
  dexNo: string;
  dexNumber: number;
  nameKo: string;
  nameEn: string;
  elements: readonly PalElementId[];
  combiRank: number;
  foodAmount: number;
  nocturnal: boolean;
  selfBreedOnly: boolean;
  works: readonly (readonly [WorkSuitabilityId, number])[];
  iconUrl?: string;
}

export interface PaldexDirectoryProps {
  items: readonly PaldexItem[];
}

function getWorkLevel(
  works: readonly (readonly [WorkSuitabilityId, number])[],
  workId: WorkSuitabilityId,
): number {
  for (const [id, lv] of works) {
    if (id === workId) return lv;
  }
  return 0;
}

export function PaldexDirectory({ items }: PaldexDirectoryProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [elementFilter, setElementFilter] = useState<PalElementId | "all">("all");
  const [workFilter, setWorkFilter] = useState<WorkSuitabilityId | "all">("all");
  const [nocturnalOnly, setNocturnalOnly] = useState(false);
  const [selfBreedOnly, setSelfBreedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("dex-asc");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const prefetchedRef = useRef<Set<string>>(new Set());
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  const preloadPal = useCallback(
    (palId: string) => {
      if (prefetchedRef.current.has(palId)) return;
      prefetchedRef.current.add(palId);
      router.prefetch(`/pals/${palId}`);
    },
    [router],
  );

  const activeFilterCount =
    (elementFilter !== "all" ? 1 : 0) +
    (workFilter !== "all" ? 1 : 0) +
    (nocturnalOnly ? 1 : 0) +
    (selfBreedOnly ? 1 : 0);

  const hasActiveFilter = query.trim().length > 0 || activeFilterCount > 0;

  const resetFilters = () => {
    setQuery("");
    setElementFilter("all");
    setWorkFilter("all");
    setNocturnalOnly(false);
    setSelfBreedOnly(false);
    setVisibleCount(INITIAL_VISIBLE);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qNum = q.replace(/^#/, "");

    const list = items.filter((sp) => {
      if (elementFilter !== "all" && !sp.elements.includes(elementFilter)) {
        return false;
      }
      if (workFilter !== "all" && getWorkLevel(sp.works, workFilter) <= 0) {
        return false;
      }
      if (nocturnalOnly && !sp.nocturnal) {
        return false;
      }
      if (selfBreedOnly && !sp.selfBreedOnly) {
        return false;
      }
      if (q.length > 0) {
        const hit =
          sp.nameKo.toLowerCase().includes(q) ||
          sp.nameEn.toLowerCase().includes(q) ||
          sp.dexNo.toLowerCase().includes(q) ||
          String(sp.dexNumber) === qNum;
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (workFilter !== "all") {
        const wa = getWorkLevel(a.works, workFilter);
        const wb = getWorkLevel(b.works, workFilter);
        if (wa !== wb) return wb - wa;
      }
      if (sortBy === "rank-asc") {
        const rankA = a.combiRank;
        const rankB = b.combiRank;
        if (rankA !== rankB) return rankA - rankB;
      } else if (sortBy === "rank-desc") {
        const rankA = a.combiRank;
        const rankB = b.combiRank;
        if (rankA !== rankB) return rankB - rankA;
      } else if (sortBy === "food-asc") {
        if (a.foodAmount !== b.foodAmount) return a.foodAmount - b.foodAmount;
      }
      if (a.dexNumber !== b.dexNumber) return a.dexNumber - b.dexNumber;
      return a.dexNo.localeCompare(b.dexNo);
    });
  }, [items, query, elementFilter, workFilter, nocturnalOnly, selfBreedOnly, sortBy]);

  const hasMore = visibleCount < filtered.length;

  useEffect(() => {
    if (!hasMore) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) =>
            Math.min(filtered.length, prev + INITIAL_VISIBLE),
          );
        }
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, filtered.length]);

  const activeElementLabel =
    elementFilter !== "all"
      ? PAL_ELEMENTS.find((e) => e.id === elementFilter)?.labelKo
      : null;
  const activeWorkLabel =
    workFilter !== "all"
      ? WORK_SUITABILITIES.find((w) => w.id === workFilter)?.labelKo
      : null;

  return (
    <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[var(--ink-primary)]">
            팰 도감
          </h1>
          <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
            {filtered.length}/{items.length}종
          </span>
        </div>
        <p className="hidden sm:block text-[12px] text-[var(--ink-secondary)]">
          속성과 작업 적성으로 팰을 찾고 서식지와 교배 조합을 확인하세요.
        </p>
      </div>

      <section className="p-3 sm:p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="flex-1 min-w-[180px]">
            <SearchInput
              label="팰 검색"
              hideLabel
              value={query}
              onChange={(val) => {
                setQuery(val);
                setVisibleCount(INITIAL_VISIBLE);
              }}
              placeholder="이름 또는 도감번호 검색 (#100, 아누비스)"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            className={[
              "h-9 px-3 rounded-[var(--radius-sm)] text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap",
              filtersOpen || activeFilterCount > 0
                ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                : "bg-[var(--surface-input)] border-[var(--border-default)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
            ].join(" ")}
          >
            {activeFilterCount > 0 ? `필터 (${activeFilterCount})` : "필터"}
          </button>
          <select
            aria-label="정렬 기준"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortKey);
              setVisibleCount(INITIAL_VISIBLE);
            }}
            className="h-9 px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-input)] border border-[var(--border-default)] text-[12px] text-[var(--ink-primary)] cursor-pointer"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {!filtersOpen && activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeElementLabel && (
              <FilterChip
                label={`속성 ${activeElementLabel}`}
                onRemove={() => setElementFilter("all")}
              />
            )}
            {activeWorkLabel && (
              <FilterChip
                label={`적성 ${activeWorkLabel}`}
                onRemove={() => setWorkFilter("all")}
              />
            )}
            {nocturnalOnly && (
              <FilterChip
                label="야행성"
                onRemove={() => setNocturnalOnly(false)}
              />
            )}
            {selfBreedOnly && (
              <FilterChip
                label="동종 전용"
                onRemove={() => setSelfBreedOnly(false)}
              />
            )}
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              초기화
            </Button>
          </div>
        )}

        {filtersOpen && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mr-1">
                속성
              </span>
              <button
                type="button"
                onClick={() => {
                  setElementFilter("all");
                  setVisibleCount(INITIAL_VISIBLE);
                }}
                className={[
                  "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                  elementFilter === "all"
                    ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                    : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                전체
              </button>
              {PAL_ELEMENTS.map((el) => (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => {
                    setElementFilter(el.id);
                    setVisibleCount(INITIAL_VISIBLE);
                  }}
                  className={[
                    "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                    elementFilter === el.id
                      ? "bg-[var(--surface-raised)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                      : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                  ].join(" ")}
                >
                  {el.labelKo}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mr-1">
                적성
              </span>
              <button
                type="button"
                onClick={() => {
                  setWorkFilter("all");
                  setVisibleCount(INITIAL_VISIBLE);
                }}
                className={[
                  "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                  workFilter === "all"
                    ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                    : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                전체
              </button>
              {WORK_SUITABILITIES.map((work) => (
                <button
                  key={work.id}
                  type="button"
                  onClick={() => {
                    setWorkFilter(work.id);
                    setVisibleCount(INITIAL_VISIBLE);
                  }}
                  className={[
                    "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                    workFilter === work.id
                      ? "bg-[var(--accent-bridge-tint)] border-[var(--accent-bridge)] text-[var(--ink-primary)]"
                      : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                  ].join(" ")}
                >
                  {work.labelKo}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNocturnalOnly((v) => !v);
                    setVisibleCount(INITIAL_VISIBLE);
                  }}
                  className={[
                    "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                    nocturnalOnly
                      ? "bg-indigo-500/20 border-indigo-400 text-indigo-200"
                      : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                  ].join(" ")}
                >
                  야행성만
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelfBreedOnly((v) => !v);
                    setVisibleCount(INITIAL_VISIBLE);
                  }}
                  className={[
                    "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                    selfBreedOnly
                      ? "bg-amber-500/20 border-amber-400 text-amber-200"
                      : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                  ].join(" ")}
                >
                  동종 전용만
                </button>
              </div>
              {hasActiveFilter && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  필터 초기화
                </Button>
              )}
            </div>
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-center space-y-3">
          <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
            조건에 맞는 팰이 없습니다.
          </p>
          <p className="text-[12px] text-[var(--ink-muted)]">
            검색어나 속성, 작업 적성 필터를 조정해 다시 확인해 보세요.
          </p>
          <div>
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              필터 초기화
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
            {filtered.slice(0, visibleCount).map((sp) => {
              const iconUrl = sp.iconUrl ?? `/assets/pals/${sp.id}.webp`;
              return (
                <Link
                  key={sp.id}
                  href={`/pals/${sp.id}`}
                  prefetch={false}
                  onMouseEnter={() => preloadPal(sp.id)}
                  onFocus={() => preloadPal(sp.id)}
                  style={{
                    contentVisibility: "auto",
                    containIntrinsicSize: "auto 124px",
                  }}
                  className="group flex flex-col gap-2 p-2.5 sm:p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent-signal)] hover:bg-[var(--surface-raised)] transition-colors"
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <PalAvatar
                      nameKo={sp.nameKo}
                      elements={sp.elements}
                      iconUrl={iconUrl}
                      size="md"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-baseline justify-between gap-1">
                        <div className="flex items-baseline gap-1 min-w-0">
                          <span className="font-mono tabular-nums text-[10px] sm:text-[11px] text-[var(--ink-muted)] shrink-0">
                            {sp.dexNo}
                          </span>
                          <span className="text-[13px] sm:text-[14px] font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-signal)] transition-colors truncate">
                            {sp.nameKo}
                          </span>
                        </div>
                        <span className="hidden sm:inline font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                          {sp.combiRank}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {sp.elements.map((el) => (
                          <ElementBadge key={el} element={el} />
                        ))}
                        {sp.selfBreedOnly && (
                          <span className="hidden sm:inline px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-amber-500/15 text-[10px] font-semibold text-amber-200">
                            동종 전용
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {sp.works.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-[var(--border-subtle)]/70">
                      {sp.works.slice(0, 4).map(([wId, lv]) => {
                        const isMatched = workFilter === wId;
                        return (
                          <span
                            key={wId}
                            className={[
                              "px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[10px] sm:text-[11px] font-medium font-mono tabular-nums",
                              isMatched
                                ? "bg-[var(--accent-bridge-tint)] text-[var(--accent-bridge-hover)] border border-[var(--accent-bridge)]/60"
                                : "bg-[var(--surface-canvas)] text-[var(--ink-secondary)]",
                            ].join(" ")}
                          >
                            {WORK_LABEL_BY_ID[wId]} {lv}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
          {hasMore && (
            <div
              ref={loadMoreSentinelRef}
              className="pt-2 flex justify-center"
            >
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(filtered.length, prev + INITIAL_VISIBLE),
                  )
                }
              >
                더 보기 ({visibleCount} / {filtered.length})
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
