"use client";

import { useMemo, useState } from "react";
import { Button, PalAvatar } from "@/components/ui";
import type { GenderRule, PalSpecies, PassiveSkill } from "@/data/schema";
import type { IntegratedPlan, PartnerOption } from "@/engine/types";

export interface ChecklistTributaryRecipe {
  parentA: string;
  parentB: string;
  isSpecial: boolean;
  genderRule: GenderRule;
}

export interface BreedingChecklistPanelProps {
  plan: IntegratedPlan | null;
  originIds: readonly string[];
  ownedPalIds: readonly string[];
  desiredPassiveIds: readonly string[];
  selectedPartners: Readonly<Record<string, string>>;
  tributaryRecipes: Readonly<Record<string, ChecklistTributaryRecipe>>;
  speciesById: ReadonlyMap<string, PalSpecies>;
  passiveById: ReadonlyMap<string, PassiveSkill>;
  onInspectPal: (palId: string) => void;
  onToggleOwned: (palId: string) => void;
  onFocusEdge: (edgeId: string) => void;
  onHoverPal: (sp: PalSpecies, rect: DOMRect, allowDetails?: boolean) => void;
  onLeavePal: () => void;
}

interface ChecklistStep {
  id: string;
  edgeId?: string;
  stageLabel: string;
  parentA: string;
  parentB: string;
  child: string;
  isSpecial: boolean;
  genderRule: GenderRule;
  partnerCount: number;
  isPinnedPartner: boolean;
  isTributary: boolean;
}

function formatGenderBadge(
  rule: GenderRule,
  parentAName: string,
  parentBName: string,
): string | null {
  if (rule === "PARENT_A_MALE_PARENT_B_FEMALE") {
    return `${parentAName}(수) / ${parentBName}(암)`;
  }
  if (rule === "PARENT_A_FEMALE_PARENT_B_MALE") {
    return `${parentAName}(암) / ${parentBName}(수)`;
  }
  return null;
}

function getNegativeInnatePassives(
  sp: PalSpecies | undefined,
  passiveById: ReadonlyMap<string, PassiveSkill>,
): PassiveSkill[] {
  if (!sp || sp.innatePassiveIds.length === 0) return [];
  const out: PassiveSkill[] = [];
  for (const pid of sp.innatePassiveIds) {
    const p = passiveById.get(pid);
    if (p && p.rank < 0) out.push(p);
  }
  return out;
}

