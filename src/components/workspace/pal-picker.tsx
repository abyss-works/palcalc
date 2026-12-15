"use client";

import { useMemo, useState } from "react";
import { CloseIcon, PalToken, SearchInput } from "@/components/ui";
import type { PalSpecies } from "@/data/schema";
import { PAL_ELEMENTS, type PalElementId } from "@/design-system/tokens";

export interface PalPickerProps {
  title: string;
  species: readonly PalSpecies[];
  selectedIds: readonly string[];
  disabledIds?: readonly string[];
  mode: "single" | "multi";
  onSelect: (palId: string) => void;
  onClose: () => void;
}

export function PalPicker({
  title,
  species,
  selectedIds,
  disabledIds = [],
  mode,
  onSelect,
  onClose,
}: PalPickerProps) {
  const [query, setQuery] = useState("");
  const [elementFilter, setElementFilter] = useState<PalElementId | "all">("all");

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const disabledSet = useMemo(() => new Set(disabledIds), [disabledIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return species.filter((sp) => {
      if (disabledSet.has(sp.id)) return false;
      if (elementFilter !== "all" && !sp.elements.includes(elementFilter)) {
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
  }, [species, disabledSet, elementFilter, query]);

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
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="px-4 pt-3 pb-2 space-y-2 border-b border-[var(--border-subtle)] bg-[var(--surface-base)]">
          <SearchInput
            label="팰 검색"
            value={query}
            onChange={setQuery}
            placeholder="한글명 · 영문명 · 도감번호(#100) 검색..."
          />

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setElementFilter("all")}
              className={[
                "shrink-0 px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-medium transition-colors cursor-pointer",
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
                    "shrink-0 px-2 py-1 rounded-[var(--radius-xs)] text-[12px] font-medium transition-colors cursor-pointer border",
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
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[var(--ink-muted)]">
              조건에 일치하는 팰이 없습니다. 검색어나 속성 필터를 조정해 주세요.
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
                    combiRank={sp.combiRank}
                    density="row"
                    roleVariant={isSelected ? "origin" : "target"}
                    selected={isSelected}
                    rightText={
                      sp.selfBreedOnly
                        ? "동종전용"
                        : isSelected
                          ? "선택됨"
                          : `R${sp.combiRank}`
                    }
                    onSelect={() => {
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
