"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Button,
  ElementBadge,
  FoodAmountMeter,
  PalAvatar,
  PassiveTierBadge,
  SearchInput,
  Tabs,
  WORK_SUITABILITIES,
  WorkSuitabilityStrip,
  type TabItem,
} from "@/components/ui";
import { PalHabitatMap } from "@/components/workspace/pal-habitat-map";
import {
  updateWorkspaceState,
  usePersistedWorkspace,
} from "@/components/workspace/workspace-storage";
import type {
  GenderRule,
  PalDetailEntry,
  PalSpecies,
  PassiveSkill,
} from "@/data/schema";
import type { PalElementId } from "@/design-system/tokens";
import type { DirectBreedingPair, DirectOffspringRecipe } from "@/engine/types";

export interface PalSummary {
  id: string;
  dexNo: string;
  nameKo: string;
  nameEn: string;
  elements: readonly PalElementId[];
  iconUrl?: string;
}

export type CompactPalTuple =
  | readonly [string, string, string, string, readonly PalElementId[]]
  | readonly [string, string, string, string, readonly PalElementId[], string];

export type CompactRecipeTuple =
  | readonly [number, number]
  | readonly [number, number, number];

export interface PalDetailPageClientProps {
  pal: PalSpecies;
  detail: PalDetailEntry | null;
  hasTreeMap: boolean;
  innatePassives: readonly PassiveSkill[];
  speciesTable: readonly CompactPalTuple[];
  incomingCompact: readonly CompactRecipeTuple[];
  outgoingCompact: readonly CompactRecipeTuple[];
}

function decodeGenderRule(flags: number): GenderRule {
  if ((flags & 2) !== 0) return "PARENT_A_MALE_PARENT_B_FEMALE";
  if ((flags & 4) !== 0) return "PARENT_A_FEMALE_PARENT_B_MALE";
  return "ANY";
}

type RecipeTab = "incoming" | "outgoing";

const PAGE_SIZE = 60;

function formatGenderCondition(
  rule: GenderRule,
  firstLabel: string,
  secondLabel: string,
): string | null {
  if (rule === "PARENT_A_MALE_PARENT_B_FEMALE") {
    return `${firstLabel}(수) / ${secondLabel}(암)`;
  }
  if (rule === "PARENT_A_FEMALE_PARENT_B_MALE") {
    return `${firstLabel}(암) / ${secondLabel}(수)`;
  }
  return null;
}

