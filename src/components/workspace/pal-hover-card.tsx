"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ElementBadge,
  FoodAmountMeter,
  PalAvatar,
  PassiveTierBadge,
  WORK_SUITABILITIES,
  WorkSuitabilityStrip,
} from "@/components/ui";
import type { PalSpecies, PassiveSkill } from "@/data/schema";

export interface HoveredPalState {
  pal: PalSpecies;
  rect: DOMRect;
  showClickHint: boolean;
}

export function usePalHover() {
  const [hovered, setHovered] = useState<HoveredPalState | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hideHover = useCallback(() => {
    clearTimer();
    setHovered(null);
  }, [clearTimer]);

  const showHover = useCallback(
    (pal: PalSpecies, rect: DOMRect, showClickHint = true) => {
      if (typeof window === "undefined") return;
      if (window.matchMedia && !window.matchMedia("(hover: hover)").matches) {
        return;
      }
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        setHovered({ pal, rect, showClickHint });
      }, 110);
    },
    [clearTimer],
  );

  useEffect(() => {
    const onScroll = () => hideHover();
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      clearTimer();
    };
  }, [hideHover, clearTimer]);

  return { hovered, showHover, hideHover };
}

export function PalHoverCard({
  state,
  passiveById,
}: {
  state: HoveredPalState | null;
  passiveById: ReadonlyMap<string, PassiveSkill>;
}) {
  if (!state || typeof document === "undefined") return null;

  const { pal, rect, showClickHint } = state;
  const cardWidth = 312;
  const estHeight = 290;
  const margin = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = rect.right + margin;
  if (left + cardWidth > vw - margin) {
    left = rect.left - cardWidth - margin;
  }
  if (left < margin) {
    left = Math.max(margin, vw - cardWidth - margin);
  }

  let top = rect.top;
  if (top + estHeight > vh - margin) {
    top = Math.max(margin, vh - estHeight - margin);
  }

  const activeWorks = WORK_SUITABILITIES.filter(
    (w) => (pal.workSuitabilities[w.id] ?? 0) > 0,
  );
  const innatePassives = pal.innatePassiveIds
    .map((id) => passiveById.get(id))
    .filter((p): p is PassiveSkill => Boolean(p));

  return createPortal(
    <div
      role="tooltip"
      className="fixed z-[60] pointer-events-none w-[312px] rounded-[var(--radius-md)] bg-[#0E1726]/98 border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      style={{ left, top }}
    >
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[#131F33]">
        <PalAvatar
          nameKo={pal.nameKo}
          elements={pal.elements}
          iconUrl={pal.iconUrl}
          size="md"
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
              {pal.dexNo}
            </span>
            <span className="text-[14px] font-bold text-[var(--ink-primary)] truncate">
              {pal.nameKo}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {pal.elements.map((el) => (
              <ElementBadge key={el} element={el} />
            ))}
            {pal.nocturnal && (
              <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-indigo-500/20 border border-indigo-400/40 text-[10px] font-semibold text-indigo-200">
                야행성
              </span>
            )}
            {pal.selfBreedOnly && (
              <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-amber-500/15 border border-amber-400/40 text-[10px] font-semibold text-amber-200">
                동종 전용
              </span>
            )}
          </div>
        </div>
        <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
          교배력 {pal.combiRank}
        </span>
      </div>

      <div className="p-3 space-y-2.5">
        <WorkSuitabilityStrip workSuitabilities={pal.workSuitabilities} compact />

        {activeWorks.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {activeWorks.map((w) => (
              <span
                key={w.id}
                className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[11px] font-medium text-[var(--ink-primary)]"
              >
                {w.labelKo} Lv.{pal.workSuitabilities[w.id]}
              </span>
            ))}
          </div>
        )}

        <FoodAmountMeter foodAmount={pal.foodAmount} />

        {pal.partnerSkillNameKo && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-xs)] bg-[var(--surface-base)] border border-[var(--border-subtle)] text-[12px]">
            <span className="font-semibold text-sky-300 shrink-0">파트너 스킬</span>
            <span className="text-[var(--ink-primary)] truncate">
              {pal.partnerSkillNameKo}
            </span>
          </div>
        )}

        {innatePassives.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {innatePassives.map((p) => (
              <PassiveTierBadge key={p.id} passive={p} />
            ))}
          </div>
        )}

        {showClickHint && (
          <div className="pt-1 border-t border-[var(--border-subtle)] text-[11px] text-[var(--ink-muted)] text-center">
            클릭하면 포획 위치와 상세 정보를 볼 수 있습니다
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
