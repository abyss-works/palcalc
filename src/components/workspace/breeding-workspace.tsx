"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AccordionSection,
  Button,
  ChevronIcon,
  DataTable,
  FilterChip,
  GraphSkeleton,
  MetricChip,
  PalAvatar,
  PalSphereMark,
  PalToken,
  RefreshIcon,
  SegmentedControl,
  StatusIcon,
  Tabs,
  type DataTableColumn,
  type SegmentedOption,
  type TabItem,
} from "@/components/ui";
import type { PalSpecies } from "@/data/schema";
import type {
  BridgeHubCandidate,
  IntegratedPlan,
  TargetDagResult,
} from "@/engine/types";
import { useBreedingWorker } from "@/workers/use-breeding-worker";
import {
  LineageGraph,
  type GraphEdgeItem,
  type GraphNodeItem,
} from "./lineage-graph";
import { PalPicker } from "./pal-picker";

type DepthSlack = "0" | "1" | "2";
type MaxDepthOption = "2" | "3" | "4" | "5";
type PlanTab = "min-steps" | "preserve-shortest" | "hub-ranking" | "single-dag";
type PickerTarget = "origin" | "targets" | "excluded" | null;

const DEFAULT_ORIGIN = "SheepBall";
const DEFAULT_TARGETS = ["Anubis", "Umihebi", "KingBahamut"];

const DEPTH_SLACK_OPTIONS: readonly SegmentedOption<DepthSlack>[] = [
  { value: "0", label: "최단 +0" },
  { value: "1", label: "여유 +1" },
  { value: "2", label: "여유 +2" },
];

const MAX_DEPTH_OPTIONS: readonly SegmentedOption<MaxDepthOption>[] = [
  { value: "2", label: "2단계" },
  { value: "3", label: "3단계" },
  { value: "4", label: "4단계" },
  { value: "5", label: "5단계" },
];

const UNREACHABLE_LABELS: Record<string, string> = {
  SELF_BREED_ONLY: "동종 전용",
  FILTERED_OUT: "필터 제외",
  DEPTH_EXCEEDED: "깊이 초과",
};

function buildPlanGraph(
  plan: IntegratedPlan,
  originId: string,
  targetIds: readonly string[],
  speciesById: ReadonlyMap<string, PalSpecies>,
): { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] } {
  const targetSet = new Set(targetIds);
  const bridgeSet = new Set(plan.bridgeIds);
  const depthByPal = new Map<string, number>([[originId, 0]]);
  const outCount = new Map<string, number>();

  for (const edge of plan.edges) {
    if (!depthByPal.has(edge.from)) {
      depthByPal.set(edge.from, edge.depthFrom);
    }
    const prev = depthByPal.get(edge.to);
    if (prev === undefined || edge.depthTo < prev) {
      depthByPal.set(edge.to, edge.depthTo);
    }
    outCount.set(edge.from, (outCount.get(edge.from) ?? 0) + 1);
  }

  const nodes: GraphNodeItem[] = [];
  for (const [palId, depth] of depthByPal.entries()) {
    const sp = speciesById.get(palId);
    const isOrigin = palId === originId;
    const isBridge = !isOrigin && bridgeSet.has(palId);
    const isTarget = !isOrigin && targetSet.has(palId);

    const role = isOrigin
      ? "origin"
      : isBridge
        ? "bridge"
        : isTarget
          ? "target"
          : "intermediate";

    let subtitle = sp ? `Rank ${sp.combiRank}` : "";
    if (isOrigin) {
      subtitle = "출발 팰 (고정)";
    } else if (isBridge) {
      const branches = outCount.get(palId) ?? 0;
      subtitle = `공통 다리 · ${branches}갈래 분기`;
    } else if (isTarget) {
      subtitle = `목적지 · ${depth}단계 도달`;
    }

    nodes.push({
      palId,
      depth,
      role,
      subtitle,
      savingsBadge:
        isBridge && plan.savedSteps > 0 ? `-${plan.savedSteps}단계` : undefined,
    });
  }

  const edges: GraphEdgeItem[] = plan.edges.map((e) => ({
    id: `${e.from}->${e.to}`,
    from: e.from,
    to: e.to,
    partners: e.partners,
    hasSpecial: e.hasSpecial,
    isBridgePath: bridgeSet.has(e.from) || bridgeSet.has(e.to),
  }));

  return { nodes, edges };
}

