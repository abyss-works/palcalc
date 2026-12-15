"use client";

import { useEffect, useRef, useState } from "react";
import type { PalDetailEntry } from "@/data/schema";

type HabitatTimeFilter = "all" | "day" | "night";
type HabitatMapId = "main" | "tree";

export interface PalHabitatMapProps {
  detail: PalDetailEntry | null;
  hasTreeMap: boolean;
  loading?: boolean;
  loadFailed?: boolean;
  fitMode?: "modal" | "page";
}

function clampPan(x: number, y: number, z: number) {
  const maxOffset = Math.max(0, ((z - 1) / (2 * z)) * 100);
  return {
    x: Math.max(-maxOffset, Math.min(maxOffset, x)),
    y: Math.max(-maxOffset, Math.min(maxOffset, y)),
  };
}

export function PalHabitatMap({
  detail,
  hasTreeMap,
  loading = false,
  loadFailed = false,
  fitMode = "modal",
}: PalHabitatMapProps) {
  const [timeFilter, setTimeFilter] = useState<HabitatTimeFilter>("all");
  const [selectedMap, setSelectedMap] = useState<HabitatMapId | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const mapViewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    width: number;
    height: number;
  } | null>(null);

  const resetMapView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const adjustZoom = (nextZoom: number) => {
    const clamped = Math.max(1, Math.min(4, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
    setPan((prev) =>
      clamped <= 1 ? { x: 0, y: 0 } : clampPan(prev.x, prev.y, clamped),
    );
  };

  useEffect(() => {
    const el = mapViewportRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.3 : -0.3;
      setZoom((prevZoom) => {
        const nextZoom = Math.max(
          1,
          Math.min(4, Number((prevZoom + delta).toFixed(2))),
        );
        setPan((prevPan) =>
          nextZoom <= 1
            ? { x: 0, y: 0 }
            : clampPan(prevPan.x, prevPan.y, nextZoom),
        );
        return nextZoom;
      });
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [detail, loadFailed, loading]);

  const hasMainHabitat = Boolean(
    detail &&
      (detail.habitat.dayCells.length > 0 ||
        detail.habitat.nightCells.length > 0 ||
        detail.habitat.bossSpawns.some((b) => b.mapId === "main")),
  );
  const hasTreeHabitat = Boolean(
    detail &&
      hasTreeMap &&
      (detail.habitat.treeDayCells.length > 0 ||
        detail.habitat.treeNightCells.length > 0 ||
        detail.habitat.bossSpawns.some((b) => b.mapId === "tree")),
  );

  const activeMap: HabitatMapId =
    selectedMap ?? (!hasMainHabitat && hasTreeHabitat ? "tree" : "main");

  const mapDayCells = detail
    ? activeMap === "main"
      ? detail.habitat.dayCells
      : detail.habitat.treeDayCells
    : [];
  const mapNightCells = detail
    ? activeMap === "main"
      ? detail.habitat.nightCells
      : detail.habitat.treeNightCells
    : [];
  const mapBosses = detail
    ? detail.habitat.bossSpawns.filter((b) => b.mapId === activeMap)
    : [];

  const showDay = timeFilter === "all" || timeFilter === "day";
  const showNight = timeFilter === "all" || timeFilter === "night";
  const hasAnyHabitat = hasMainHabitat || hasTreeHabitat;
  const hasVisiblePoints =
    (showDay && mapDayCells.length > 0) ||
    (showNight && mapNightCells.length > 0) ||
    mapBosses.length > 0;

  const focusHabitat = () => {
    const pts: Array<[number, number]> = [];
    if (showDay) pts.push(...mapDayCells);
    if (showNight) pts.push(...mapNightCells);
    for (const b of mapBosses) pts.push([b.uPct, b.vPct]);
    if (pts.length === 0) return;
    let sumU = 0;
    let sumV = 0;
    for (const [u, v] of pts) {
      sumU += u;
      sumV += v;
    }
    const cx = sumU / pts.length;
    const cy = sumV / pts.length;
    const targetZoom = 2.25;
    setZoom(targetZoom);
    setPan(clampPan(50 - cx, 50 - cy, targetZoom));
  };

  const dayRadius = 1.55 / Math.sqrt(zoom);
  const nightRadius = 1.15 / Math.sqrt(zoom);
  const bossScale = 1 / Math.sqrt(zoom);

  const containerClass =
    fitMode === "modal"
      ? "flex flex-col gap-2.5 min-h-0 lg:h-full"
      : "flex flex-col gap-3";

  const viewportWrapperClass =
    fitMode === "modal"
      ? "flex-1 min-h-0 flex items-center justify-center"
      : "flex items-center justify-center";

  const viewportBoxClass =
    fitMode === "modal"
      ? "relative aspect-square w-full lg:w-auto lg:h-full max-w-full max-h-full rounded-[var(--radius-md)] overflow-hidden border border-[var(--border-strong)] bg-[#0A111D] touch-none select-none"
      : "relative aspect-square w-full max-w-[540px] mx-auto rounded-[var(--radius-md)] overflow-hidden border border-[var(--border-strong)] bg-[#0A111D] touch-none select-none";

  return (
    <div className={containerClass}>
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="text-[12px] font-semibold text-[var(--ink-secondary)]">
            포획 위치 및 서식지
          </div>
          {hasMainHabitat && hasTreeHabitat && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedMap("main");
                  resetMapView();
                }}
                className={[
                  "px-2 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-semibold cursor-pointer",
                  activeMap === "main"
                    ? "bg-[var(--accent-signal)] text-[var(--ink-inverse)]"
                    : "bg-[var(--surface-input)] text-[var(--ink-secondary)]",
                ].join(" ")}
              >
                본섬
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedMap("tree");
                  resetMapView();
                }}
                className={[
                  "px-2 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-semibold cursor-pointer",
                  activeMap === "tree"
                    ? "bg-[var(--accent-signal)] text-[var(--ink-inverse)]"
                    : "bg-[var(--surface-input)] text-[var(--ink-secondary)]",
                ].join(" ")}
              >
                세계수
              </button>
            </div>
          )}
        </div>

        {detail && !loadFailed && !loading && (
          <div className="flex items-center gap-1">
            {(
              [
                { id: "all", label: "전체" },
                { id: "day", label: `낮 (${mapDayCells.length})` },
                { id: "night", label: `밤 (${mapNightCells.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeFilter(opt.id)}
                className={[
                  "px-2 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-semibold transition-colors cursor-pointer border",
                  timeFilter === opt.id
                    ? "bg-[var(--surface-raised)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                    : "bg-[var(--surface-input)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading || (!detail && !loadFailed) ? (
        <div className="flex-1 min-h-[280px] rounded-[var(--radius-md)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] flex items-center justify-center text-[12px] text-[var(--ink-muted)]">
          서식지 정보를 불러오고 있습니다...
        </div>
      ) : loadFailed ? (
        <div className="flex-1 min-h-[280px] rounded-[var(--radius-md)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] flex items-center justify-center text-[12px] text-[var(--ink-muted)]">
          서식지 데이터를 불러오지 못했습니다.
        </div>
      ) : (
        <>
          <div className={viewportWrapperClass}>
            <div
              ref={mapViewportRef}
              className={[
                viewportBoxClass,
                zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default",
              ].join(" ")}
              onPointerDown={(e) => {
                if (zoom <= 1) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setIsDragging(true);
                dragRef.current = {
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                  origPanX: pan.x,
                  origPanY: pan.y,
                  width: rect.width,
                  height: rect.height,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const d = dragRef.current;
                if (!d || d.pointerId !== e.pointerId) return;
                const dxPct = ((e.clientX - d.startX) / d.width) * (100 / zoom);
                const dyPct = ((e.clientY - d.startY) / d.height) * (100 / zoom);
                setPan(clampPan(d.origPanX + dxPct, d.origPanY + dyPct, zoom));
              }}
              onPointerUp={(e) => {
                if (dragRef.current?.pointerId === e.pointerId) {
                  dragRef.current = null;
                  setIsDragging(false);
                }
              }}
              onPointerCancel={(e) => {
                if (dragRef.current?.pointerId === e.pointerId) {
                  dragRef.current = null;
                  setIsDragging(false);
                }
              }}
            >
              <div
                className={[
                  "w-full h-full origin-center",
                  isDragging
                    ? "transition-none"
                    : "transition-transform duration-150 ease-out",
                ].join(" ")}
                style={{
                  transform: `scale(${zoom}) translate(${pan.x}%, ${pan.y}%)`,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    activeMap === "tree"
                      ? "/assets/map/tree-map.webp"
                      : "/assets/map/world-map.webp"
                  }
                  alt={activeMap === "tree" ? "세계수 서식지 지도" : "팔파고스 월드맵"}
                  draggable={false}
                  className="w-full h-full object-cover select-none pointer-events-none"
                />

                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  {showDay &&
                    mapDayCells.map(([u, v], idx) => (
                      <circle
                        key={`d-${idx}`}
                        cx={u}
                        cy={v}
                        r={dayRadius}
                        fill="#F59E0B"
                        fillOpacity={0.62}
                      />
                    ))}
                  {showNight &&
                    mapNightCells.map(([u, v], idx) => (
                      <circle
                        key={`n-${idx}`}
                        cx={u}
                        cy={v}
                        r={nightRadius}
                        fill="#818CF8"
                        fillOpacity={0.7}
                      />
                    ))}
                  {mapBosses.map((boss, idx) => (
                    <g
                      key={`b-${idx}`}
                      transform={`translate(${boss.uPct}, ${boss.vPct}) scale(${bossScale})`}
                    >
                      <polygon
                        points="0,-2.6 2.6,0 0,2.6 -2.6,0"
                        fill="#EF4444"
                        stroke="#FEF08A"
                        strokeWidth="0.6"
                      />
                    </g>
                  ))}
                </svg>
              </div>

              <div
                className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 rounded-[var(--radius-sm)] bg-[#0E1726]/90 border border-[var(--border-strong)] p-1 backdrop-blur-sm"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {hasVisiblePoints && (
                  <button
                    type="button"
                    onClick={focusHabitat}
                    className="px-2 py-1 rounded-[var(--radius-xs)] text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                  >
                    서식지 확대
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => adjustZoom(zoom + 0.5)}
                  disabled={zoom >= 4}
                  aria-label="지도 확대"
                  className="w-6 h-6 inline-flex items-center justify-center rounded-[var(--radius-xs)] font-mono text-[13px] font-bold text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-40 cursor-pointer"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => adjustZoom(zoom - 0.5)}
                  disabled={zoom <= 1}
                  aria-label="지도 축소"
                  className="w-6 h-6 inline-flex items-center justify-center rounded-[var(--radius-xs)] font-mono text-[13px] font-bold text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-40 cursor-pointer"
                >
                  -
                </button>
                {zoom > 1 && (
                  <button
                    type="button"
                    onClick={resetMapView}
                    className="px-1.5 py-1 rounded-[var(--radius-xs)] font-mono text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                  >
                    1x
                  </button>
                )}
              </div>

              {!hasAnyHabitat && (
                <div className="absolute inset-0 bg-[#0A111D]/70 flex items-center justify-center p-4 text-center">
                  <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                    야생 서식지 정보가 없습니다. 교배 또는 특수 콘텐츠로 획득하는 팰입니다.
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  낮 서식지
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-400" />
                  밤 서식지
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rotate-45 bg-red-500 border border-yellow-200" />
                  필드 알파 보스
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {detail &&
                  detail.habitat.wildLevelMin !== null &&
                  detail.habitat.wildLevelMax !== null && (
                    <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-signal-tint)] border border-[var(--accent-signal)] font-mono tabular-nums text-[11px] font-semibold text-[var(--ink-primary)]">
                      야생 Lv.{detail.habitat.wildLevelMin}~
                      {detail.habitat.wildLevelMax}
                    </span>
                  )}
                {detail?.habitat.regions.map((region) => (
                  <span
                    key={region}
                    className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[11px] font-medium text-[var(--ink-primary)]"
                  >
                    {region}
                  </span>
                ))}
              </div>
            </div>

            {detail && detail.habitat.bossSpawns.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {detail.habitat.bossSpawns.map((boss, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] text-[11px]"
                  >
                    <span className="font-semibold text-red-300">
                      알파 보스 Lv.{boss.level}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                      ({boss.mapX}, {boss.mapY})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
