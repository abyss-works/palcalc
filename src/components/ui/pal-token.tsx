"use client";

import type { ReactNode } from "react";
import { PAL_ELEMENT_MAP, type PalElementId } from "@/design-system/tokens";
import { CloseIcon } from "./icons";
import { PalAvatar } from "./pal-avatar";

export type PalTokenVariant =
  | "origin"
  | "target"
  | "bridge"
  | "partner"
  | "unreachable";

export type PalTokenDensity = "card" | "row";

export interface PalTokenProps {
  dexNo: string;
  nameKo: string;
  nameEn?: string;
  elements: readonly PalElementId[];
  iconUrl?: string;
  combiRank?: number;
  roleVariant?: PalTokenVariant;
  density?: PalTokenDensity;
  metaText?: string;
  rightText?: string;
  statusBadge?: ReactNode;
  selected?: boolean;
  onSelect?: () => void;
  onInspect?: () => void;
  onRemove?: () => void;
}

function getContainerVariantClass(
  roleVariant: PalTokenVariant,
  density: PalTokenDensity,
): string {
  if (roleVariant === "bridge") {
    return "bg-[var(--surface-bridge)] border-2 border-[var(--accent-bridge)]";
  }
  if (roleVariant === "unreachable") {
    return "bg-[var(--status-error-bg)] border border-[var(--status-error-border)]";
  }
  if (roleVariant === "origin") {
    return "bg-[var(--surface-input)] border border-[var(--accent-signal)]";
  }
  if (density === "row") {
    return "bg-transparent border border-transparent hover:bg-[var(--surface-raised)]";
  }
  return "bg-[var(--surface-input)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]";
}

export function PalToken({
  dexNo,
  nameKo,
  elements,
  iconUrl,
  combiRank,
  roleVariant = "target",
  density = "row",
  metaText,
  rightText,
  statusBadge,
  selected = false,
  onSelect,
  onInspect,
  onRemove,
}: PalTokenProps) {
  const interactive = Boolean(onSelect);
  const paddingClass = density === "row" ? "px-2 py-1.5" : "px-3 py-2";

  const containerClass = [
    "flex items-center justify-between gap-2.5 rounded-[var(--radius-sm)] transition-colors duration-150",
    paddingClass,
    getContainerVariantClass(roleVariant, density),
    selected ? "border-[var(--accent-signal)] bg-[var(--accent-signal-tint)]" : "",
    interactive ? "cursor-pointer" : "",
  ].join(" ");

  const content = (
    <>
      <div className="flex items-center gap-2.5 min-w-0">
        <PalAvatar
          nameKo={nameKo}
          elements={elements}
          iconUrl={iconUrl}
          size={density === "row" ? "sm" : "md"}
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
              {dexNo}
            </span>
            <span className="text-[13px] font-bold text-[var(--ink-primary)] truncate">
              {nameKo}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--ink-secondary)] truncate">
            <span>
              {elements.map((e) => PAL_ELEMENT_MAP[e].labelKo).join("/")}
            </span>
            {combiRank !== undefined ? (
              <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                교배력 {combiRank}
              </span>
            ) : null}
            {metaText ? (
              <span className="font-mono tabular-nums text-[var(--ink-muted)] truncate">
                {metaText}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {rightText ? (
          <span className="font-mono tabular-nums text-[12px] text-[var(--ink-secondary)]">
            {rightText}
          </span>
        ) : null}
        {statusBadge}
        {onInspect ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
            aria-label={`${nameKo} 상세 정보`}
            className="px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            정보
          </button>
        ) : null}
        {onRemove ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label={`${nameKo} 제거`}
            className="p-1 rounded-[var(--radius-xs)] text-[var(--ink-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <CloseIcon size={13} />
          </button>
        ) : null}
      </div>
    </>
  );

  if (onSelect) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        className={containerClass}
      >
        {content}
      </div>
    );
  }

  return <div className={containerClass}>{content}</div>;
}