export function PalDetailPageClient({
  pal,
  detail,
  hasTreeMap,
  innatePassives,
  speciesTable,
  incomingCompact,
  outgoingCompact,
}: PalDetailPageClientProps) {
  const router = useRouter();
  const workspace = usePersistedWorkspace();
  const [activeTab, setActiveTab] = useState<RecipeTab>("incoming");
  const [recipeQuery, setRecipeQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [mobileSection, setMobileSection] = useState<"info" | "map" | "recipes">(
    "info",
  );

  const { speciesMap, incomingPairs, outgoingRecipes } = useMemo(() => {
    const map: Record<string, PalSummary> = {};
    const ids: string[] = [];
    for (const tuple of speciesTable) {
      const id = tuple[0];
      ids.push(id);
      map[id] = {
        id,
        dexNo: tuple[1],
        nameKo: tuple[2],
        nameEn: tuple[3],
        elements: tuple[4],
        iconUrl: tuple[5] ?? `/assets/pals/${id}.webp`,
      };
    }

    const incoming: DirectBreedingPair[] = [];
    for (const tuple of incomingCompact) {
      const parentA = ids[tuple[0]];
      const parentB = ids[tuple[1]];
      if (!parentA || !parentB) continue;
      const flags = tuple[2] ?? 0;
      incoming.push({
        parentA,
        parentB,
        isSpecial: (flags & 1) !== 0,
        genderRule: decodeGenderRule(flags),
      });
    }

    const outgoing: DirectOffspringRecipe[] = [];
    for (const tuple of outgoingCompact) {
      const partnerId = ids[tuple[0]];
      const childId = ids[tuple[1]];
      if (!partnerId || !childId) continue;
      const flags = tuple[2] ?? 0;
      outgoing.push({
        partnerId,
        childId,
        isSpecial: (flags & 1) !== 0,
        genderRule: decodeGenderRule(flags),
      });
    }

    return {
      speciesMap: map,
      incomingPairs: incoming,
      outgoingRecipes: outgoing,
    };
  }, [speciesTable, incomingCompact, outgoingCompact]);

  const isOrigin = workspace.originIds.includes(pal.id);
  const isTarget = workspace.targetIds.includes(pal.id);

  const handleUseAsOrigin = () => {
    updateWorkspaceState((prev) => ({
      ...prev,
      originIds: prev.originIds.includes(pal.id)
        ? prev.originIds
        : [...prev.originIds, pal.id],
      excludedPalIds: prev.excludedPalIds.filter((id) => id !== pal.id),
    }));
    router.push("/");
  };

  const handleUseAsTarget = () => {
    updateWorkspaceState((prev) => ({
      ...prev,
      targetIds: prev.targetIds.includes(pal.id)
        ? prev.targetIds
        : [...prev.targetIds, pal.id],
      excludedPalIds: prev.excludedPalIds.filter((id) => id !== pal.id),
    }));
    router.push("/");
  };

  const activeWorks = useMemo(
    () => WORK_SUITABILITIES.filter((w) => (pal.workSuitabilities[w.id] ?? 0) > 0),
    [pal.workSuitabilities],
  );

  const filteredIncoming = useMemo(() => {
    const q = recipeQuery.trim().toLowerCase();
    if (!q) return incomingPairs;
    return incomingPairs.filter((pair) => {
      const a = speciesMap[pair.parentA];
      const b = speciesMap[pair.parentB];
      return (
        a?.nameKo.toLowerCase().includes(q) ||
        a?.nameEn.toLowerCase().includes(q) ||
        a?.dexNo.toLowerCase().includes(q) ||
        b?.nameKo.toLowerCase().includes(q) ||
        b?.nameEn.toLowerCase().includes(q) ||
        b?.dexNo.toLowerCase().includes(q)
      );
    });
  }, [incomingPairs, recipeQuery, speciesMap]);

  const filteredOutgoing = useMemo(() => {
    const q = recipeQuery.trim().toLowerCase();
    if (!q) return outgoingRecipes;
    return outgoingRecipes.filter((rec) => {
      const partner = speciesMap[rec.partnerId];
      const child = speciesMap[rec.childId];
      return (
        partner?.nameKo.toLowerCase().includes(q) ||
        partner?.nameEn.toLowerCase().includes(q) ||
        partner?.dexNo.toLowerCase().includes(q) ||
        child?.nameKo.toLowerCase().includes(q) ||
        child?.nameEn.toLowerCase().includes(q) ||
        child?.dexNo.toLowerCase().includes(q)
      );
    });
  }, [outgoingRecipes, recipeQuery, speciesMap]);

  const recipeTabs: readonly TabItem<RecipeTab>[] = [
    {
      id: "incoming",
      label: "이 팰을 만드는 조합",
      badge: `${incomingPairs.length}`,
    },
    {
      id: "outgoing",
      label: "이 팰로 만들 수 있는 팰",
      badge: `${outgoingRecipes.length}`,
    },
  ];

  const renderPalChip = (palId: string) => {
    const summary = speciesMap[palId];
    if (!summary) {
      return (
        <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
          {palId}
        </span>
      );
    }
    return (
      <Link
        href={`/pals/${summary.id}`}
        prefetch={false}
        className="inline-flex items-center gap-2 min-w-0 px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] hover:border-[var(--accent-signal)] hover:bg-[var(--surface-raised)] transition-colors"
      >
        <PalAvatar
          nameKo={summary.nameKo}
          elements={summary.elements}
          iconUrl={summary.iconUrl}
          size="sm"
        />
        <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
          {summary.dexNo}
        </span>
        <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
          {summary.nameKo}
        </span>
      </Link>
    );
  };

  const activeListCount =
    activeTab === "incoming" ? filteredIncoming.length : filteredOutgoing.length;

  return (
    <main className="max-w-[1440px] w-full mx-auto px-4 py-6 space-y-5">
      <nav aria-label="현재 위치" className="flex items-center gap-2 text-[12px] text-[var(--ink-muted)]">
        <Link href="/pals" className="hover:text-[var(--ink-primary)] transition-colors">
          팰 도감
        </Link>
        <span>/</span>
        <span className="font-mono tabular-nums">{pal.dexNo}</span>
        <span className="text-[var(--ink-primary)] font-medium">{pal.nameKo}</span>
      </nav>

      <section className="p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <PalAvatar
            nameKo={pal.nameKo}
            elements={pal.elements}
            iconUrl={pal.iconUrl}
            size="lg"
          />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-mono tabular-nums text-[13px] text-[var(--ink-muted)]">
                {pal.dexNo}
              </span>
              <h1 className="text-[22px] font-bold tracking-tight text-[var(--ink-primary)] truncate">
                {pal.nameKo}
              </h1>
              <span className="text-[13px] text-[var(--ink-muted)] truncate">
                {pal.nameEn}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {pal.elements.map((el) => (
                <ElementBadge key={el} element={el} />
              ))}
              {pal.nocturnal && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-indigo-500/20 border border-indigo-400/40 text-[11px] font-semibold text-indigo-200">
                  야행성
                </span>
              )}
              {pal.selfBreedOnly && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-amber-500/15 border border-amber-400/40 text-[11px] font-semibold text-amber-200">
                  동종 전용
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
              <span>교배력 {pal.combiRank}</span>
              {detail && <span>수컷 비율 {detail.stats.maleProbability}%</span>}
              {detail && <span>희귀도 {detail.stats.rarity}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="secondary" size="sm" onClick={handleUseAsOrigin}>
            {isOrigin ? "출발 팰로 계산 보기" : "출발 팰로 계산하기"}
          </Button>
          <Button variant="primary" size="sm" onClick={handleUseAsTarget}>
            {isTarget ? "목표 팰로 계산 보기" : "목표 팰로 계산하기"}
          </Button>
        </div>
      </section>

      <div className="lg:hidden grid grid-cols-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] overflow-hidden">
        {(
          [
            { id: "info", label: "기본 정보" },
            { id: "map", label: "포획 지도" },
            { id: "recipes", label: `교배 조합 (${incomingPairs.length})` },
          ] as const
        ).map((tab) => {
          const active = mobileSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileSection(tab.id)}
              className={[
                "relative h-10 text-[12px] whitespace-nowrap transition-colors cursor-pointer",
                active
                  ? "font-bold text-[var(--ink-primary)] bg-[var(--surface-raised)]/50"
                  : "font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              {tab.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-4 bottom-0 h-[2px] bg-[var(--accent-bridge)] rounded-t-full"
                />
              )}
            </button>
          );
        })}
      </div>

      <section
        className={[
          "grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-5 items-start",
          mobileSection === "recipes" ? "hidden lg:grid" : "grid",
        ].join(" ")}
      >
        <div
          className={[
            "p-4 sm:p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-4",
            mobileSection === "info" ? "block" : "hidden lg:block",
          ].join(" ")}
        >
          <div className="space-y-2">
            <h2 className="text-[13px] font-bold text-[var(--ink-secondary)]">
              작업 적성
            </h2>
            <WorkSuitabilityStrip workSuitabilities={pal.workSuitabilities} />
            {activeWorks.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {activeWorks.map((w) => (
                  <span
                    key={w.id}
                    className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[12px] font-medium text-[var(--ink-primary)]"
                  >
                    {w.labelKo} Lv.{pal.workSuitabilities[w.id]}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--ink-muted)]">
                보유한 작업 적성이 없습니다.
              </p>
            )}
          </div>

          <FoodAmountMeter foodAmount={pal.foodAmount} />

          {detail && (
            <div className="space-y-2">
              <h2 className="text-[13px] font-bold text-[var(--ink-secondary)]">
                기본 능력치
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "체력", value: String(detail.stats.hp) },
                  {
                    label: "공격",
                    value: `${detail.stats.meleeAttack}/${detail.stats.shotAttack}`,
                  },
                  { label: "방어", value: String(detail.stats.defense) },
                  { label: "작업 속도", value: String(detail.stats.workSpeed) },
                  { label: "이동 속도", value: String(detail.stats.runSpeed) },
                  {
                    label: "탑승 질주",
                    value: String(detail.stats.rideSprintSpeed),
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="px-2.5 py-2 rounded-[var(--radius-xs)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)]"
                  >
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {stat.label}
                    </div>
                    <div className="font-mono tabular-nums text-[14px] font-bold text-[var(--ink-primary)]">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(pal.partnerSkillNameKo || detail?.partnerSkillDescKo) && (
            <div className="space-y-1.5">
              <h2 className="text-[13px] font-bold text-sky-300">파트너 스킬</h2>
              <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] space-y-1">
                {pal.partnerSkillNameKo && (
                  <div className="text-[13px] font-bold text-[var(--ink-primary)]">
                    {pal.partnerSkillNameKo}
                  </div>
                )}
                {detail?.partnerSkillDescKo && (
                  <p className="text-[12px] leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
                    {detail.partnerSkillDescKo}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <h2 className="text-[13px] font-bold text-sky-300">고유 패시브 스킬</h2>
            {innatePassives.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {innatePassives.map((p) => (
                  <PassiveTierBadge key={p.id} passive={p} />
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--ink-muted)]">
                종족 고정 패시브 없음
              </p>
            )}
          </div>

          {detail?.descriptionKo && (
            <div className="space-y-1.5">
              <h2 className="text-[13px] font-bold text-[var(--ink-secondary)]">
                도감 설명
              </h2>
              <p className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] text-[12px] leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
                {detail.descriptionKo}
              </p>
            </div>
          )}
        </div>

        <div
          className={[
            "p-4 sm:p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]",
            mobileSection === "map" ? "block" : "hidden lg:block",
          ].join(" ")}
        >
          <PalHabitatMap
            detail={detail}
            hasTreeMap={hasTreeMap}
            fitMode="page"
          />
        </div>
      </section>

      <section
        className={[
          "rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] overflow-hidden",
          mobileSection === "recipes" ? "block" : "hidden lg:block",
        ].join(" ")}
      >
        <div className="px-4 pt-3 pb-2 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <Tabs
            items={recipeTabs}
            activeId={activeTab}
            onChange={(id) => {
              setActiveTab(id);
              setVisibleCount(PAGE_SIZE);
            }}
            ariaLabel="교배 조합 보기"
          />
          <div className="w-full sm:w-[280px]">
            <SearchInput
              label="조합 팰 검색"
              hideLabel
              value={recipeQuery}
              onChange={(v) => {
                setRecipeQuery(v);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="함께 교배할 팰 검색"
            />
          </div>
        </div>

        <div className="p-4 space-y-3">
          {activeTab === "incoming" && pal.selfBreedOnly && (
            <div className="px-3.5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/50 text-[12px] text-[var(--ink-primary)]">
              이 팰은 동종 교배 전용입니다. 같은 종 암수 한 쌍을 교배해야 얻을 수 있습니다.
            </div>
          )}

          {activeListCount === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-[13px] text-[var(--ink-secondary)]">
                검색 조건에 맞는 교배 조합이 없습니다.
              </p>
              {recipeQuery && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setRecipeQuery("")}
                >
                  검색 초기화
                </Button>
              )}
            </div>
          ) : activeTab === "incoming" ? (
            (() => {
              const visible = filteredIncoming.slice(0, visibleCount);
              const specialList = visible.filter((p) => p.isSpecial);
              const normalList = visible.filter((p) => !p.isSpecial);
              const renderIncomingCard = (pair: DirectBreedingPair, idx: number) => {
                const aName = speciesMap[pair.parentA]?.nameKo ?? pair.parentA;
                const bName = speciesMap[pair.parentB]?.nameKo ?? pair.parentB;
                const genderNote = formatGenderCondition(
                  pair.genderRule,
                  aName,
                  bName,
                );
                return (
                  <div
                    key={`${pair.parentA}-${pair.parentB}-${pair.genderRule}-${idx}`}
                    className={[
                      "flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border",
                      pair.isSpecial
                        ? "bg-[var(--accent-bridge-tint)]/45 border-[var(--accent-bridge)]/60"
                        : "bg-[var(--surface-rail)] border-[var(--border-subtle)]",
                    ].join(" ")}
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {renderPalChip(pair.parentA)}
                      <span className="font-mono text-[12px] text-[var(--ink-muted)]">+</span>
                      {renderPalChip(pair.parentB)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {pair.isSpecial && (
                        <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-semibold text-[var(--accent-bridge-hover)]">
                          특수
                        </span>
                      )}
                      {genderNote && (
                        <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[11px] text-[var(--ink-secondary)]">
                          {genderNote}
                        </span>
                      )}
                    </div>
                  </div>
                );
              };

              if (specialList.length === 0) {
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {visible.map(renderIncomingCard)}
                  </div>
                );
              }
              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-bold text-[var(--accent-bridge-hover)]">
                        특수 교배
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                        {specialList.length}건
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {specialList.map(renderIncomingCard)}
                    </div>
                  </div>
                  {normalList.length > 0 && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                          일반 교배
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                          {normalList.length}건
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {normalList.map(renderIncomingCard)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            (() => {
              const visible = filteredOutgoing.slice(0, visibleCount);
              const specialList = visible.filter((r) => r.isSpecial);
              const normalList = visible.filter((r) => !r.isSpecial);
              const renderOutgoingCard = (
                rec: DirectOffspringRecipe,
                idx: number,
              ) => {
                const pName = speciesMap[rec.partnerId]?.nameKo ?? rec.partnerId;
                const genderNote = formatGenderCondition(
                  rec.genderRule,
                  pal.nameKo,
                  pName,
                );
                return (
                  <div
                    key={`${rec.partnerId}-${rec.childId}-${rec.genderRule}-${idx}`}
                    className={[
                      "flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border",
                      rec.isSpecial
                        ? "bg-[var(--accent-bridge-tint)]/45 border-[var(--accent-bridge)]/60"
                        : "bg-[var(--surface-rail)] border-[var(--border-subtle)]",
                    ].join(" ")}
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {renderPalChip(rec.partnerId)}
                      <span className="font-mono text-[12px] text-[var(--ink-muted)]">→</span>
                      {renderPalChip(rec.childId)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {rec.isSpecial && (
                        <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-semibold text-[var(--accent-bridge-hover)]">
                          특수
                        </span>
                      )}
                      {genderNote && (
                        <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[11px] text-[var(--ink-secondary)]">
                          {genderNote}
                        </span>
                      )}
                    </div>
                  </div>
                );
              };

              if (specialList.length === 0) {
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {visible.map(renderOutgoingCard)}
                  </div>
                );
              }
              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-bold text-[var(--accent-bridge-hover)]">
                        특수 교배
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                        {specialList.length}건
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {specialList.map(renderOutgoingCard)}
                    </div>
                  </div>
                  {normalList.length > 0 && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                          일반 교배
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                          {normalList.length}건
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {normalList.map(renderOutgoingCard)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          )}

          {activeListCount > visibleCount && (
            <div className="pt-2 flex justify-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              >
                조합 더 보기 ({visibleCount} / {activeListCount})
              </Button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