function buildSingleDagGraph(
  dag: TargetDagResult,
  speciesById: ReadonlyMap<string, PalSpecies>,
): { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] } {
  const nodes: GraphNodeItem[] = dag.nodes.map((n) => {
    const sp = speciesById.get(n.palId);
    const role =
      n.palId === dag.originId
        ? "origin"
        : n.palId === dag.targetId
          ? "target"
          : "intermediate";
    const subtitle =
      role === "origin"
        ? "출발 팰"
        : role === "target"
          ? `목적지 · 최단 ${dag.shortestDepth ?? n.depth}단계`
          : sp
            ? `중간 팰 · Rank ${sp.combiRank}`
            : "중간 팰";
    return {
      palId: n.palId,
      depth: n.depth,
      role,
      subtitle,
    };
  });

  const edges: GraphEdgeItem[] = dag.edges.map((e) => ({
    id: `${e.from}->${e.to}`,
    from: e.from,
    to: e.to,
    partners: e.partners,
    hasSpecial: e.hasSpecial,
    isBridgePath: e.hasSpecial,
  }));

  return { nodes, edges };
}

export function BreedingWorkspace() {
  const { ready, species, result, diagnostic, solve, retryInit } =
    useBreedingWorker();

  const [originId, setOriginId] = useState<string>(DEFAULT_ORIGIN);
  const [targetIds, setTargetIds] = useState<string[]>(DEFAULT_TARGETS);
  const [excludedPalIds, setExcludedPalIds] = useState<string[]>([]);
  const [depthSlack, setDepthSlack] = useState<DepthSlack>("1");
  const [maxDepth, setMaxDepth] = useState<MaxDepthOption>("4");

  const [activeTab, setActiveTab] = useState<PlanTab>("min-steps");
  const [selectedPlanIdx, setSelectedPlanIdx] = useState<number>(0);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedSingleTargetId, setSelectedSingleTargetId] =
    useState<string>("");
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  const speciesById = useMemo(() => {
    const map = new Map<string, PalSpecies>();
    for (const sp of species) map.set(sp.id, sp);
    return map;
  }, [species]);

  const triggerSolve = useCallback(() => {
    if (!ready || !originId || targetIds.length === 0) return;
    solve({
      originId,
      targetIds,
      constraints: {
        maxDepth: Number(maxDepth),
        depthSlack: Number(depthSlack),
        excludedPalIds,
      },
    });
  }, [ready, originId, targetIds, maxDepth, depthSlack, excludedPalIds, solve]);

  useEffect(() => {
    triggerSolve();
  }, [triggerSolve]);

  const originSpecies = speciesById.get(originId);

  const unreachableMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of result?.unreachable ?? []) {
      map.set(u.targetId, u.reason);
    }
    return map;
  }, [result]);

  const activeMinPlan =
    result?.minStepsPlans[selectedPlanIdx] ?? result?.minStepsPlans[0] ?? null;
  const preservePlan = result?.preserveShortestPlan ?? null;

  const effectiveSingleTarget = useMemo(() => {
    if (
      selectedSingleTargetId &&
      result?.targetDags[selectedSingleTargetId]
    ) {
      return selectedSingleTargetId;
    }
    return result?.reachableTargetIds[0] ?? targetIds[0] ?? "";
  }, [selectedSingleTargetId, result, targetIds]);

  const activeGraph = useMemo(() => {
    if (!result) return { nodes: [], edges: [] };
    if (activeTab === "min-steps" && activeMinPlan) {
      return buildPlanGraph(
        activeMinPlan,
        result.originId,
        result.reachableTargetIds,
        speciesById,
      );
    }
    if (activeTab === "preserve-shortest" && preservePlan) {
      return buildPlanGraph(
        preservePlan,
        result.originId,
        result.reachableTargetIds,
        speciesById,
      );
    }
    if (activeTab === "single-dag" && effectiveSingleTarget) {
      const dag = result.targetDags[effectiveSingleTarget];
      if (dag && dag.reachable) {
        return buildSingleDagGraph(dag, speciesById);
      }
    }
    return { nodes: [], edges: [] };
  }, [
    result,
    activeTab,
    activeMinPlan,
    preservePlan,
    effectiveSingleTarget,
    speciesById,
  ]);

  const activeEdge = useMemo(() => {
    if (activeGraph.edges.length === 0) return null;
    if (selectedEdgeId) {
      const found = activeGraph.edges.find((e) => e.id === selectedEdgeId);
      if (found) return found;
    }
    return activeGraph.edges[0] ?? null;
  }, [activeGraph.edges, selectedEdgeId]);

  const planTabs: readonly TabItem<PlanTab>[] = useMemo(
    () => [
      {
        id: "min-steps",
        label: "총 교배 최소안",
        badge: activeMinPlan ? `${activeMinPlan.totalSteps}단계` : "-",
      },
      {
        id: "preserve-shortest",
        label: "개별 최단 보존안",
        badge: preservePlan ? `${preservePlan.totalSteps}단계` : "-",
      },
      {
        id: "hub-ranking",
        label: "공통 다리 허브",
        badge: result ? `${result.bridgeHubs.length}건` : "0건",
      },
      {
        id: "single-dag",
        label: "1:1 전체 경로",
        badge: "DAG",
      },
    ],
    [activeMinPlan, preservePlan, result],
  );

  const hubColumns: readonly DataTableColumn<BridgeHubCandidate>[] = useMemo(
    () => [
      {
        key: "bridge",
        header: "공통 다리 팰",
        render: (row) => {
          const sp = speciesById.get(row.bridgeId);
          return (
            <div className="flex items-center gap-2 min-w-0">
              <PalAvatar
                nameKo={sp?.nameKo ?? row.bridgeId}
                elements={sp?.elements ?? ["neutral"]}
                iconUrl={sp?.iconUrl}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                  {sp?.nameKo ?? row.bridgeId}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                  {sp?.dexNo ?? "#???"}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: "coverage",
        header: "커버 타겟",
        align: "right",
        mono: true,
        render: (row) =>
          `${row.coveredTargetIds.length}/${row.totalReachableTargets}`,
      },
      {
        key: "originDepth",
        header: "출발→다리",
        align: "right",
        mono: true,
        render: (row) => `${row.depthFromOrigin}단계`,
      },
      {
        key: "totalSteps",
        header: "통합 단계",
        align: "right",
        mono: true,
        render: (row) => `${row.totalPlanSteps}단계`,
      },
      {
        key: "saved",
        header: "절감",
        align: "right",
        mono: true,
        render: (row) => (
          <span
            className={
              row.savedSteps > 0
                ? "font-bold text-[var(--accent-bridge)]"
                : "text-[var(--ink-muted)]"
            }
          >
            {row.savedSteps > 0 ? `-${row.savedSteps}단계` : "0"}
          </span>
        ),
      },
    ],
    [speciesById],
  );

  const toggleTarget = (palId: string) => {
    setTargetIds((prev) =>
      prev.includes(palId)
        ? prev.filter((id) => id !== palId)
        : [...prev, palId],
    );
  };

  const toggleExcluded = (palId: string) => {
    setExcludedPalIds((prev) =>
      prev.includes(palId)
        ? prev.filter((id) => id !== palId)
        : [...prev, palId],
    );
  };

  const isCalculating = diagnostic.status === "running" || !ready;

  const railContent = (
    <div className="space-y-4">
      {/* 1. Origin A */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-bold text-[var(--ink-primary)]">
            출발 팰 (A)
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPickerTarget("origin")}
            disabled={!ready}
          >
            변경
          </Button>
        </div>
        {originSpecies ? (
          <PalToken
            dexNo={originSpecies.dexNo}
            nameKo={originSpecies.nameKo}
            elements={originSpecies.elements}
            iconUrl={originSpecies.iconUrl}
            combiRank={originSpecies.combiRank}
            roleVariant="origin"
            density="card"
            rightText={`R${originSpecies.combiRank}`}
            onSelect={() => setPickerTarget("origin")}
          />
        ) : (
          <div className="h-[54px] rounded-[var(--radius-sm)] bg-[var(--surface-input)] animate-pulse" />
        )}
      </section>

      {/* 2. Multi-Targets B1..Bn */}
      <AccordionSection
        title="목적지 팰 (B1..Bn)"
        countText={`${result?.reachableTargetIds.length ?? 0}/${targetIds.length}`}
        defaultOpen
        actionLabel="+ 추가"
        onAction={() => {
          if (ready) setPickerTarget("targets");
        }}
      >
        <div className="space-y-1">
          {targetIds.map((tid) => {
            const sp = speciesById.get(tid);
            const reason = unreachableMap.get(tid);
            const depth = result?.individualShortestDepths[tid];
            return (
              <PalToken
                key={tid}
                dexNo={sp?.dexNo ?? "#???"}
                nameKo={sp?.nameKo ?? tid}
                elements={sp?.elements ?? ["neutral"]}
                iconUrl={sp?.iconUrl}
                density="row"
                roleVariant={reason ? "unreachable" : "target"}
                rightText={
                  reason
                    ? UNREACHABLE_LABELS[reason] ?? reason
                    : depth !== undefined
                      ? `최단 ${depth}단계`
                      : "대기"
                }
                onSelect={() => {
                  if (!reason) {
                    setSelectedSingleTargetId(tid);
                    setActiveTab("single-dag");
                  }
                }}
                onRemove={() =>
                  setTargetIds((prev) => prev.filter((id) => id !== tid))
                }
              />
            );
          })}
          {targetIds.length === 0 && (
            <p className="py-3 text-[12px] text-[var(--ink-muted)] text-center">
              목적지 팰을 1종 이상 추가해 주세요.
            </p>
          )}
        </div>
      </AccordionSection>

      {/* 3. Practical Constraints */}
      <AccordionSection
        title="탐색 제약"
        countText={`최대 ${maxDepth}단계`}
        defaultOpen
      >
        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
              최대 교배 깊이
            </div>
            <SegmentedControl
              options={MAX_DEPTH_OPTIONS}
              value={maxDepth}
              onChange={(v) => setMaxDepth(v)}
              ariaLabel="최대 교배 깊이"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
              1:1 대안 경로 여유
            </div>
            <SegmentedControl
              options={DEPTH_SLACK_OPTIONS}
              value={depthSlack}
              onChange={(v) => setDepthSlack(v)}
              ariaLabel="대안 경로 깊이 여유"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                경로 제외 팰 ({excludedPalIds.length})
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPickerTarget("excluded")}
                disabled={!ready}
              >
                + 제외
              </Button>
            </div>
            {excludedPalIds.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {excludedPalIds.map((eid) => {
                  const sp = speciesById.get(eid);
                  return (
                    <FilterChip
                      key={eid}
                      label={sp?.nameKo ?? eid}
                      onRemove={() => toggleExcluded(eid)}
                    />
                  );
                })}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--ink-muted)]">
                제외된 중간·파트너 팰 없음
              </p>
            )}
          </div>
        </div>
      </AccordionSection>

      <Button
        variant="primary"
        size="md"
        className="w-full"
        data-testid="recalculate-btn"
        onClick={triggerSolve}
        disabled={!ready || targetIds.length === 0}
      >
        <span className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
          <RefreshIcon size={15} />
          <span>교배 트리 재계산</span>
        </span>
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--surface-base)] text-[var(--ink-primary)]">
      {/* Clean Public Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-subtle)] bg-[var(--surface-base)]/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto h-full px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <PalSphereMark size={20} />
            <h1 className="text-[16px] font-bold tracking-tight text-[var(--ink-primary)] whitespace-nowrap">
              PalCalc
            </h1>
            <span className="hidden sm:inline text-[13px] text-[var(--ink-muted)] truncate">
              팰월드 교배 트리 계산기
            </span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileRailOpen((o) => !o)}
          >
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span>조건 설정</span>
              <ChevronIcon size={14} direction={mobileRailOpen ? "up" : "down"} />
            </span>
          </Button>
        </div>
      </header>

      <div className="max-w-[1440px] mx-auto px-4 py-4">
        <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-4 items-start">
          {/* Mobile collapsible rail */}
          {mobileRailOpen && (
            <aside className="lg:hidden p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
              {railContent}
            </aside>
          )}

          {/* Desktop left control rail */}
          <aside className="hidden lg:block sticky top-[72px] p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
            {railContent}
          </aside>

          {/* Main Workspace */}
          <main
            data-testid="lineage-workspace"
            className="min-w-0 space-y-3"
          >
            {/* Inline UX Feedback: Loading / Error / Unreachable */}
            {isCalculating && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[13px] text-[var(--ink-secondary)]"
              >
                <span className="w-2 h-2 rounded-full bg-[var(--accent-signal)] animate-pulse shrink-0" />
                <span>
                  {!ready
                    ? "팰 데이터를 불러오고 있습니다..."
                    : "교배 경로를 계산하고 있습니다..."}
                </span>
              </div>
            )}

            {diagnostic.status === "error" && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[var(--radius-md)] bg-[var(--status-error-bg)] border border-[var(--status-error-border)]"
              >
                <div className="flex items-center gap-2 text-[13px] text-[var(--ink-primary)]">
                  <StatusIcon status="error" size={16} />
                  <span>
                    {diagnostic.error?.message ??
                      "교배 경로를 계산하는 중 문제가 발생했습니다."}
                  </span>
                </div>
                <Button variant="secondary" size="sm" onClick={retryInit}>
                  다시 시도
                </Button>
              </div>
            )}

            {!isCalculating && result && result.unreachable.length > 0 && (
              <div
                role="status"
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[12px] text-[var(--ink-secondary)]"
              >
                <StatusIcon status="warn" size={15} />
                <span>
                  {result.unreachable
                    .map((u) => {
                      const sp = speciesById.get(u.targetId);
                      const label = UNREACHABLE_LABELS[u.reason] ?? u.reason;
                      return `${sp?.nameKo ?? u.targetId}(${label})`;
                    })
                    .join(", ")}
                  {" "}항목은 현재 조건에서 교배 경로를 만들 수 없어 결과에서 제외되었습니다.
                </span>
              </div>
            )}

            {/* Pareto Tabs + Summary KPIs */}
            <section className="rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] overflow-hidden">
              <div className="px-4 pt-3 pb-2 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <Tabs
                  items={planTabs}
                  activeId={activeTab}
                  onChange={(id) => {
                    setActiveTab(id);
                    setSelectedEdgeId(null);
                  }}
                  ariaLabel="파레토 교배안 비교"
                />

                {result && (
                  <div className="flex flex-wrap items-center gap-2">
                    <MetricChip
                      label="개별 최단 합"
                      value={`${result.baselineIndividualSum}단계`}
                      tone="neutral"
                    />
                    {activeMinPlan && (
                      <MetricChip
                        label="통합 최적"
                        value={
                          activeMinPlan.savedSteps > 0
                            ? `${activeMinPlan.totalSteps}단계 (-${activeMinPlan.savedSteps})`
                            : `${activeMinPlan.totalSteps}단계`
                        }
                        tone="bridge"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Plan alternatives bar for min-steps */}
              {activeTab === "min-steps" &&
                result &&
                result.minStepsPlans.length > 1 && (
                  <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--surface-base)] flex flex-wrap items-center gap-2">
                    <span className="text-[12px] text-[var(--ink-secondary)]">
                      파레토 대안:
                    </span>
                    {result.minStepsPlans.map((plan, idx) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlanIdx(idx);
                          setSelectedEdgeId(null);
                        }}
                        className={[
                          "px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-medium transition-colors cursor-pointer border",
                          idx === selectedPlanIdx
                            ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                            : "bg-[var(--surface-input)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                        ].join(" ")}
                      >
                        {plan.label} ({plan.totalSteps}단계)
                      </button>
                    ))}
                  </div>
                )}

              {/* Target selector for 1:1 DAG tab */}
              {activeTab === "single-dag" && result && (
                <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--surface-base)] flex flex-wrap items-center gap-2">
                  <span className="text-[12px] text-[var(--ink-secondary)]">
                    대상 목적지:
                  </span>
                  {result.reachableTargetIds.map((tid) => {
                    const sp = speciesById.get(tid);
                    const active = tid === effectiveSingleTarget;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => {
                          setSelectedSingleTargetId(tid);
                          setSelectedEdgeId(null);
                        }}
                        className={[
                          "px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-medium transition-colors cursor-pointer border",
                          active
                            ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                            : "bg-[var(--surface-input)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                        ].join(" ")}
                      >
                        {sp?.nameKo ?? tid} (최단{" "}
                        {result.individualShortestDepths[tid]}단계)
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Graph or Hub Table Body */}
              <div className="p-4">
                {isCalculating ? (
                  <GraphSkeleton />
                ) : activeTab === "hub-ranking" ? (
                  result && result.bridgeHubs.length > 0 ? (
                    <DataTable<BridgeHubCandidate>
                      caption="공통 다리 허브 비교"
                      columns={hubColumns}
                      rows={result.bridgeHubs.slice(0, 15)}
                      rowKey={(r) => r.bridgeId}
                      highlightedKey={result.bridgeHubs[0]?.bridgeId}
                      emptyTitle="공통 다리 후보가 없습니다."
                    />
                  ) : (
                    <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
                      현재 목적지 조합에서 2종 이상을 묶어 절감하는 공통 다리 허브가 없습니다.
                    </div>
                  )
                ) : (
                  <LineageGraph
                    nodes={activeGraph.nodes}
                    edges={activeGraph.edges}
                    speciesById={speciesById}
                    selectedEdgeId={activeEdge?.id ?? null}
                    onSelectEdge={(id) => setSelectedEdgeId(id)}
                    emptyMessage={
                      targetIds.length === 0
                        ? "좌측에서 목적지 팰을 1종 이상 선택해 주세요."
                        : "현재 제약 조건으로 도달 가능한 교배 경로가 없습니다."
                    }
                  />
                )}
              </div>
            </section>

            {/* Bottom Edge Partner Candidate Drilldown (2-column compact borderless rows) */}
            {activeTab !== "hub-ranking" && activeEdge && (
              <section className="p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
                <AccordionSection
                  title={`선택 구간 파트너 후보 (${speciesById.get(activeEdge.from)?.nameKo ?? activeEdge.from} → ${speciesById.get(activeEdge.to)?.nameKo ?? activeEdge.to})`}
                  countText={`${activeEdge.partners.length}종`}
                  defaultOpen
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1 pt-1">
                    {activeEdge.partners.slice(0, 40).map((opt) => {
                      const sp = speciesById.get(opt.partnerId);
                      const genderLabel =
                        opt.genderRule === "PARENT_A_MALE_PARENT_B_FEMALE"
                          ? "성별지정(수+암)"
                          : opt.genderRule === "PARENT_A_FEMALE_PARENT_B_MALE"
                            ? "성별지정(암+수)"
                            : opt.isSpecial
                              ? "특수조합"
                              : `R${sp?.combiRank ?? "-"}`;
                      return (
                        <PalToken
                          key={`${opt.partnerId}-${opt.genderRule}`}
                          dexNo={sp?.dexNo ?? "#???"}
                          nameKo={sp?.nameKo ?? opt.partnerId}
                          elements={sp?.elements ?? ["neutral"]}
                          iconUrl={sp?.iconUrl}
                          density="row"
                          roleVariant={opt.isSpecial ? "bridge" : "partner"}
                          rightText={genderLabel}
                        />
                      );
                    })}
                  </div>
                  {activeEdge.partners.length > 40 && (
                    <p className="mt-2 text-[12px] text-[var(--ink-muted)]">
                      총 {activeEdge.partners.length}종 중 상위 40종을 표시 중입니다.
                    </p>
                  )}
                </AccordionSection>
              </section>
            )}
          </main>
        </div>
      </div>

      {/* Modal Pal Picker */}
      {pickerTarget === "origin" && (
        <PalPicker
          title="출발 팰 (A) 선택"
          species={species}
          selectedIds={[originId]}
          mode="single"
          onSelect={(id) => {
            setOriginId(id);
            setSelectedEdgeId(null);
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}
      {pickerTarget === "targets" && (
        <PalPicker
          title="목적지 팰 (B1..Bn) 추가·제거"
          species={species}
          selectedIds={targetIds}
          disabledIds={[originId]}
          mode="multi"
          onSelect={toggleTarget}
          onClose={() => setPickerTarget(null)}
        />
      )}
      {pickerTarget === "excluded" && (
        <PalPicker
          title="경로 제외 팰 선택"
          species={species}
          selectedIds={excludedPalIds}
          disabledIds={[originId]}
          mode="multi"
          onSelect={toggleExcluded}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
}