export function BreedingChecklistPanel({
  plan,
  originIds,
  ownedPalIds,
  desiredPassiveIds,
  selectedPartners,
  tributaryRecipes,
  speciesById,
  passiveById,
  onInspectPal,
  onToggleOwned,
  onFocusEdge,
  onHoverPal,
  onLeavePal,
}: BreedingChecklistPanelProps) {
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const ownedSet = useMemo(() => new Set(ownedPalIds), [ownedPalIds]);
  const originSet = useMemo(() => new Set(originIds), [originIds]);

  const steps = useMemo<ChecklistStep[]>(() => {
    if (!plan) return [];
    const pickBestPartner = (
      partners: readonly PartnerOption[],
      pinnedId?: string,
    ): PartnerOption | null => {
      if (partners.length === 0) return null;
      if (pinnedId) {
        const pinned = partners.find((p) => p.partnerId === pinnedId);
        if (pinned) return pinned;
      }
      const ownedMatch = partners.find(
        (p) => ownedSet.has(p.partnerId) || originSet.has(p.partnerId),
      );
      return ownedMatch ?? partners[0] ?? null;
    };

    const list: ChecklistStep[] = [];
    const addedTributaries = new Set<string>();

    const pushTributaryRecursive = (palId: string, depthGuard = 0) => {
      if (depthGuard > 3 || addedTributaries.has(palId)) return;
      const rec = tributaryRecipes[palId];
      if (!rec) return;
      addedTributaries.add(palId);
      if (tributaryRecipes[rec.parentA]) {
        pushTributaryRecursive(rec.parentA, depthGuard + 1);
      }
      if (tributaryRecipes[rec.parentB]) {
        pushTributaryRecursive(rec.parentB, depthGuard + 1);
      }
      list.push({
        id: `trib:${rec.parentA}+${rec.parentB}->${palId}`,
        stageLabel: "재료 준비",
        parentA: rec.parentA,
        parentB: rec.parentB,
        child: palId,
        isSpecial: rec.isSpecial,
        genderRule: rec.genderRule,
        partnerCount: 1,
        isPinnedPartner: true,
        isTributary: true,
      });
    };

    const sortedEdges = [...plan.edges].sort(
      (a, b) => a.depthFrom - b.depthFrom || a.depthTo - b.depthTo,
    );

    for (const edge of sortedEdges) {
      const edgeKey = `${edge.from}->${edge.to}`;
      const edgeId = `${edge.from}@${edge.depthFrom}->${edge.to}@${edge.depthTo}`;
      const chosen = pickBestPartner(edge.partners, selectedPartners[edgeKey]);
      if (!chosen) continue;

      if (tributaryRecipes[chosen.partnerId]) {
        pushTributaryRecursive(chosen.partnerId);
      }

      list.push({
        id: `main:${edgeId}`,
        edgeId,
        stageLabel: `${edge.depthTo}단계`,
        parentA: edge.from,
        parentB: chosen.partnerId,
        child: edge.to,
        isSpecial: chosen.isSpecial,
        genderRule: chosen.genderRule,
        partnerCount: edge.partners.length,
        isPinnedPartner: selectedPartners[edgeKey] === chosen.partnerId,
        isTributary: false,
      });
    }

    return list;
  }, [plan, selectedPartners, tributaryRecipes, ownedSet, originSet]);

  const materialSummary = useMemo(() => {
    const producedInPlan = new Set<string>();
    const neededPartners = new Set<string>();
    for (const step of steps) {
      producedInPlan.add(step.child);
    }
    for (const step of steps) {
      if (!originSet.has(step.parentA) && !producedInPlan.has(step.parentA)) {
        neededPartners.add(step.parentA);
      }
      if (!originSet.has(step.parentB) && !producedInPlan.has(step.parentB)) {
        neededPartners.add(step.parentB);
      }
    }
    const ownedPartners: string[] = [];
    const missingPartners: string[] = [];
    for (const pid of neededPartners) {
      if (ownedSet.has(pid)) ownedPartners.push(pid);
      else missingPartners.push(pid);
    }
    return { ownedPartners, missingPartners };
  }, [steps, originSet, ownedSet]);

  if (!plan || steps.length === 0) {
    return (
      <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
        교배 경로가 계산되면 단계별 실행 순서표가 표시됩니다.
      </div>
    );
  }

  const completedCount = steps.filter((s) => checkedSteps[s.id]).length;

  const renderPalPill = (palId: string) => {
    const sp = speciesById.get(palId);
    return (
      <button
        type="button"
        onClick={() => onInspectPal(palId)}
        onMouseEnter={(e) => {
          if (sp) onHoverPal(sp, e.currentTarget.getBoundingClientRect(), true);
        }}
        onMouseLeave={onLeavePal}
        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] hover:border-[var(--accent-signal)] transition-colors cursor-pointer"
      >
        <PalAvatar
          nameKo={sp?.nameKo ?? palId}
          elements={sp?.elements ?? ["neutral"]}
          iconUrl={sp?.iconUrl}
          size="sm"
        />
        <span className="text-[12px] font-semibold text-[var(--ink-primary)] whitespace-nowrap">
          {sp?.nameKo ?? palId}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-bold text-[var(--ink-primary)]">
              준비할 팰 요약
            </span>
            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-canvas)] font-mono tabular-nums text-[11px] text-[var(--ink-secondary)]">
              총 {steps.length}단계 (완료 {completedCount}/{steps.length})
            </span>
            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/50 font-mono tabular-nums text-[11px] font-semibold text-[var(--accent-bridge-hover)]">
              최소 케이크 {steps.length}개 이상
            </span>
          </div>
          {completedCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCheckedSteps({})}
            >
              체크 초기화
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[var(--status-ok-ink)]">
              보유 중인 파트너 ({materialSummary.ownedPartners.length}종)
            </div>
            {materialSummary.ownedPartners.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {materialSummary.ownedPartners.map((pid) => (
                  <div key={pid}>{renderPalPill(pid)}</div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--ink-muted)]">
                보유 팰로 등록된 파트너가 아직 없습니다.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[var(--accent-bridge-hover)]">
              포획 또는 확보 필요 ({materialSummary.missingPartners.length}종)
            </div>
            {materialSummary.missingPartners.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {materialSummary.missingPartners.map((pid) => (
                  <div key={pid} className="inline-flex items-center gap-1">
                    {renderPalPill(pid)}
                    <button
                      type="button"
                      onClick={() => onToggleOwned(pid)}
                      className="px-1.5 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-input)] border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--status-ok-border)] cursor-pointer"
                    >
                      보유 체크
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--status-ok-ink)]">
                필요한 파트너를 모두 보유하고 있습니다.
              </p>
            )}
          </div>
        </div>

        {desiredPassiveIds.length > 0 && (
          <p className="text-[12px] text-[var(--ink-secondary)] pt-2 border-t border-[var(--border-subtle)]/70">
            패시브 {desiredPassiveIds.length}종 전승 팁: 부모 양쪽에 불필요한 패시브가 없는 상태로 2+2 또는 3+1 분배를 맞추면 원하는 조합이 나올 확률이 가장 높습니다.
          </p>
        )}
      </div>

      <div className="space-y-2">
        {steps.map((step, idx) => {
          const isDone = Boolean(checkedSteps[step.id]);
          const spA = speciesById.get(step.parentA);
          const spB = speciesById.get(step.parentB);
          const genderText = formatGenderBadge(
            step.genderRule,
            spA?.nameKo ?? step.parentA,
            spB?.nameKo ?? step.parentB,
          );
          const negPassives =
            desiredPassiveIds.length > 0
              ? [
                  ...getNegativeInnatePassives(spA, passiveById),
                  ...getNegativeInnatePassives(spB, passiveById),
                ]
              : [];
          const uniqueNegNames = Array.from(
            new Set(negPassives.map((p) => p.nameKo)),
          );

          return (
            <div
              key={step.id}
              className={[
                "flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-sm)] border transition-colors",
                isDone
                  ? "bg-[var(--surface-canvas)] border-[var(--border-subtle)] opacity-60"
                  : "bg-[var(--surface-rail)] border-[var(--border-subtle)] hover:border-[var(--border-default)]",
              ].join(" ")}
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={isDone}
                  onChange={() =>
                    setCheckedSteps((prev) => ({
                      ...prev,
                      [step.id]: !prev[step.id],
                    }))
                  }
                  aria-label={`${idx + 1}번 교배 단계 완료`}
                  className="w-4 h-4 accent-[var(--accent-bridge)] cursor-pointer shrink-0"
                />
                <span className="font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[var(--ink-secondary)] shrink-0">
                  {idx + 1}. {step.stageLabel}
                </span>
                {renderPalPill(step.parentA)}
                <span className="font-mono text-[12px] text-[var(--ink-muted)]">+</span>
                {renderPalPill(step.parentB)}
                <span className="font-mono text-[12px] font-bold text-[var(--accent-bridge)]">
                  →
                </span>
                {renderPalPill(step.child)}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {step.isSpecial && (
                  <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-semibold text-[var(--accent-bridge-hover)]">
                    특수
                  </span>
                )}
                {genderText && (
                  <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[11px] text-[var(--ink-primary)]">
                    {genderText}
                  </span>
                )}
                {uniqueNegNames.length > 0 && (
                  <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-warn-bg)] border border-[var(--status-warn-border)] text-[11px] font-medium text-[var(--status-warn-ink)]">
                    고유 패시브 주의: {uniqueNegNames.join(", ")}
                  </span>
                )}
                {step.edgeId && step.partnerCount > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onFocusEdge(step.edgeId!)}
                  >
                    파트너 변경 ({step.partnerCount}종)
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
