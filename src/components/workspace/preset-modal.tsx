"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Button,
  CloseIcon,
  ElementBadge,
  FoodAmountMeter,
  PalAvatar,
  PassiveTierBadge,
  WORK_SUITABILITIES,
  WorkSuitabilityIcon,
  WorkSuitabilityStrip,
} from "@/components/ui";
import type { PalSpecies, PassiveSkill, WorkSuitabilityId } from "@/data/schema";
import type { CustomTargetPreset } from "./workspace-storage";

type PresetTab = "work" | "custom";

export interface PresetModalProps {
  species: readonly PalSpecies[];
  passiveById: ReadonlyMap<string, PassiveSkill>;
  currentTargetIds: readonly string[];
  currentPassiveIds: readonly string[];
  customPresets: readonly CustomTargetPreset[];
  onApplyTargets: (targetIds: readonly string[], passiveIds?: readonly string[]) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onClose: () => void;
}

export function PresetModal({
  species,
  passiveById,
  currentTargetIds,
  currentPassiveIds,
  customPresets,
  onApplyTargets,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onClose,
}: PresetModalProps) {
  const [tab, setTab] = useState<PresetTab>("work");
  const [selectedWork, setSelectedWork] = useState<WorkSuitabilityId>("farming");
  const [checkedIds, setCheckedIds] = useState<string[]>(() => [...currentTargetIds]);
  const [previewPalId, setPreviewPalId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState("");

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

  const workCandidates = useMemo(() => {
    return species
      .filter((sp) => (sp.workSuitabilities[selectedWork] ?? 0) >= 1)
      .sort((a, b) => {
        const lvDiff =
          (b.workSuitabilities[selectedWork] ?? 0) -
          (a.workSuitabilities[selectedWork] ?? 0);
        if (lvDiff !== 0) return lvDiff;
        const foodDiff = a.foodAmount - b.foodAmount;
        if (foodDiff !== 0) return foodDiff;
        if (a.nocturnal !== b.nocturnal) return a.nocturnal ? -1 : 1;
        return a.dexNumber - b.dexNumber;
      });
  }, [species, selectedWork]);

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds]);
  const effectivePreviewPal = useMemo(() => {
    if (previewPalId) {
      const found = workCandidates.find((sp) => sp.id === previewPalId);
      if (found) return found;
    }
    return workCandidates[0] ?? null;
  }, [workCandidates, previewPalId]);

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectTopSix = () => {
    setCheckedIds(workCandidates.slice(0, 6).map((sp) => sp.id));
  };

  const selectAllVisible = () => {
    setCheckedIds(workCandidates.map((sp) => sp.id));
  };

  const clearChecked = () => {
    setCheckedIds([]);
  };

  const handleSavePreset = () => {
    const trimmed = presetName.trim();
    if (!trimmed || currentTargetIds.length === 0) return;
    onSaveCustomPreset(trimmed);
    setPresetName("");
  };

  const speciesById = useMemo(() => {
    const map = new Map<string, PalSpecies>();
    for (const sp of species) map.set(sp.id, sp);
    return map;
  }, [species]);

  return (
    <div
      role="dialog"
      aria-label="목표 팰 프리셋"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[780px] max-h-[86vh] flex flex-col rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-[15px] font-bold text-[var(--ink-primary)]">
              목표 팰 프리셋
            </h2>
            <div className="flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--surface-base)] p-1 border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setTab("work")}
                className={[
                  "px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-semibold transition-colors cursor-pointer",
                  tab === "work"
                    ? "bg-[var(--accent-signal)] text-[var(--ink-inverse)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                작업 프리셋
              </button>
              <button
                type="button"
                onClick={() => setTab("custom")}
                className={[
                  "px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-semibold transition-colors cursor-pointer",
                  tab === "custom"
                    ? "bg-[var(--accent-signal)] text-[var(--ink-inverse)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                내 프리셋 ({customPresets.length})
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {tab === "work" ? (
          <>
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-base)] space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {WORK_SUITABILITIES.map((work) => {
                  const active = selectedWork === work.id;
                  return (
                    <button
                      key={work.id}
                      type="button"
                      onClick={() => {
                        setSelectedWork(work.id);
                        setPreviewPalId(null);
                      }}
                      className={[
                        "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-xs)] text-[12px] font-medium border transition-colors cursor-pointer",
                        active
                          ? "bg-[var(--surface-raised)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                          : "bg-[var(--surface-input)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                      ].join(" ")}
                    >
                      <WorkSuitabilityIcon id={work.id} size={14} active={active} />
                      <span>{work.labelKo}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-[var(--ink-secondary)]">
                  해당 작업 적성 보유 팰 {workCandidates.length}종 (적성 레벨 높은 순, 식사량 적은 순)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button variant="secondary" size="sm" onClick={selectTopSix}>
                    상위 6종 선택
                  </Button>
                  <Button variant="ghost" size="sm" onClick={selectAllVisible}>
                    전체 선택
                  </Button>
                  <Button variant="ghost" size="sm" onClick={clearChecked}>
                    선택 해제
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px] overflow-hidden">
              <div className="overflow-y-auto p-3 space-y-1 border-b md:border-b-0 md:border-r border-[var(--border-subtle)]">
                {workCandidates.map((sp) => {
                  const isChecked = checkedSet.has(sp.id);
                  const isPreview = effectivePreviewPal?.id === sp.id;
                  const workLv = sp.workSuitabilities[selectedWork] ?? 0;
                  return (
                    <div
                      key={sp.id}
                      onMouseEnter={() => setPreviewPalId(sp.id)}
                      className={[
                        "flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] border transition-colors",
                        isPreview
                          ? "bg-[var(--surface-raised)] border-[var(--border-strong)]"
                          : "bg-transparent border-transparent hover:bg-[var(--surface-raised)]",
                      ].join(" ")}
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            toggleChecked(sp.id);
                            setPreviewPalId(sp.id);
                          }}
                          className="w-4 h-4 accent-[var(--accent-signal)] rounded cursor-pointer shrink-0"
                        />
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
                            <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                              {sp.nameKo}
                            </span>
                            {sp.nocturnal && (
                              <span className="px-1.5 py-0.2 rounded bg-indigo-500/20 text-[10px] font-semibold text-indigo-200">
                                야행성
                              </span>
                            )}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                            적성 Lv.{workLv} / 식사량 {sp.foodAmount}
                          </div>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => setPreviewPalId(sp.id)}
                        className="px-2 py-1 rounded-[var(--radius-xs)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-panel)] cursor-pointer shrink-0"
                      >
                        미리보기
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="overflow-y-auto p-3.5 bg-[#0E1726] space-y-3">
                {effectivePreviewPal ? (
                  <>
                    <div className="flex items-center gap-2.5">
                      <PalAvatar
                        nameKo={effectivePreviewPal.nameKo}
                        elements={effectivePreviewPal.elements}
                        iconUrl={effectivePreviewPal.iconUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                          {effectivePreviewPal.dexNo}
                        </div>
                        <div className="text-[15px] font-bold text-[var(--ink-primary)] truncate">
                          {effectivePreviewPal.nameKo}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {effectivePreviewPal.elements.map((el) => (
                            <ElementBadge key={el} element={el} />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                        작업 적성
                      </div>
                      <WorkSuitabilityStrip
                        workSuitabilities={effectivePreviewPal.workSuitabilities}
                        compact
                      />
                    </div>

                    <FoodAmountMeter foodAmount={effectivePreviewPal.foodAmount} />

                    {effectivePreviewPal.partnerSkillNameKo && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-sky-300">
                          파트너 스킬
                        </div>
                        <div className="px-2.5 py-1.5 rounded-[var(--radius-xs)] bg-[var(--surface-base)] border border-[var(--border-subtle)] text-[12px] text-[var(--ink-primary)]">
                          {effectivePreviewPal.partnerSkillNameKo}
                        </div>
                      </div>
                    )}

                    {effectivePreviewPal.innatePassiveIds.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-sky-300">
                          고유 패시브
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {effectivePreviewPal.innatePassiveIds.map((pid) => {
                            const p = passiveById.get(pid);
                            if (!p) return null;
                            return <PassiveTierBadge key={pid} passive={p} />;
                          })}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    표시할 팰이 없습니다.
                  </p>
                )}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--surface-base)] flex items-center justify-between gap-3">
              <span className="font-mono tabular-nums text-[12px] text-[var(--ink-secondary)]">
                선택된 목표 팰 {checkedIds.length}종
              </span>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={onClose}>
                  취소
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={checkedIds.length === 0 && currentTargetIds.length === 0}
                  onClick={() => {
                    onApplyTargets(checkedIds);
                    onClose();
                  }}
                >
                  {checkedIds.length === 0 && currentTargetIds.length > 0
                    ? "목표 팰 초기화"
                    : `목표 팰에 적용 (${checkedIds.length}종)`}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--surface-base)] border border-[var(--border-subtle)] space-y-2.5">
              <div className="text-[13px] font-semibold text-[var(--ink-primary)]">
                현재 목표 팰 조합을 프리셋으로 저장
              </div>
              <p className="text-[12px] text-[var(--ink-muted)]">
                현재 선택된 목표 팰 {currentTargetIds.length}종과 전승 패시브{" "}
                {currentPassiveIds.length}개를 브라우저에 저장합니다.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSavePreset();
                    }
                  }}
                  placeholder="예: 목장 거점 5종"
                  className="flex-1 h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--surface-input)] border border-[var(--border-subtle)] text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-signal)]"
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!presetName.trim() || currentTargetIds.length === 0}
                  onClick={handleSavePreset}
                >
                  저장
                </Button>
              </div>
            </div>

            {customPresets.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
                저장된 내 프리셋이 없습니다.
              </div>
            ) : (
              <div className="space-y-2">
                {customPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-base)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[13px] font-bold text-[var(--ink-primary)] truncate">
                        {preset.name}
                      </div>
                      <div className="text-[12px] text-[var(--ink-secondary)] truncate">
                        {preset.targetIds
                          .map((id) => speciesById.get(id)?.nameKo ?? id)
                          .join(", ")}
                      </div>
                      {preset.desiredPassiveIds.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {preset.desiredPassiveIds.map((pid) => {
                            const p = passiveById.get(pid);
                            if (!p) return null;
                            return <PassiveTierBadge key={pid} passive={p} />;
                          })}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          onApplyTargets(preset.targetIds, preset.desiredPassiveIds);
                          onClose();
                        }}
                      >
                        불러오기
                      </Button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomPreset(preset.id)}
                        aria-label={`${preset.name} 삭제`}
                        className="p-1.5 rounded-[var(--radius-xs)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                      >
                        <CloseIcon size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
