"use client";

import { useMemo, type ReactNode } from "react";
import {
  LineageEdgeButton,
  LineageNode,
  PalAvatar,
  type LineageNodeRole,
} from "@/components/ui";
import type { PalSpecies } from "@/data/schema";
import type { PartnerOption } from "@/engine/types";

export interface GraphNodeItem {
  id?: string;
  palId: string;
  depth: number;
  role: LineageNodeRole;
  subtitle: string;
  savingsBadge?: string;
  depthLabelOverride?: string;
  swapKey?: string;
  swapLabel?: string;
}

export interface GraphEdgeItem {
  id: string;
  from: string;
  to: string;
  fromNodeId?: string;
  toNodeId?: string;
  partners: readonly PartnerOption[];
  selectedPartnerId?: string;
  hasSpecial: boolean;
  isBridgePath?: boolean;
  isTributary?: boolean;
}

export interface GraphPartnerLink {
  partnerNodeId: string;
  targetEdgeId: string;
}

export interface LineageGraphProps {
  nodes: readonly GraphNodeItem[];
  edges: readonly GraphEdgeItem[];
  partnerLinks?: readonly GraphPartnerLink[];
  speciesById: ReadonlyMap<string, PalSpecies>;
  selectedEdgeId: string | null;
  onSelectEdge: (edgeId: string) => void;
  onSwapNode?: (swapKey: string) => void;
  onInspectPal?: (palId: string) => void;
  onHoverPal?: (pal: PalSpecies, rect: DOMRect) => void;
  onLeavePal?: () => void;
  emptyMessage?: string;
  emptyAction?: ReactNode;
}

const NODE_W = 196;
const NODE_H = 92;
const COL_GAP = 108;
const ROW_GAP = 22;
const PAD_X = 24;
const PAD_Y = 24;

