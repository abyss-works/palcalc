"use client";

import { useEffect } from "react";
import {
  Button,
  CloseIcon,
  ElementBadge,
  FoodAmountMeter,
  PalAvatar,
  PassiveTierBadge,
  WORK_SUITABILITIES,
  WorkSuitabilityStrip,
} from "@/components/ui";
import type { PalSpecies, PassiveSkill } from "@/data/schema";

export interface PalDetailOverlayProps {
  pal: PalSpecies;
  passiveById: ReadonlyMap<string, PassiveSkill>;
  isOrigin: boolean;
  isTarget: boolean;
  onToggleOrigin: (palId: string) => void;
  onToggleTarget: (palId: string) => void;
  onClose: () => void;
}

export function PalDetailOverlay({
  pal,
  passiveById,
  isOrigin,
  isTarget,
  onToggleOrigin,
  onToggleTarget,
  onClose,
}: PalDetailOverlayProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const activeWorks = WORK_SUITABILITIES.filter(
    (w) => (pal.workSuitabilities[w.id] ?? 0) > 0,
  );
  const innatePassives = pal.innatePassiveIds
    .map((id) => passiveById.get(id))
    .filter((p): p is PassiveSkill => Boolean(p));

  return (
    <div
      role="dialog"
      aria-label={`${pal.nameKo} 상세 정보`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] rounded-[var(--radius-lg)] bg-[#0E1726] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[#131F33]">
          <div className="flex items-center gap-3 min-w-0">
            <PalAvatar
              nameKo={pal.nameKo}
              elements={pal.elements}
              iconUrl={pal.iconUrl}
              size="lg"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
                  {pal.dexNo}
                </span>
                <h2 className="text-[17px] font-bold text-[var(--ink-primary)] truncate">
                  {pal.nameKo}
                </h2>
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
              <div className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
                교배력 {pal.combiRank}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer shrink-0"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="space-y-2">
            <div className="text-[12px] font-semibold text-[var(--ink-secondary)]">
              작업 적성
            </div>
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

          {pal.partnerSkillNameKo && (
            <div className="space-y-1">
              <div className="text-[12px] font-semibold text-sky-300">
                파트너 스킬
              </div>
              <div className="px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-base)] border border-[var(--border-subtle)] text-[13px] font-medium text-[var(--ink-primary)]">
                {pal.partnerSkillNameKo}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[12px] font-semibold text-sky-300">
              고유 패시브 스킬
            </div>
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
        </div>

        <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[#131F33] flex items-center justify-end gap-2">
          <Button
            variant={isOrigin ? "secondary" : "ghost"}
            size="sm"
            onClick={() => onToggleOrigin(pal.id)}
          >
            {isOrigin ? "출발 팰 해제" : "출발 팰로 추가"}
          </Button>
          <Button
            variant={isTarget ? "secondary" : "primary"}
            size="sm"
            onClick={() => onToggleTarget(pal.id)}
          >
            {isTarget ? "목표 팰 해제" : "목표 팰로 추가"}
          </Button>
        </div>
      </div>
    </div>
  );
}
