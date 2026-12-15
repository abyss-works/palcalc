"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Button,
  CloseIcon,
  PassiveTierBadge,
  SearchInput,
} from "@/components/ui";
import type { PassiveSkill } from "@/data/schema";
import { MAX_DESIRED_PASSIVES } from "./workspace-storage";

interface PassivePresetDef {
  id: string;
  label: string;
  passiveIds: readonly string[];
}

const PASSIVE_PRESETS: readonly PassivePresetDef[] = [
  {
    id: "work-speed",
    label: "작업 속도",
    passiveIds: [
      "CraftSpeed_up3",
      "CraftSpeed_up2",
      "CraftSpeed_up1",
      "PAL_CorporateSlave",
    ],
  },
  {
    id: "base-sustain",
    label: "거점 유지",
    passiveIds: [
      "Vampire",
      "Nocturnal",
      "PAL_FullStomach_Down_3",
      "PAL_Sanity_Down_3",
    ],
  },
  {
    id: "movement",
    label: "이동 속도",
    passiveIds: ["Legend", "MoveSpeed_up_3", "MoveSpeed_up_2", "MoveSpeed_up_1"],
  },
  {
    id: "combat",
    label: "전투",
    passiveIds: ["Legend", "PAL_ALLAttack_up3", "Vampire", "EternalFlame"],
  },
];

export interface PassivePickerProps {
  passiveSkills: readonly PassiveSkill[];
  selectedIds: readonly string[];
  onChange: (nextIds: readonly string[]) => void;
  onClose: () => void;
}

export function PassivePicker({
  passiveSkills,
  selectedIds,
  onChange,
  onClose,
}: PassivePickerProps) {
  const [query, setQuery] = useState("");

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

  const passiveById = useMemo(() => {
    const map = new Map<string, PassiveSkill>();
    for (const p of passiveSkills) map.set(p.id, p);
    return map;
  }, [passiveSkills]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return passiveSkills.filter((p) => {
      if (!q) return true;
      return (
        p.nameKo.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [passiveSkills, query]);

  const togglePassive = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((item) => item !== id));
      return;
    }
    if (selectedIds.length >= MAX_DESIRED_PASSIVES) return;
    onChange([...selectedIds, id]);
  };

  const applyPreset = (preset: PassivePresetDef) => {
    const valid = preset.passiveIds
      .filter((id) => passiveById.has(id))
      .slice(0, MAX_DESIRED_PASSIVES);
    onChange(valid);
  };

  return (
    <div
      role="dialog"
      aria-label="전승 패시브 선택"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] max-h-[82vh] flex flex-col rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[15px] font-bold text-[var(--ink-primary)] truncate">
              전승 패시브 선택
            </h2>
            <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
              {selectedIds.length}/{MAX_DESIRED_PASSIVES}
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

        <div className="px-4 pt-3 pb-2.5 space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-base)]">
          <SearchInput
            label="패시브 검색"
            value={query}
            onChange={setQuery}
            placeholder="패시브 이름 검색 (예: 장인 기질, 초절기교, 전설)"
            autoFocus
            hint={
              filtered.length === 1
                ? "Enter 키로 바로 선택할 수 있습니다."
                : undefined
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered.length === 1) {
                e.preventDefault();
                togglePassive(filtered[0]!.id);
                setQuery("");
              }
            }}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--ink-muted)] mr-1">
              추천 조합
            </span>
            {PASSIVE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className="px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-input)] hover:bg-[var(--surface-raised)] border border-[var(--border-subtle)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="ml-auto px-2 py-1 rounded-[var(--radius-xs)] text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                비우기
              </button>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {selectedIds.map((pid) => {
                const p = passiveById.get(pid);
                if (!p) return null;
                return (
                  <PassiveTierBadge
                    key={pid}
                    passive={p}
                    onRemove={() => togglePassive(pid)}
                  />
                );
              })}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
              조건에 맞는 패시브 스킬이 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filtered.slice(0, 120).map((passive) => {
                const selected = selectedSet.has(passive.id);
                const disabled =
                  !selected && selectedIds.length >= MAX_DESIRED_PASSIVES;
                return (
                  <button
                    key={passive.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => togglePassive(passive.id)}
                    className={[
                      "flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border text-left transition-colors",
                      selected
                        ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] cursor-pointer"
                        : disabled
                          ? "bg-[var(--surface-base)] border-transparent opacity-45 cursor-not-allowed"
                          : "bg-[var(--surface-base)] border-[var(--border-subtle)] hover:bg-[var(--surface-raised)] cursor-pointer",
                    ].join(" ")}
                  >
                    <PassiveTierBadge passive={passive} />
                    <span className="text-[11px] text-[var(--ink-muted)] shrink-0">
                      {selected ? "선택됨" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--surface-base)] flex items-center justify-end">
          <Button variant="primary" size="sm" onClick={onClose}>
            완료
          </Button>
        </div>
      </div>
    </div>
  );
}
