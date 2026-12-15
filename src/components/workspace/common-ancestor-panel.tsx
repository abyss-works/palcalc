"use client";

import { useMemo, useState } from "react";
import {
  Button,
  ElementBadge,
  GraphSkeleton,
  PalAvatar,
  SearchInput,
} from "@/components/ui";
import type { PalSpecies } from "@/data/schema";
import type { CommonAncestorResult } from "@/engine/types";

export interface CommonAncestorPanelProps {
  result: CommonAncestorResult | null;
  loading: boolean;
  targetIds: readonly string[];
  ownedPalIds: readonly string[];
  speciesById: ReadonlyMap<string, PalSpecies>;
  onApplyOrigins: (originIds: readonly string[]) => void;
  onAddOrigin: (palId: string) => void;
  onToggleOwned: (palId: string) => void;
  onInspectPal: (palId: string) => void;
  onOpenOriginPicker: () => void;
  onHoverPal: (sp: PalSpecies, rect: DOMRect, allowDetails?: boolean) => void;
  onLeavePal: () => void;
}

export function CommonAncestorPanel({
  result,
  loading,
  targetIds,
  ownedPalIds,
  speciesById,
  onApplyOrigins,
  onAddOrigin,
  onToggleOwned,
  onInspectPal,
  onOpenOriginPicker,
  onHoverPal,
  onLeavePal,
}: CommonAncestorPanelProps) {
  const [query, setQuery] = useState("");
  const [ownedOnlyFilter, setOwnedOnlyFilter] = useState(false);
  const [directOnlyFilter, setDirectOnlyFilter] = useState(false);
  const [selectedSetIdx, setSelectedSetIdx] = useState(0);
  const [expandedCandidateId, setExpandedCandidateId] = useState<string | null>(
    null,
  );

  const ownedSet = useMemo(() => new Set(ownedPalIds), [ownedPalIds]);

  const filteredCandidates = useMemo(() => {
    if (!result) return [];
    const q = query.trim().toLowerCase();
    return result.candidates.filter((c) => {
      if (ownedOnlyFilter && !ownedSet.has(c.palId)) return false;
      if (directOnlyFilter && c.directTargetIds.length === 0) return false;
      if (q.length > 0) {
        const sp = speciesById.get(c.palId);
        if (!sp) return false;
        const hit =
          sp.nameKo.toLowerCase().includes(q) ||
          sp.nameEn.toLowerCase().includes(q) ||
          sp.dexNo.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [result, query, ownedOnlyFilter, directOnlyFilter, ownedSet, speciesById]);

  if (loading && !result) {
    return (
      <div className="space-y-3">
        <div className="text-[13px] text-[var(--ink-secondary)]">
          목표 팰 {targetIds.length}종을 역추적해 겹치는 공통 조상을 찾고 있습니다...
        </div>
        <GraphSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-bold text-[var(--ink-primary)]">
              출발 팰 미지정 공통 조상 추천
            </h2>
            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 font-mono tabular-nums text-[11px] font-semibold text-[var(--accent-bridge-hover)]">
              목표 {targetIds.length}종 역탐색
            </span>
          </div>
          <p className="text-[12px] text-[var(--ink-secondary)]">
            목표 팰들과 가장 많이 겹치는 시작 팰과 최적 다중 시작 조합을 찾았습니다. 원하는 조합을 누르면 바로 교배 트리를 계산합니다.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          data-testid="add-origin-btn"
          onClick={onOpenOriginPicker}
        >
          출발 팰 직접 선택
        </Button>
      </div>

      {result && result.selfBreedOnlyTargets.length > 0 && (
        <div className="px-3.5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-bridge-tint)]/70 border border-[var(--accent-bridge)]/50 text-[12px] text-[var(--ink-primary)]">
          {result.selfBreedOnlyTargets
            .map((id) => speciesById.get(id)?.nameKo ?? id)
            .join(", ")}
          {" "}항목은 동종 교배 전용이므로 해당 팰 자체가 시작점에 포함될 때 함께 도달할 수 있습니다.
        </div>
      )}

      {result && result.recommendedSets.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13px] font-bold text-[var(--ink-primary)]">
              추천 시작 조합
            </div>
            {result.recommendedSets.length > 1 && (
              <div className="xl:hidden flex items-center gap-1">
                {result.recommendedSets.map((s, idx) => {
                  const active =
                    idx ===
                    Math.min(selectedSetIdx, result.recommendedSets.length - 1);
                  return (
                    <button
                      key={`pick-${s.size}`}
                      type="button"
                      onClick={() => setSelectedSetIdx(idx)}
                      className={[
                        "px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold border transition-colors cursor-pointer",
                        active
                          ? "bg-[var(--accent-bridge-tint)] border-[var(--accent-bridge)] text-[var(--accent-bridge-hover)]"
                          : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)]",
                      ].join(" ")}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
            {result.recommendedSets.map((set, idx) => {
              const isSelectedMobile =
                idx ===
                Math.min(selectedSetIdx, result.recommendedSets.length - 1);
              const groupedByOrigin = new Map<
                string,
                Array<{ targetId: string; depth: number }>
              >();
              for (const oid of set.originIds) {
                groupedByOrigin.set(oid, []);
              }
              for (const tid of set.coveredTargetIds) {
                const assign = set.assignmentByTarget[tid];
                if (!assign) continue;
                const list = groupedByOrigin.get(assign.originId) ?? [];
                list.push({ targetId: tid, depth: assign.depth });
                groupedByOrigin.set(assign.originId, list);
              }

              return (
                <div
                  key={`${set.size}-${set.originIds.join(",")}`}
                  className={[
                    "flex-col justify-between gap-3 p-3.5 rounded-[var(--radius-md)] bg-[var(--surface-rail)] border border-[var(--border-default)] hover:border-[var(--accent-bridge)] transition-colors",
                    isSelectedMobile ? "flex" : "hidden xl:flex",
                  ].join(" ")}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-bold text-[var(--accent-bridge-hover)]">
                        {set.label}
                      </span>
                      <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-[var(--ink-secondary)]">
                        <span>
                          {set.coveredTargetIds.length}/{targetIds.length}종 도달
                        </span>
                        <span>직행 {set.directTargetCount}종</span>
                        <span className="text-[var(--ink-primary)] font-semibold">
                          합 {set.totalStepsSum}단계
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {set.originIds.map((oid) => {
                        const sp = speciesById.get(oid);
                        const covered = groupedByOrigin.get(oid) ?? [];
                        const isOwned = ownedSet.has(oid);
                        return (
                          <div
                            key={oid}
                            className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onInspectPal(oid)}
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
                                className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
                              >
                                <PalAvatar
                                  nameKo={sp?.nameKo ?? oid}
                                  elements={sp?.elements ?? ["neutral"]}
                                  iconUrl={sp?.iconUrl}
                                  size="sm"
                                />
                                <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                                  {sp?.dexNo ?? "#???"}
                                </span>
                                <span className="text-[13px] font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-signal)] truncate">
                                  {sp?.nameKo ?? oid}
                                </span>
                              </button>
                              {isOwned && (
                                <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-ok-bg)] border border-[var(--status-ok-border)] text-[10px] font-semibold text-[var(--status-ok-ink)] shrink-0">
                                  보유 중
                                </span>
                              )}
                            </div>

                            {covered.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {covered.map((item) => {
                                  const tsp = speciesById.get(item.targetId);
                                  return (
                                    <span
                                      key={item.targetId}
                                      className={[
                                        "px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-mono tabular-nums",
                                        item.depth <= 1
                                          ? "bg-[var(--accent-signal-tint)] text-[var(--ink-primary)]"
                                          : "bg-[var(--surface-raised)] text-[var(--ink-secondary)]",
                                      ].join(" ")}
                                    >
                                      {tsp?.nameKo ?? item.targetId}{" "}
                                      {item.depth === 0
                                        ? "목표"
                                        : `${item.depth}단계`}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    onClick={() => onApplyOrigins(set.originIds)}
                  >
                    이 조합으로 경로 계산
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              겹치는 공통 조상 후보
            </h3>
            <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
              {filteredCandidates.length}종
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-[210px]">
              <SearchInput
                label="공통 조상 후보 검색"
                hideLabel
                value={query}
                onChange={setQuery}
                placeholder="후보 팰 검색"
              />
            </div>
            {ownedPalIds.length > 0 && (
              <button
                type="button"
                onClick={() => setOwnedOnlyFilter((v) => !v)}
                className={[
                  "px-2.5 h-9 rounded-[var(--radius-sm)] text-[12px] font-semibold border transition-colors cursor-pointer",
                  ownedOnlyFilter
                    ? "bg-[var(--status-ok-bg)] border-[var(--status-ok-border)] text-[var(--status-ok-ink)]"
                    : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                보유 팰만
              </button>
            )}
            <button
              type="button"
              onClick={() => setDirectOnlyFilter((v) => !v)}
              className={[
                "px-2.5 h-9 rounded-[var(--radius-sm)] text-[12px] font-semibold border transition-colors cursor-pointer",
                directOnlyFilter
                  ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                  : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              1단계 직행만
            </button>
          </div>
        </div>

        {filteredCandidates.length === 0 ? (
          <div className="py-8 text-center rounded-[var(--radius-md)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] space-y-2">
            <p className="text-[13px] text-[var(--ink-secondary)]">
              조건에 맞는 공통 조상 후보가 없습니다.
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("");
                setOwnedOnlyFilter(false);
                setDirectOnlyFilter(false);
              }}
            >
              필터 초기화
            </Button>
          </div>
        ) : (
          <div className="space-y-1.5">
            {filteredCandidates.slice(0, 24).map((cand) => {
              const sp = speciesById.get(cand.palId);
              if (!sp) return null;
              const isOwned = ownedSet.has(cand.palId);
              return (
                <div
                  key={cand.palId}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 px-3 py-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onInspectPal(cand.palId)}
                      onMouseEnter={(e) =>
                        onHoverPal(sp, e.currentTarget.getBoundingClientRect(), true)
                      }
                      onMouseLeave={onLeavePal}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group shrink-0"
                    >
                      <PalAvatar
                        nameKo={sp.nameKo}
                        elements={sp.elements}
                        iconUrl={sp.iconUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                            {sp.dexNo}
                          </span>
                          <span className="text-[13px] font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-signal)] truncate">
                            {sp.nameKo}
                          </span>
                          {isOwned && (
                            <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-ok-bg)] border border-[var(--status-ok-border)] text-[10px] font-semibold text-[var(--status-ok-ink)]">
                              보유 중
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          {sp.elements.map((el) => (
                            <ElementBadge key={el} element={el} />
                          ))}
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] font-mono tabular-nums text-[11px] font-semibold text-[var(--ink-primary)]">
                        {cand.coveredTargetIds.length}/{targetIds.length}종
                      </span>
                      <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-canvas)] font-mono tabular-nums text-[11px] text-[var(--ink-secondary)]">
                        합 {cand.totalStepsSum}단계
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCandidateId((prev) =>
                            prev === cand.palId ? null : cand.palId,
                          )
                        }
                        className="md:hidden px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-input)] border border-[var(--border-subtle)] text-[11px] text-[var(--ink-secondary)] cursor-pointer"
                      >
                        {expandedCandidateId === cand.palId ? "접기" : "단계 보기"}
                      </button>
                      <div
                        className={[
                          "flex-wrap items-center gap-1",
                          expandedCandidateId === cand.palId
                            ? "flex w-full pt-1 md:w-auto md:pt-0"
                            : "hidden md:flex",
                        ].join(" ")}
                      >
                        {cand.coveredTargetIds.map((tid) => {
                          const tsp = speciesById.get(tid);
                          const d = cand.depthByTarget[tid] ?? 0;
                          return (
                            <span
                              key={tid}
                              className={[
                                "px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-mono tabular-nums",
                                d <= 1
                                  ? "bg-[var(--accent-signal-tint)] text-[var(--ink-primary)]"
                                  : "bg-[var(--surface-canvas)] text-[var(--ink-muted)]",
                              ].join(" ")}
                            >
                              {tsp?.nameKo ?? tid}{" "}
                              {d === 0 ? "목표" : `${d}단계`}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleOwned(cand.palId)}
                      className={[
                        "hidden sm:inline-flex px-2 py-1 rounded-[var(--radius-xs)] border text-[11px] font-semibold transition-colors cursor-pointer",
                        isOwned
                          ? "bg-[var(--status-ok-bg)] border-[var(--status-ok-border)] text-[var(--status-ok-ink)]"
                          : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
                      ].join(" ")}
                    >
                      {isOwned ? "보유 중" : "보유"}
                    </button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onAddOrigin(cand.palId)}
                    >
                      + 추가
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onApplyOrigins([cand.palId])}
                    >
                      시작하기
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
