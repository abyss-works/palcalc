"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
import { fetchPalDetails } from "@/data/details-loader";
import type {
  PalDetailEntry,
  PalDetailsDataset,
  PalSpecies,
  PassiveSkill,
} from "@/data/schema";
import { PalHabitatMap } from "./pal-habitat-map";

export interface PalDetailModalProps {
  pal: PalSpecies;
  passiveById: ReadonlyMap<string, PassiveSkill>;
  isOrigin: boolean;
  isTarget: boolean;
  isExcluded?: boolean;
  isOwned?: boolean;
  canViewSingleRoute?: boolean;
  onToggleOrigin: (palId: string) => void;
  onToggleTarget: (palId: string) => void;
  onToggleExcluded?: (palId: string) => void;
  onToggleOwned?: (palId: string) => void;
  onViewSingleRoute?: (palId: string) => void;
  onClose: () => void;
}

export function PalDetailModal({
  pal,
  passiveById,
  isOrigin,
  isTarget,
  isExcluded = false,
  isOwned = false,
  canViewSingleRoute = false,
  onToggleOrigin,
  onToggleTarget,
  onToggleExcluded,
  onToggleOwned,
  onViewSingleRoute,
  onClose,
}: PalDetailModalProps) {
  const [detailsDataset, setDetailsDataset] = useState<PalDetailsDataset | null>(
    null,
  );
  const [loadFailed, setLoadFailed] = useState(false);
  const [mobileView, setMobileView] = useState<"info" | "map">("info");

  useEffect(() => {
    let active = true;
    fetchPalDetails()
      .then((ds) => {
        if (active) setDetailsDataset(ds);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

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

  const detail: PalDetailEntry | null = detailsDataset?.details[pal.id] ?? null;

  const activeWorks = useMemo(
    () => WORK_SUITABILITIES.filter((w) => (pal.workSuitabilities[w.id] ?? 0) > 0),
    [pal.workSuitabilities],
  );

  const innatePassives = useMemo(
    () =>
      pal.innatePassiveIds
        .map((id) => passiveById.get(id))
        .filter((p): p is PassiveSkill => Boolean(p)),
    [pal.innatePassiveIds, passiveById],
  );

  return (
    <div
      role="dialog"
      aria-label={`${pal.nameKo} 상세 정보`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-[min(1080px,95vw)] lg:h-[min(760px,90vh)] max-h-[92vh] flex flex-col rounded-[var(--radius-lg)] bg-[#0E1726] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[#131F33]">
          <div className="flex items-center gap-3.5 min-w-0">
            <PalAvatar
              nameKo={pal.nameKo}
              elements={pal.elements}
              iconUrl={pal.iconUrl}
              size="lg"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
                  {pal.dexNo}
                </span>
                <h2 className="text-[18px] font-bold text-[var(--ink-primary)] truncate">
                  {pal.nameKo}
                </h2>
                <span className="text-[12px] text-[var(--ink-muted)] truncate">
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

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer shrink-0"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="lg:hidden grid grid-cols-2 border-b border-[var(--border-subtle)] bg-[#101A2C] shrink-0">
          {(
            [
              { id: "info", label: "기본 정보" },
              { id: "map", label: "포획 지도" },
            ] as const
          ).map((tab) => {
            const active = mobileView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileView(tab.id)}
                className={[
                  "relative h-10 text-[13px] transition-colors cursor-pointer",
                  active
                    ? "font-bold text-[var(--ink-primary)]"
                    : "font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-6 bottom-0 h-[2px] bg-[var(--accent-bridge)] rounded-t-full"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-5 overflow-y-auto lg:overflow-hidden">
          <div
            className={[
              "space-y-3 lg:h-full lg:overflow-y-auto lg:pr-1",
              mobileView === "info" ? "block" : "hidden lg:block",
            ].join(" ")}
          >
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

            {detail && (
              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                  기본 능력치
                </div>
                <div className="grid grid-cols-3 gap-1.5">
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
                      className="px-2.5 py-1.5 rounded-[var(--radius-xs)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)]"
                    >
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        {stat.label}
                      </div>
                      <div className="font-mono tabular-nums text-[13px] font-bold text-[var(--ink-primary)]">
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(pal.partnerSkillNameKo || detail?.partnerSkillDescKo) && (
              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold text-sky-300">
                  파트너 스킬
                </div>
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] space-y-1">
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

            {detail?.descriptionKo && (
              <details className="group rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)]">
                <summary className="px-3 py-2 text-[12px] font-semibold text-[var(--ink-secondary)] cursor-pointer select-none">
                  도감 설명 보기
                </summary>
                <p className="px-3 pb-2.5 text-[12px] leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
                  {detail.descriptionKo}
                </p>
              </details>
            )}
          </div>

          <div
            className={[
              "min-h-0 lg:h-full",
              mobileView === "map" ? "flex flex-col" : "hidden lg:flex lg:flex-col",
            ].join(" ")}
          >
            <PalHabitatMap
              detail={detail}
              hasTreeMap={Boolean(detailsDataset?.hasTreeMap)}
              loading={!detailsDataset && !loadFailed}
              loadFailed={loadFailed}
              fitMode="modal"
            />
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[#131F33] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/pals/${pal.id}`}
              onClick={onClose}
              className="inline-flex items-center justify-center h-8 px-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--border-default)] text-[12px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] hover:border-[var(--border-strong)] transition-colors"
            >
              상세 페이지
            </Link>
            {canViewSingleRoute && onViewSingleRoute && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onViewSingleRoute(pal.id);
                  onClose();
                }}
              >
                개별 경로 보기
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onToggleOwned && (
              <Button
                variant={isOwned ? "secondary" : "ghost"}
                size="sm"
                onClick={() => onToggleOwned(pal.id)}
              >
                {isOwned ? "보유 팰 해제" : "보유 팰 등록"}
              </Button>
            )}
            {onToggleExcluded && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onToggleExcluded(pal.id)}
              >
                {isExcluded ? "제외 해제" : "경로에서 제외"}
              </Button>
            )}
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
    </div>
  );
}

export { PalDetailModal as PalDetailOverlay };
