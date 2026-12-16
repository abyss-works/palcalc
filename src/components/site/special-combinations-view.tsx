"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Button,
  ElementBadge,
  PalAvatar,
  SearchInput,
  Tabs,
  type TabItem,
} from "@/components/ui";
import { updateWorkspaceState } from "@/components/workspace/workspace-storage";
import type { GenderRule, SpecialCombination } from "@/data/schema";
import { PAL_ELEMENTS, type PalElementId } from "@/design-system/tokens";

export interface CombinationPalSummary {
  id: string;
  dexNo: string;
  dexNumber: number;
  nameKo: string;
  nameEn: string;
  elements: readonly PalElementId[];
  combiRank: number;
  iconUrl?: string;
}

export interface SpecialCombinationsViewProps {
  specialCombinations: readonly SpecialCombination[];
  selfBreedOnlyIds: readonly string[];
  speciesMap: Readonly<Record<string, CombinationPalSummary>>;
}

type CombinationTab = "special" | "self-only";

function formatGenderRule(
  rule: GenderRule,
  aName: string,
  bName: string,
): string | null {
  if (rule === "PARENT_A_MALE_PARENT_B_FEMALE") {
    return `${aName}(수) / ${bName}(암)`;
  }
  if (rule === "PARENT_A_FEMALE_PARENT_B_MALE") {
    return `${aName}(암) / ${bName}(수)`;
  }
  return null;
}

