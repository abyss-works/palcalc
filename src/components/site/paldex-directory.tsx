"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Button,
  ElementBadge,
  PalAvatar,
  SearchInput,
  WORK_SUITABILITIES,
} from "@/components/ui";
import type { PalSpecies, WorkSuitabilityId } from "@/data/schema";
import { PAL_ELEMENTS, type PalElementId } from "@/design-system/tokens";

type SortKey = "dex-asc" | "rank-asc" | "rank-desc" | "food-asc";

const SORT_OPTIONS: ReadonlyArray<{ id: SortKey; label: string }> = [
  { id: "dex-asc", label: "도감 번호순" },
  { id: "rank-asc", label: "교배력 낮은순" },
  { id: "rank-desc", label: "교배력 높은순" },
  { id: "food-asc", label: "식사량 적은순" },
];

export interface PaldexDirectoryProps {
  species: readonly PalSpecies[];
}

export function PaldexDirectory({ species }: PaldexDirectoryProps) {
  const [query, setQuery] = useState("");
  const [elementFilter, setElementFilter] = useState<PalElementId | "all">("all");
  const [workFilter, setWorkFilter] = useState<WorkSuitabilityId | "all">("all");
  const [nocturnalOnly, setNocturnalOnly] = useState(false);
  const [selfBreedOnly, setSelfBreedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("dex-asc");

  const hasActiveFilter =
    query.trim().length > 0 ||
    elementFilter !== "all" ||
    workFilter !== "all" ||
    nocturnalOnly ||
    selfBreedOnly;

  const resetFilters = () => {
    setQuery("");
    setElementFilter("all");
    setWorkFilter("all");
    setNocturnalOnly(false);
    setSelfBreedOnly(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qNum = q.replace(/^#/, "");

    const list = species.filter((sp) => {
      if (elementFilter !== "all" && !sp.elements.includes(elementFilter)) {
        return false;
      }
      if (workFilter !== "all" && (sp.workSuitabilities[workFilter] ?? 0) <= 0) {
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

    const sorted = [...list].sort((a, b) => {
      if (workFilter !== "all") {
        const wa = a.workSuitabilities[workFilter] ?? 0;
        const wb = b.workSuitabilities[workFilter] ?? 0;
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

    return sorted;
  }, [species, query, elementFilter, workFilter, nocturnalOnly, selfBreedOnly, sortBy]);

  return (
    <main className="max-w-[1440px] w-full mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[20px] font-bold tracking-tight text-[var(--ink-primary)]">
              팰 도감
            </h1>
            <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
              {filtered.length} / {species.length}종
            </span>
          </div>
          <p className="text-[13px] text-[var(--ink-secondary)]">
            속성과 작업 적성으로 팰을 찾고 서식지 지도와 교배 조합을 확인할 수 있습니다.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortBy(opt.id)}
              className={[
                "px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-medium transition-colors cursor-pointer border",
                sortBy === opt.id
                  ? "bg-[var(--surface-raised)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                  : "bg-[var(--surface-panel)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <section className="p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] gap-3 items-center">
          <SearchInput
            label="팰 검색"
            hideLabel
            value={query}
            onChange={setQuery}
            placeholder="이름 또는 도감번호 검색 (#100, 아누비스)"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNocturnalOnly((v) => !v)}
              className={[
                "px-3 h-9 rounded-[var(--radius-sm)] text-[12px] font-semibold border transition-colors cursor-pointer",
                nocturnalOnly
                  ? "bg-indigo-500/20 border-indigo-400 text-indigo-200"
                  : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              야행성만
            </button>
            <button
              type="button"
              onClick={() => setSelfBreedOnly((v) => !v)}
              className={[
                "px-3 h-9 rounded-[var(--radius-sm)] text-[12px] font-semibold border transition-colors cursor-pointer",
                selfBreedOnly
                  ? "bg-amber-500/20 border-amber-400 text-amber-200"
                  : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              동종 전용만
            </button>
            {hasActiveFilter && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                필터 초기화
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] mr-1">
              속성
            </span>
            <button
              type="button"
              onClick={() => setElementFilter("all")}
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
                onClick={() => setElementFilter(el.id)}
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
              onClick={() => setWorkFilter("all")}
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
                onClick={() => setWorkFilter(work.id)}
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
        </div>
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((sp) => {
            const activeWorks = WORK_SUITABILITIES.filter(
              (w) => (sp.workSuitabilities[w.id] ?? 0) > 0,
            );
            return (
              <Link
                key={sp.id}
                href={`/pals/${sp.id}`}
                className="group flex flex-col gap-2.5 p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent-signal)] hover:bg-[var(--surface-raised)] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <PalAvatar
                    nameKo={sp.nameKo}
                    elements={sp.elements}
                    iconUrl={sp.iconUrl}
                    size="md"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                          {sp.dexNo}
                        </span>
                        <span className="text-[14px] font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-signal)] transition-colors truncate">
                          {sp.nameKo}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                        {sp.combiRank}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {sp.elements.map((el) => (
                        <ElementBadge key={el} element={el} />
                      ))}
                      {sp.nocturnal && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-indigo-500/20 text-[10px] font-semibold text-indigo-200">
                          야행성
                        </span>
                      )}
                      {sp.selfBreedOnly && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-amber-500/15 text-[10px] font-semibold text-amber-200">
                          동종 전용
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {activeWorks.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-[var(--border-subtle)]/70">
                    {activeWorks.map((w) => {
                      const lv = sp.workSuitabilities[w.id] ?? 0;
                      const isMatched = workFilter === w.id;
                      return (
                        <span
                          key={w.id}
                          className={[
                            "px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-medium font-mono tabular-nums",
                            isMatched
                              ? "bg-[var(--accent-bridge-tint)] text-[var(--accent-bridge-hover)] border border-[var(--accent-bridge)]/60"
                              : "bg-[var(--surface-canvas)] text-[var(--ink-secondary)]",
                          ].join(" ")}
                        >
                          {w.labelKo} {lv}
                        </span>
                      );
                    })}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
