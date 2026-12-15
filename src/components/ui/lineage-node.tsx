"use client";

import type { MouseEvent } from "react";
import type { PalElementId } from "@/design-system/tokens";
import { BridgeIcon } from "./icons";
import { PalAvatar } from "./pal-avatar";

export type LineageNodeRole = "origin" | "bridge" | "intermediate" | "target";

export interface LineageNodeProps {
  dexNo: string;
  nameKo: string;
  elements: readonly PalElementId[];
  iconUrl?: string;
  role: LineageNodeRole;
  depthLabel: string;
  savingsBadge?: string;
  subtitle: string;
  swapLabel?: string;
  selected?: boolean;
  onClick?: () => void;
  onSwap?: () => void;
  onMouseEnter?: (e: MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: () => void;
}

export function LineageNode({
  dexNo,
  nameKo,
  elements,
  iconUrl,
  role,
  depthLabel,
  savingsBadge,
  subtitle,
  swapLabel,
  selected = false,
  onClick,
  onSwap,
  onMouseEnter,
  onMouseLeave,
}: LineageNodeProps) {
  const roleStyle = {
    origin: "bg-[var(--surface-panel)] border-[var(--accent-signal)]",
    bridge: "bg-[var(--surface-bridge)] border-2 border-[var(--accent-bridge)]",
    intermediate: "bg-[var(--surface-panel)] border-[var(--border-default)]",
    target: "bg-[var(--surface-panel)] border-[var(--border-default)]",
  }[role];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick?.();
        }
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={[
        "w-[196px] text-left p-2.5 rounded-[var(--radius-md)] border transition-colors duration-150 cursor-pointer",
        roleStyle,
        selected && role !== "bridge"
          ? "border-[var(--accent-signal)] bg-[var(--surface-raised)]"
          : "hover:bg-[var(--surface-raised)]",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <PalAvatar nameKo={nameKo} elements={elements} iconUrl={iconUrl} size="sm" />
          <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
            {dexNo}
          </span>
        </div>

        {role === "bridge" && savingsBadge ? (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge)] text-[var(--ink-inverse)] font-mono tabular-nums text-[11px] font-bold">
            <BridgeIcon size={11} />
            {savingsBadge}
          </span>
        ) : (
          <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
            {depthLabel}
          </span>
        )}
      </div>

      <div className="text-[14px] font-bold text-[var(--ink-primary)] truncate">
        {nameKo}
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-1.5">
        <div className="text-[11px] text-[var(--ink-secondary)] truncate">
          {subtitle}
        </div>
        {swapLabel && onSwap && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSwap();
            }}
            className="shrink-0 px-1.5 py-0.5 rounded-[var(--radius-xs)] border border-[var(--accent-signal)]/60 bg-[var(--accent-signal-tint)] text-[10px] font-semibold text-[var(--accent-signal-hover)] hover:bg-[var(--accent-signal)] hover:text-[var(--ink-inverse)] transition-colors cursor-pointer"
          >
            {swapLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function LineageEdgeButton({
  label,
  partnerIconUrl,
  isSpecial = false,
  isCommitted = false,
  selected = false,
  onClick,
}: {
  label: string;
  partnerIconUrl?: string;
  isSpecial?: boolean;
  isCommitted?: boolean;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={[
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] border text-[11px] font-mono tabular-nums whitespace-nowrap max-w-[104px] transition-colors duration-150 cursor-pointer",
        selected
          ? "bg-[var(--accent-signal)] text-[var(--ink-inverse)] border-[var(--accent-signal)] font-bold"
          : isCommitted
            ? "bg-[var(--accent-signal-tint)] text-[var(--ink-primary)] border-[var(--accent-signal)] font-semibold hover:bg-[var(--surface-raised)]"
            : isSpecial
              ? "bg-[var(--accent-bridge-tint)] text-[var(--accent-bridge-hover)] border-[var(--accent-bridge)] hover:bg-[#3a2a12]"
              : "bg-[var(--surface-input)] text-[var(--accent-signal-hover)] border-[var(--border-strong)] hover:border-[var(--accent-signal)]",
      ].join(" ")}
    >
      {partnerIconUrl && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={partnerIconUrl}
          alt=""
          className="w-4 h-4 rounded-full object-cover shrink-0"
        />
      )}
      <span className="truncate">{label}</span>
    </button>
  );
}