export function SpecialCombinationsView({
  specialCombinations,
  selfBreedOnlyIds,
  speciesMap,
}: SpecialCombinationsViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<CombinationTab>("special");
  const [query, setQuery] = useState("");
  const [elementFilter, setElementFilter] = useState<PalElementId | "all">("all");
  const [genderOnly, setGenderOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeFilterCount =
    (elementFilter !== "all" ? 1 : 0) +
    (activeTab === "special" && genderOnly ? 1 : 0);

  const tabs: readonly TabItem<CombinationTab>[] = [
    {
      id: "special",
      label: "고유 특수 조합",
      badge: `${specialCombinations.length}`,
    },
    {
      id: "self-only",
      label: "동종 교배 전용",
      badge: `${selfBreedOnlyIds.length}`,
    },
  ];

  const sortedSpecials = useMemo(() => {
    return [...specialCombinations].sort((x, y) => {
      const cx = speciesMap[x.child]?.dexNumber ?? 9999;
      const cy = speciesMap[y.child]?.dexNumber ?? 9999;
      if (cx !== cy) return cx - cy;
      return x.child.localeCompare(y.child);
    });
  }, [specialCombinations, speciesMap]);

  const filteredSpecials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedSpecials.filter((combo) => {
      const a = speciesMap[combo.parentA];
      const b = speciesMap[combo.parentB];
      const c = speciesMap[combo.child];
      if (genderOnly && combo.genderRule === "ANY") {
        return false;
      }
      if (elementFilter !== "all" && !c?.elements.includes(elementFilter)) {
        return false;
      }
      if (q.length > 0) {
        const hit = [a, b, c].some(
          (sp) =>
            sp &&
            (sp.nameKo.toLowerCase().includes(q) ||
              sp.nameEn.toLowerCase().includes(q) ||
              sp.dexNo.toLowerCase().includes(q)),
        );
        if (!hit) return false;
      }
      return true;
    });
  }, [sortedSpecials, speciesMap, query, elementFilter, genderOnly]);

  const filteredSelfOnly = useMemo(() => {
    const q = query.trim().toLowerCase();
    return selfBreedOnlyIds
      .map((id) => speciesMap[id])
      .filter((sp): sp is CombinationPalSummary => Boolean(sp))
      .filter((sp) => {
        if (elementFilter !== "all" && !sp.elements.includes(elementFilter)) {
          return false;
        }
        if (q.length > 0) {
          return (
            sp.nameKo.toLowerCase().includes(q) ||
            sp.nameEn.toLowerCase().includes(q) ||
            sp.dexNo.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [selfBreedOnlyIds, speciesMap, query, elementFilter]);

  const handleOpenInCalculator = (parentA: string, child: string) => {
    updateWorkspaceState((prev) => ({
      ...prev,
      originIds: prev.originIds.includes(parentA)
        ? prev.originIds
        : [...prev.originIds, parentA],
      targetIds: prev.targetIds.includes(child)
        ? prev.targetIds
        : [...prev.targetIds, child],
      excludedPalIds: prev.excludedPalIds.filter(
        (id) => id !== parentA && id !== child,
      ),
    }));
    router.push("/");
  };

  const renderPalLink = (palId: string) => {
    const sp = speciesMap[palId];
    if (!sp) {
      return (
        <span className="text-[12px] text-[var(--ink-secondary)]">{palId}</span>
      );
    }
    return (
      <Link
        href={`/pals/${sp.id}`}
        prefetch={false}
        className="inline-flex items-center gap-2 min-w-0 px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] hover:border-[var(--accent-signal)] hover:bg-[var(--surface-raised)] transition-colors"
      >
        <PalAvatar
          nameKo={sp.nameKo}
          elements={sp.elements}
          iconUrl={sp.iconUrl}
          size="sm"
        />
        <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
          {sp.dexNo}
        </span>
        <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
          {sp.nameKo}
        </span>
      </Link>
    );
  };

  const hasFilter =
    query.trim().length > 0 || elementFilter !== "all" || genderOnly;

  const resetFilters = () => {
    setQuery("");
    setElementFilter("all");
    setGenderOnly(false);
  };

  return (
    <main className="max-w-[1440px] w-full mx-auto px-4 py-6 space-y-5">
      <div className="space-y-1">
        <h1 className="text-[20px] font-bold tracking-tight text-[var(--ink-primary)]">
          특수 교배표
        </h1>
        <p className="text-[13px] text-[var(--ink-secondary)]">
          일반 교배력 공식보다 우선 적용되는 고유 조합과 동종 교배 전용 팰 목록입니다.
        </p>
      </div>

      <section className="rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] overflow-hidden">
        <div className="px-4 pt-3 pb-2 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <Tabs
            items={tabs}
            activeId={activeTab}
            onChange={setActiveTab}
            ariaLabel="특수 교배 분류"
          />
          {hasFilter && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              필터 초기화
            </Button>
          )}
        </div>

        <div className="p-3 sm:p-4 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <SearchInput
                label="특수 교배 검색"
                hideLabel
                value={query}
                onChange={setQuery}
                placeholder="부모 또는 결과 팰 이름 검색"
              />
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              className={[
                "h-9 px-3 rounded-[var(--radius-sm)] text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0",
                filtersOpen || activeFilterCount > 0
                  ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                  : "bg-[var(--surface-input)] border-[var(--border-default)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              {activeFilterCount > 0 ? `필터 (${activeFilterCount})` : "필터"}
            </button>
          </div>

          {filtersOpen && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--ink-muted)] mr-1">
                  결과 속성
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

              {activeTab === "special" && (
                <div>
                  <button
                    type="button"
                    onClick={() => setGenderOnly((v) => !v)}
                    className={[
                      "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                      genderOnly
                        ? "bg-[var(--accent-bridge-tint)] border-[var(--accent-bridge)] text-[var(--ink-primary)]"
                        : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                    ].join(" ")}
                  >
                    성별 조건 있음만
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4">
          {activeTab === "special" ? (
            filteredSpecials.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-[13px] text-[var(--ink-secondary)]">
                  조건에 맞는 특수 조합이 없습니다.
                </p>
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  필터 초기화
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSpecials.map((combo, idx) => {
                  const aName = speciesMap[combo.parentA]?.nameKo ?? combo.parentA;
                  const bName = speciesMap[combo.parentB]?.nameKo ?? combo.parentB;
                  const genderNote = formatGenderRule(
                    combo.genderRule,
                    aName,
                    bName,
                  );
                  return (
                    <div
                      key={`${combo.parentA}-${combo.parentB}-${combo.child}-${idx}`}
                      className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-rail)] border border-[var(--border-subtle)]"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {renderPalLink(combo.parentA)}
                        <span className="font-mono text-[12px] text-[var(--ink-muted)]">+</span>
                        {renderPalLink(combo.parentB)}
                        <span className="font-mono text-[12px] text-[var(--accent-bridge)] font-bold">
                          →
                        </span>
                        {renderPalLink(combo.child)}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {genderNote && (
                          <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/50 text-[11px] font-medium text-[var(--accent-bridge-hover)]">
                            {genderNote}
                          </span>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            handleOpenInCalculator(combo.parentA, combo.child)
                          }
                        >
                          계산기에 담기
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredSelfOnly.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-[13px] text-[var(--ink-secondary)]">
                조건에 맞는 동종 교배 전용 팰이 없습니다.
              </p>
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                필터 초기화
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[12px] text-[var(--ink-secondary)]">
                아래 팰은 다른 종과의 일반 교배로 얻을 수 없으며, 같은 종 암수 한 쌍을 교배하거나 야생 포획과 레이드로 먼저 확보해야 합니다.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {filteredSelfOnly.map((sp) => (
                  <Link
                    key={sp.id}
                    href={`/pals/${sp.id}`}
                    className="group flex items-center gap-3 p-3 rounded-[var(--radius-md)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] hover:border-[var(--accent-signal)] hover:bg-[var(--surface-raised)] transition-colors"
                  >
                    <PalAvatar
                      nameKo={sp.nameKo}
                      elements={sp.elements}
                      iconUrl={sp.iconUrl}
                      size="md"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                          {sp.dexNo}
                        </span>
                        <span className="text-[14px] font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-signal)] truncate">
                          {sp.nameKo}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {sp.elements.map((el) => (
                          <ElementBadge key={el} element={el} />
                        ))}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
