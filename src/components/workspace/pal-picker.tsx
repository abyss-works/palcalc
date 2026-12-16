"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Button,
  CloseIcon,
  PalToken,
  SearchInput,
  WORK_SUITABILITIES,
  WorkSuitabilityIcon,
} from "@/components/ui";
import type { PalSpecies, WorkSuitabilityId } from "@/data/schema";
import { PAL_ELEMENTS, type PalElementId } from "@/design-system/tokens";

export interface PalPickerProps {
  title: string;
  species: readonly PalSpecies[];
  selectedIds: readonly string[];
  disabledIds?: readonly string[];
  mode: "single" | "multi";
  onSelect: (palId: string) => void;
  onClearAll?: () => void;
  onHoverPal?: (pal: PalSpecies, rect: DOMRect) => void;
  onLeavePal?: () => void;
  onClose: () => void;
}

export function PalPicker({
  title,
  species,
  selectedIds,
  disabledIds = [],
  mode,
  onSelect,
  onClearAll,
  onHoverPal,
  onLeavePal,
  onClose,
}: PalPickerProps) {
  const [query, setQuery] = useState("");
  const [elementFilter, setElementFilter] = useState<PalElementId | "all">("all");
  const [workFilter, setWorkFilter] = useState<WorkSuitabilityId | "all">("all");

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

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const disabledSet = useMemo(() => new Set(disabledIds), [disabledIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = species.filter((sp) => {
      if (disabledSet.has(sp.id)) return false;
      if (elementFilter !== "all" && !sp.elements.includes(elementFilter)) {
        return false;
      }
      if (workFilter !== "all" && (sp.workSuitabilities[workFilter] ?? 0) < 1) {
        return false;
      }
      if (!q) return true;
      return (
        sp.nameKo.toLowerCase().includes(q) ||
        sp.nameEn.toLowerCase().includes(q) ||
        sp.dexNo.toLowerCase().includes(q) ||
        sp.id.toLowerCase().includes(q)
      );
    });
    if (workFilter !== "all") {
      return [...list].sort((a, b) => {
        const lvDiff =
          (b.workSuitabilities[workFilter] ?? 0) -
          (a.workSuitabilities[workFilter] ?? 0);
        if (lvDiff !== 0) return lvDiff;
        return a.foodAmount - b.foodAmount;
      });
    }
    return list;
  }, [species, disabledSet, elementFilter, workFilter, query]);

  const resetFilters = () => {
    setQuery("");
    setElementFilter("all");
    setWorkFilter("all");
  };

  return (
    <div
      role="dialog"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] max-h-[82vh] flex flex-col rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[15px] font-bold text-[var(--ink-primary)] truncate">
              {title}
            </h2>
            <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
              {filtered.length}/{species.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {mode === "multi" && onClearAll && selectedIds.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-2.5 py-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--surface-input)] text-[12px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer whitespace-nowrap"
              >
                초기화 ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3 pb-2 space-y-2 border-b border-[var(--border-subtle)] bg-[var(--surface-base)]">
          <SearchInput
            label="팰 검색"
            value={query}
            onChange={setQuery}
            placeholder="팰 이름 또는 도감번호 검색"
            autoFocus
            hint={
              filtered.length === 1
                ? "Enter 키로 바로 선택할 수 있습니다."
                : undefined
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered.length === 1) {
                e.preventDefault();
                onSelect(filtered[0]!.id);
                if (mode === "single") {
                  onClose();
                } else {
                  setQuery("");
                }
              }
            }}
          />

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setElementFilter("all")}
              className={[
                "shrink-0 px-2.5 py-1.5 rounded-[var(--radius-xs)] text-[13px] font-medium transition-colors cursor-pointer",
                elementFilter === "all"
                  ? "bg-[var(--accent-signal)] text-[var(--ink-inverse)] font-semibold"
                  : "bg-[var(--surface-input)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              전체
            </button>
            {PAL_ELEMENTS.map((el) => {
              const active = elementFilter === el.id;
              return (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => setElementFilter(active ? "all" : el.id)}
                  className={[
                    "shrink-0 px-2.5 py-1.5 rounded-[var(--radius-xs)] text-[13px] font-medium transition-colors cursor-pointer border",
                    active
                      ? "bg-[var(--surface-raised)] text-[var(--ink-primary)] border-[var(--accent-signal)]"
                      : "bg-[var(--surface-input)] text-[var(--ink-secondary)] border-transparent hover:text-[var(--ink-primary)]",
                  ].join(" ")}
                >
                  {el.labelKo}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setWorkFilter("all")}
              className={[
                "shrink-0 px-2 py-1 rounded-[var(--radius-xs)] text-[12px] font-medium transition-colors cursor-pointer",
                workFilter === "all"
                  ? "bg-[var(--accent-signal)] text-[var(--ink-inverse)] font-semibold"
                  : "bg-[var(--surface-input)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              ].join(" ")}
            >
              적성 전체
            </button>
            {WORK_SUITABILITIES.map((work) => {
              const active = workFilter === work.id;
              return (
                <button
                  key={work.id}
                  type="button"
                  onClick={() => setWorkFilter(active ? "all" : work.id)}
                  aria-label={`${work.labelKo} 필터`}
                  className={[
                    "shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-xs)] text-[12px] font-medium transition-colors cursor-pointer border",
                    active
                      ? "bg-[var(--surface-raised)] text-[var(--ink-primary)] border-[var(--accent-signal)]"
                      : "bg-[var(--surface-input)] text-[var(--ink-secondary)] border-transparent hover:text-[var(--ink-primary)]",
                  ].join(" ")}
                >
                  <WorkSuitabilityIcon id={work.id} size={13} active={active} />
                  <span>{work.labelKo}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {filtered.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <p className="text-[13px] text-[var(--ink-muted)]">
                조건에 맞는 팰이 없습니다.
              </p>
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                필터 초기화
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {filtered.slice(0, 120).map((sp) => {
                const isSelected = selectedSet.has(sp.id);
                return (
                  <PalToken
                    key={sp.id}
                    dexNo={sp.dexNo}
                    nameKo={sp.nameKo}
                    elements={sp.elements}
                    iconUrl={sp.iconUrl}
                    density="row"
                    roleVariant={isSelected ? "origin" : "target"}
                    selected={isSelected}
                    rightText={
                      sp.selfBreedOnly
                        ? "동종 전용"
                        : isSelected
                          ? "선택됨"
                          : ""
                    }
                    onMouseEnter={(e) => {
                      onHoverPal?.(sp, e.currentTarget.getBoundingClientRect());
                    }}
                    onMouseLeave={() => {
                      onLeavePal?.();
                    }}
                    onSelect={() => {
                      onLeavePal?.();
                      onSelect(sp.id);
                      if (mode === "single") onClose();
                    }}
                  />
                );
              })}
            </div>
          )}
          {filtered.length > 120 && (
            <p className="mt-3 text-center text-[12px] text-[var(--ink-muted)]">
              상위 120종만 표시 중입니다. 검색어로 범위를 좁혀 주세요.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
