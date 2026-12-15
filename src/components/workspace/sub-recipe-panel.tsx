"use client";

import { useMemo, useState } from "react";
import { Button, CloseIcon, PalAvatar, SearchInput } from "@/components/ui";
import type { PalSpecies } from "@/data/schema";
import type { PalRecipeResult } from "@/engine/types";

export interface SubRecipeEntry {
  palId: string;
  contextLabel: string;
}

export interface SubRecipePanelProps {
  entries: readonly SubRecipeEntry[];
  recipesByPal: Readonly<Record<string, PalRecipeResult>>;
  loadingPalIds: ReadonlySet<string>;
  speciesById: ReadonlyMap<string, PalSpecies>;
  originIds: readonly string[];
  targetIds: readonly string[];
  onAddSubRecipe: (palId: string, contextLabel: string) => void;
  onRemoveSubRecipe: (palId: string) => void;
  onClearAll: () => void;
  onAddTarget: (palId: string) => void;
  onInspectPal: (palId: string) => void;
  onHoverPal: (pal: PalSpecies, rect: DOMRect) => void;
  onLeavePal: () => void;
}

function SubRecipeCard({
  entry,
  recipe,
  loading,
  speciesById,
  originSet,
  targetSet,
  onAddSubRecipe,
  onRemoveSubRecipe,
  onAddTarget,
  onInspectPal,
  onHoverPal,
  onLeavePal,
}: {
  entry: SubRecipeEntry;
  recipe: PalRecipeResult | undefined;
  loading: boolean;
  speciesById: ReadonlyMap<string, PalSpecies>;
  originSet: ReadonlySet<string>;
  targetSet: ReadonlySet<string>;
  onAddSubRecipe: (palId: string, contextLabel: string) => void;
  onRemoveSubRecipe: (palId: string) => void;
  onAddTarget: (palId: string) => void;
  onInspectPal: (palId: string) => void;
  onHoverPal: (pal: PalSpecies, rect: DOMRect) => void;
  onLeavePal: () => void;
}) {
  const [query, setQuery] = useState("");
  const [originOnly, setOriginOnly] = useState(false);
  const [limit, setLimit] = useState(24);

  const pal = speciesById.get(entry.palId);
  const childName = pal?.nameKo ?? entry.palId;
  const isTarget = targetSet.has(entry.palId);

  const hasOriginPairs = useMemo(
    () => Boolean(recipe?.directPairs.some((p) => p.usesOrigin)),
    [recipe],
  );

  const filteredPairs = useMemo(() => {
    if (!recipe) return [];
    const q = query.trim().toLowerCase();
    return recipe.directPairs.filter((pair) => {
      if (originOnly && !pair.usesOrigin) return false;
      if (!q) return true;
      const a = speciesById.get(pair.parentA);
      const b = speciesById.get(pair.parentB);
      return (
        a?.nameKo.toLowerCase().includes(q) ||
        a?.nameEn.toLowerCase().includes(q) ||
        a?.dexNo.toLowerCase().includes(q) ||
        b?.nameKo.toLowerCase().includes(q) ||
        b?.nameEn.toLowerCase().includes(q) ||
        b?.dexNo.toLowerCase().includes(q)
      );
    });
  }, [recipe, query, originOnly, speciesById]);

  const renderPalChip = (palId: string, allowSubRecipe: boolean) => {
    const sp = speciesById.get(palId);
    const isOrigin = originSet.has(palId);
    return (
      <div className="inline-flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={() => onInspectPal(palId)}
          onMouseEnter={(e) => {
            if (sp) onHoverPal(sp, e.currentTarget.getBoundingClientRect());
          }}
          onMouseLeave={onLeavePal}
          className={[
            "inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-xs)] border text-[12px] font-semibold transition-colors cursor-pointer min-w-0",
            isOrigin
              ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
              : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-primary)] hover:bg-[var(--surface-raised)]",
          ].join(" ")}
        >
          <PalAvatar
            nameKo={sp?.nameKo ?? palId}
            elements={sp?.elements ?? ["neutral"]}
            iconUrl={sp?.iconUrl}
            size="sm"
          />
          <span className="truncate">{sp?.nameKo ?? palId}</span>
        </button>
        {allowSubRecipe && palId !== entry.palId && !isOrigin && (
          <button
            type="button"
            onClick={() => onAddSubRecipe(palId, `${childName} 재료`)}
            aria-label={`${sp?.nameKo ?? palId} 만드는 법 추가`}
            className="px-1.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] cursor-pointer shrink-0"
          >
            + 조합
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-[var(--radius-md)] bg-[var(--surface-base)] border border-[var(--border-strong)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-[#131F33] border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onInspectPal(entry.palId)}
            onMouseEnter={(e) => {
              if (pal) onHoverPal(pal, e.currentTarget.getBoundingClientRect());
            }}
            onMouseLeave={onLeavePal}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            <PalAvatar
              nameKo={childName}
              elements={pal?.elements ?? ["neutral"]}
              iconUrl={pal?.iconUrl}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                  {pal?.dexNo ?? "#???"}
                </span>
                <span className="text-[14px] font-bold text-[var(--ink-primary)] truncate">
                  {childName} 만들기
                </span>
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)] truncate">
                {entry.contextLabel}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onInspectPal(entry.palId)}
          >
            포획 위치
          </Button>
          {isTarget ? (
            <span className="px-2 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[11px] font-semibold text-[var(--ink-secondary)]">
              목표 팰 포함됨
            </span>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onAddTarget(entry.palId)}
            >
              + 목표 팰로 추가
            </Button>
          )}
          <button
            type="button"
            onClick={() => onRemoveSubRecipe(entry.palId)}
            aria-label={`${childName} 보조 조합 닫기`}
            className="inline-flex items-center justify-center w-7 h-7 rounded-[var(--radius-xs)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {loading && !recipe ? (
          <div className="py-4 text-center text-[12px] text-[var(--ink-muted)]">
            조합식을 계산하고 있습니다...
          </div>
        ) : !recipe ? (
          <div className="py-4 text-center text-[12px] text-[var(--ink-muted)]">
            조합식을 불러오지 못했습니다.
          </div>
        ) : (
          <>
            {recipe.shortestFromOrigins &&
              recipe.shortestFromOrigins.length > 0 && (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--accent-signal)]">
                      현재 출발 팰에서 가는 최단 경로 ({recipe.shortestFromOrigins.length}단계)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {recipe.shortestFromOrigins.map((edge, idx) => {
                      const firstPartner = edge.partners[0]?.partnerId;
                      return (
                        <div
                          key={`${edge.from}-${edge.to}-${idx}`}
                          className="inline-flex flex-wrap items-center gap-1"
                        >
                          {idx === 0 && renderPalChip(edge.from, false)}
                          {firstPartner && (
                            <>
                              <span className="text-[11px] text-[var(--ink-muted)]">
                                +
                              </span>
                              {renderPalChip(firstPartner, true)}
                              {edge.partners.length > 1 && (
                                <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                                  외 {edge.partners.length - 1}종
                                </span>
                              )}
                            </>
                          )}
                          <span className="text-[12px] text-[var(--ink-muted)]">
                            →
                          </span>
                          {renderPalChip(edge.to, false)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {recipe.selfBreedOnly ? (
              <div className="px-3 py-2.5 rounded-[var(--radius-sm)] bg-amber-500/10 border border-amber-400/30 text-[12px] text-amber-200">
                동종 교배 전용 팰입니다. 다른 종 조합으로는 만들 수 없으므로 포획 위치를 확인해 주세요.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                    1단계 교배 조합식 ({filteredPairs.length}/{recipe.directPairs.length})
                  </span>
                  {hasOriginPairs && (
                    <button
                      type="button"
                      onClick={() => setOriginOnly((v) => !v)}
                      className={[
                        "px-2 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                        originOnly
                          ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                          : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                      ].join(" ")}
                    >
                      출발 팰 포함만
                    </button>
                  )}
                </div>

                <SearchInput
                  label="부모 팰 검색"
                  value={query}
                  onChange={setQuery}
                  placeholder="보유 중인 팰 이름으로 조합 찾기"
                />

                {filteredPairs.length === 0 ? (
                  <p className="py-4 text-center text-[12px] text-[var(--ink-muted)]">
                    조건에 맞는 1단계 교배 조합이 없습니다.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5">
                    {filteredPairs.slice(0, limit).map((pair) => {
                      const genderLabel =
                        pair.genderRule === "PARENT_A_MALE_PARENT_B_FEMALE"
                          ? "수+암"
                          : pair.genderRule === "PARENT_A_FEMALE_PARENT_B_MALE"
                            ? "암+수"
                            : "";
                      return (
                        <div
                          key={`${pair.parentA}-${pair.parentB}-${pair.genderRule}`}
                          className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {renderPalChip(pair.parentA, true)}
                            <span className="text-[12px] font-bold text-[var(--ink-muted)]">
                              +
                            </span>
                            {renderPalChip(pair.parentB, true)}
                          </div>
                          {(pair.isSpecial || genderLabel) && (
                            <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] text-[10px] font-semibold text-[var(--accent-bridge-hover)] shrink-0">
                              {genderLabel ? `특수(${genderLabel})` : "특수"}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {filteredPairs.length > limit && (
                  <div className="pt-1 flex justify-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setLimit((n) => n + 24)}
                    >
                      더 보기 ({filteredPairs.length - limit}개 남음)
                    </Button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function SubRecipePanel({
  entries,
  recipesByPal,
  loadingPalIds,
  speciesById,
  originIds,
  targetIds,
  onAddSubRecipe,
  onRemoveSubRecipe,
  onClearAll,
  onAddTarget,
  onInspectPal,
  onHoverPal,
  onLeavePal,
}: SubRecipePanelProps) {
  const originSet = useMemo(() => new Set(originIds), [originIds]);
  const targetSet = useMemo(() => new Set(targetIds), [targetIds]);

  if (entries.length === 0) return null;

  return (
    <section
      aria-label="보조 조합 계획"
      className="p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-strong)] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-[14px] font-bold text-[var(--ink-primary)]">
            보조 조합 계획 ({entries.length}종)
          </h3>
          <p className="text-[12px] text-[var(--ink-muted)]">
            기존 교배 경로를 유지한 채 부족한 중간 팰이나 파트너의 조합식을 이어서 확인할 수 있습니다.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClearAll}>
          모두 닫기
        </Button>
      </div>

      <div className="space-y-3">
        {entries.map((entry) => (
          <SubRecipeCard
            key={entry.palId}
            entry={entry}
            recipe={recipesByPal[entry.palId]}
            loading={loadingPalIds.has(entry.palId)}
            speciesById={speciesById}
            originSet={originSet}
            targetSet={targetSet}
            onAddSubRecipe={onAddSubRecipe}
            onRemoveSubRecipe={onRemoveSubRecipe}
            onAddTarget={onAddTarget}
            onInspectPal={onInspectPal}
            onHoverPal={onHoverPal}
            onLeavePal={onLeavePal}
          />
        ))}
      </div>
    </section>
  );
}