export function LineageGraph({
  nodes,
  edges,
  partnerLinks = [],
  speciesById,
  selectedEdgeId,
  onSelectEdge,
  onSwapNode,
  onInspectPal,
  onHoverPal,
  onLeavePal,
  emptyMessage = "표시할 교배 경로가 없습니다.",
  emptyAction,
}: LineageGraphProps) {
  const layout = useMemo(() => {
    const byDepth = new Map<number, GraphNodeItem[]>();
    for (const node of nodes) {
      const list = byDepth.get(node.depth) ?? [];
      list.push(node);
      byDepth.set(node.depth, list);
    }

    const depths = Array.from(byDepth.keys()).sort((a, b) => a - b);
    const maxRows = Math.max(
      1,
      ...depths.map((d) => byDepth.get(d)?.length ?? 0),
    );
    const totalHeight =
      PAD_Y * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP;
    const totalWidth =
      PAD_X * 2 +
      depths.length * NODE_W +
      Math.max(0, depths.length - 1) * COL_GAP;

    const positions = new Map<string, { x: number; y: number }>();
    depths.forEach((d, colIdx) => {
      const colNodes = byDepth.get(d) ?? [];
      const colHeight =
        colNodes.length * NODE_H + Math.max(0, colNodes.length - 1) * ROW_GAP;
      const startY = Math.round((totalHeight - colHeight) / 2);
      const x = PAD_X + colIdx * (NODE_W + COL_GAP);
      colNodes.forEach((node, rowIdx) => {
        const y = startY + rowIdx * (NODE_H + ROW_GAP);
        positions.set(node.id ?? node.palId, { x, y });
      });
    });

    return { positions, totalWidth, totalHeight, depths, byDepth };
  }, [nodes]);

  if (nodes.length === 0) {
    return (
      <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
        <p className="text-[13px] text-[var(--ink-muted)]">{emptyMessage}</p>
        {emptyAction}
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Desktop / Tablet horizontal layered route graph */}
      <div className="hidden md:block overflow-x-auto pb-2">
        <div
          className="relative mx-auto"
          style={{
            width: Math.max(layout.totalWidth, 640),
            height: Math.max(layout.totalHeight, 220),
          }}
        >
          <svg
            width={Math.max(layout.totalWidth, 640)}
            height={Math.max(layout.totalHeight, 220)}
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
          >
            {edges.map((edge) => {
              const fromPos = layout.positions.get(edge.fromNodeId ?? edge.from);
              const toPos = layout.positions.get(edge.toNodeId ?? edge.to);
              if (!fromPos || !toPos) return null;

              const x1 = fromPos.x + NODE_W;
              const y1 = fromPos.y + NODE_H / 2;
              const x2 = toPos.x;
              const y2 = toPos.y + NODE_H / 2;
              const dx = Math.max(36, (x2 - x1) * 0.5);
              const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

              const isSelected = edge.id === selectedEdgeId;
              const stroke = isSelected
                ? "var(--accent-signal)"
                : edge.isBridgePath
                  ? "var(--accent-bridge)"
                  : "var(--border-strong)";

              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isSelected ? 2.5 : edge.isBridgePath ? 2 : 1.5}
                  strokeOpacity={isSelected ? 1 : 0.85}
                />
              );
            })}

            {partnerLinks.map((link) => {
              const partnerPos = layout.positions.get(link.partnerNodeId);
              const edge = edges.find((e) => e.id === link.targetEdgeId);
              if (!partnerPos || !edge) return null;
              const fromPos = layout.positions.get(edge.fromNodeId ?? edge.from);
              const toPos = layout.positions.get(edge.toNodeId ?? edge.to);
              if (!fromPos || !toPos) return null;

              const mx = (fromPos.x + NODE_W + toPos.x) / 2;
              const my = (fromPos.y + toPos.y) / 2 + NODE_H / 2;
              const sx = partnerPos.x + NODE_W;
              const sy = partnerPos.y + NODE_H / 2;
              const c1x = sx + Math.max(24, (mx - sx) * 0.6);
              const c1y = sy;
              const c2x = mx;
              const c2y = sy > my ? my + 24 : my - 24;
              const d = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${mx} ${my}`;

              return (
                <g key={`plink-${link.partnerNodeId}-${link.targetEdgeId}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke="var(--accent-signal)"
                    strokeWidth={1.6}
                    strokeOpacity={0.65}
                    strokeDasharray="4 4"
                  />
                  <circle
                    cx={mx}
                    cy={my}
                    r={3}
                    fill="var(--accent-signal)"
                    fillOpacity={0.8}
                  />
                </g>
              );
            })}
          </svg>

          {/* Edge partner count pill buttons */}
          {edges.map((edge) => {
            const fromPos = layout.positions.get(edge.fromNodeId ?? edge.from);
            const toPos = layout.positions.get(edge.toNodeId ?? edge.to);
            if (!fromPos || !toPos) return null;

            const mx = (fromPos.x + NODE_W + toPos.x) / 2;
            const my = (fromPos.y + toPos.y) / 2 + NODE_H / 2;
            const chosenPartner = edge.selectedPartnerId
              ? speciesById.get(edge.selectedPartnerId)
              : undefined;

            return (
              <div
                key={`pill-${edge.id}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                style={{ left: mx, top: my }}
              >
                <LineageEdgeButton
                  label={
                    chosenPartner
                      ? `+ ${chosenPartner.nameKo}`
                      : `${edge.partners.length}종`
                  }
                  partnerIconUrl={chosenPartner?.iconUrl}
                  isSpecial={edge.hasSpecial}
                  isCommitted={Boolean(chosenPartner)}
                  selected={edge.id === selectedEdgeId}
                  onClick={() => onSelectEdge(edge.id)}
                />
              </div>
            );
          })}

          {/* LineageNode cards */}
          {nodes.map((node) => {
            const nodeKey = node.id ?? node.palId;
            const pos = layout.positions.get(nodeKey);
            const sp = speciesById.get(node.palId);
            if (!pos || !sp) return null;

            const linkedEdge = edges.find(
              (e) =>
                (e.toNodeId ?? e.to) === nodeKey ||
                (e.fromNodeId ?? e.from) === nodeKey,
            );
            const isSelected = Boolean(
              selectedEdgeId &&
                edges.some(
                  (e) =>
                    e.id === selectedEdgeId &&
                    ((e.fromNodeId ?? e.from) === nodeKey ||
                      (e.toNodeId ?? e.to) === nodeKey),
                ),
            );

            return (
              <div
                key={nodeKey}
                className="absolute z-20"
                style={{ left: pos.x, top: pos.y }}
              >
                <LineageNode
                  dexNo={sp.dexNo}
                  nameKo={sp.nameKo}
                  elements={sp.elements}
                  iconUrl={sp.iconUrl}
                  role={node.role}
                  depthLabel={
                    node.depthLabelOverride ??
                    (node.depth === 0 ? "출발" : `D${node.depth}`)
                  }
                  savingsBadge={node.savingsBadge}
                  subtitle={node.subtitle}
                  swapLabel={node.swapLabel}
                  selected={isSelected}
                  onSwap={
                    node.swapKey && onSwapNode
                      ? () => onSwapNode(node.swapKey!)
                      : undefined
                  }
                  onMouseEnter={(e) => {
                    onHoverPal?.(sp, e.currentTarget.getBoundingClientRect());
                  }}
                  onMouseLeave={() => {
                    onLeavePal?.();
                  }}
                  onClick={() => {
                    if (linkedEdge) onSelectEdge(linkedEdge.id);
                    onInspectPal?.(sp.id);
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile vertical lineage stepper (< md) */}
      <div className="md:hidden space-y-2">
        {edges.map((edge) => {
          const fromSp = speciesById.get(edge.from);
          const toSp = speciesById.get(edge.to);
          if (!fromSp || !toSp) return null;
          const isSelected = edge.id === selectedEdgeId;

          return (
            <button
              key={`mob-${edge.id}`}
              type="button"
              onClick={() => onSelectEdge(edge.id)}
              className={[
                "w-full text-left p-3 rounded-[var(--radius-md)] border transition-colors cursor-pointer",
                isSelected
                  ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)]"
                  : edge.isBridgePath
                    ? "bg-[var(--surface-bridge)] border-[var(--accent-bridge)]"
                    : "bg-[var(--surface-panel)] border-[var(--border-subtle)]",
              ].join(" ")}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PalAvatar
                    nameKo={fromSp.nameKo}
                    elements={fromSp.elements}
                    iconUrl={fromSp.iconUrl}
                    size="sm"
                  />
                  <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                    {fromSp.nameKo}
                  </span>
                  <span className="text-[12px] text-[var(--ink-muted)]">→</span>
                  <PalAvatar
                    nameKo={toSp.nameKo}
                    elements={toSp.elements}
                    iconUrl={toSp.iconUrl}
                    size="sm"
                  />
                  <span className="text-[13px] font-bold text-[var(--ink-primary)] truncate">
                    {toSp.nameKo}
                  </span>
                </div>
                <span className="shrink-0 font-mono tabular-nums text-[12px] text-[var(--accent-signal)]">
                  {edge.selectedPartnerId
                    ? `+ ${speciesById.get(edge.selectedPartnerId)?.nameKo ?? edge.selectedPartnerId}`
                    : `파트너 ${edge.partners.length}종`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
