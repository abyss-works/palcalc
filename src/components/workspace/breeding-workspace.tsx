"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AccordionSection,
  Button,
  ChevronIcon,
  CloseIcon,
  DataTable,
  FilterChip,
  GraphSkeleton,
  MetricChip,
  PalAvatar,
  PalToken,
  PassiveTierBadge,
  RefreshIcon,
  SegmentedControl,
  StatusIcon,
  Tabs,
  type DataTableColumn,
  type SegmentedOption,
  type TabItem,
} from "@/components/ui";
import type { PalSpecies, PassiveSkill } from "@/data/schema";
import type {
  BridgeHubCandidate,
  ChainedTargetInfo,
  IntegratedPlan,
  PalRecipeResult,
  TargetDagResult,
} from "@/engine/types";
import { useBreedingWorker } from "@/workers/use-breeding-worker";
import {
  LineageGraph,
  type GraphEdgeItem,
  type GraphNodeItem,
} from "./lineage-graph";
import { PalDetailModal } from "./pal-detail-overlay";
import { PalHoverCard, usePalHover } from "./pal-hover-card";
import { PalPicker } from "./pal-picker";
import { PassivePicker } from "./passive-picker";
import { PresetModal } from "./preset-modal";
import { SubRecipePanel, type SubRecipeEntry } from "./sub-recipe-panel";
import { getTargetSummary, isResultMatchingInputs } from "./workspace-state";
import {
  clearRecentCombinations,
  deleteCustomPreset,
  MAX_DESIRED_PASSIVES,
  recordRecentCombination,
  removeRecentCombination,
  saveCustomPreset,
  saveWorkspaceState,
  updateWorkspaceState,
  useCustomPresets,
  usePersistedWorkspace,
  useRecentCombinations,
  type DepthSlack,
  type MaxDepthOption,
  type RecentCombinationEntry,
} from "./workspace-storage";

type PlanTab = "min-steps" | "preserve-shortest" | "hub-ranking" | "single-route";
type PickerTarget = "origins" | "targets" | "excluded" | null;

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
  FILTERED_OUT: "제외됨",
  DEPTH_EXCEEDED: "단계 초과",
};

function buildPlanGraph(
  plan: IntegratedPlan,
  originIds: readonly string[],
  targetIds: readonly string[],
  chainedTargets: Readonly<Record<string, ChainedTargetInfo>>,
  speciesById: ReadonlyMap<string, PalSpecies>,
): { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] } {
  const originSet = new Set(originIds);
  const targetSet = new Set(targetIds);
  const bridgeSet = new Set(plan.bridgeIds);
  const nodeMap = new Map<string, { palId: string; depth: number; isSelfTarget?: boolean }>();
  const outCount = new Map<string, number>();

  for (const edge of plan.edges) {
    const fromKey = `${edge.from}@${edge.depthFrom}`;
    const toKey = `${edge.to}@${edge.depthTo}`;
    if (!nodeMap.has(fromKey)) {
      nodeMap.set(fromKey, { palId: edge.from, depth: edge.depthFrom });
    }
    if (!nodeMap.has(toKey)) {
      nodeMap.set(toKey, {
        palId: edge.to,
        depth: edge.depthTo,
        isSelfTarget: edge.from === edge.to,
      });
    }
    outCount.set(fromKey, (outCount.get(fromKey) ?? 0) + 1);
  }

  const nodes: GraphNodeItem[] = [];
  for (const [nodeKey, info] of nodeMap.entries()) {
    const { palId, depth, isSelfTarget } = info;
    const isOrigin = depth === 0 && originSet.has(palId);
    const isBridge = !isOrigin && bridgeSet.has(palId);
    const isTarget = !isOrigin && targetSet.has(palId);
    const chain = chainedTargets[palId];

    const role = isOrigin
      ? "origin"
      : isBridge
        ? "bridge"
        : isTarget
          ? "target"
          : "intermediate";

    let subtitle = "중간 팰";
    if (isOrigin) {
      subtitle = "출발 팰";
    } else if (isSelfTarget) {
      subtitle = "동종 교배 1단계";
    } else if (isBridge && isTarget) {
      subtitle = "목표 및 경유 팰";
    } else if (isBridge) {
      const branches = outCount.get(nodeKey) ?? 0;
      subtitle = `${branches}갈래 공통 분기`;
    } else if (isTarget && chain) {
      const viaName =
        speciesById.get(chain.viaTargetId)?.nameKo ?? chain.viaTargetId;
      subtitle = `${viaName} 경유 ${depth}단계`;
    } else if (isTarget) {
      subtitle = `${depth}단계 도달`;
    }

    nodes.push({
      id: nodeKey,
      palId,
      depth,
      role,
      subtitle,
      savingsBadge:
        isBridge && plan.savedSteps > 0 ? `-${plan.savedSteps}단계` : undefined,
    });
  }

  const edges: GraphEdgeItem[] = plan.edges.map((e) => ({
    id: `${e.from}@${e.depthFrom}->${e.to}@${e.depthTo}`,
    from: e.from,
    to: e.to,
    fromNodeId: `${e.from}@${e.depthFrom}`,
    toNodeId: `${e.to}@${e.depthTo}`,
    partners: e.partners,
    hasSpecial: e.hasSpecial,
    isBridgePath: bridgeSet.has(e.from) || bridgeSet.has(e.to),
  }));

  return { nodes, edges };
}

function buildSingleRouteGraph(
  route: TargetDagResult,
  chained: ChainedTargetInfo | undefined,
  speciesById: ReadonlyMap<string, PalSpecies>,
): { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] } {
  const isSelfRoute = route.originId === route.targetId;
  const depthOfPal = new Map<string, number>();
  for (const n of route.nodes) {
    if (!depthOfPal.has(n.palId) || n.depth < depthOfPal.get(n.palId)!) {
      depthOfPal.set(n.palId, n.depth);
    }
  }

  const nodes: GraphNodeItem[] = route.nodes.map((n) => {
    const isOrigin = n.depth === 0 && n.palId === route.originId;
    const isTarget =
      (isSelfRoute ? n.depth > 0 : true) && n.palId === route.targetId;
    const role = isOrigin
      ? "origin"
      : isTarget
        ? "target"
        : chained && n.palId === chained.viaTargetId
          ? "bridge"
          : "intermediate";
    const viaName = chained
      ? (speciesById.get(chained.viaTargetId)?.nameKo ?? chained.viaTargetId)
      : "";
    const subtitle =
      role === "origin"
        ? "출발 팰"
        : role === "bridge"
          ? "보유 경유 팰"
          : role === "target"
            ? isSelfRoute
              ? "동종 교배 1단계"
              : chained
                ? `${viaName} 경유 ${route.shortestDepth ?? n.depth}단계`
                : `최단 ${route.shortestDepth ?? n.depth}단계`
            : "중간 팰";
    return {
      id: `${n.palId}@${n.depth}`,
      palId: n.palId,
      depth: n.depth,
      role,
      subtitle,
    };
  });

  const edges: GraphEdgeItem[] = route.edges.map((e) => {
    const fromDepth = isSelfRoute && e.from === e.to ? 0 : (depthOfPal.get(e.from) ?? 0);
    const toDepth = isSelfRoute && e.from === e.to ? 1 : (depthOfPal.get(e.to) ?? 1);
    return {
      id: `${e.from}@${fromDepth}->${e.to}@${toDepth}`,
      from: e.from,
      to: e.to,
      fromNodeId: `${e.from}@${fromDepth}`,
      toNodeId: `${e.to}@${toDepth}`,
      partners: e.partners,
      hasSpecial: e.hasSpecial,
      isBridgePath: e.hasSpecial,
    };
  });

  return { nodes, edges };
}

export function BreedingWorkspace() {
  const {
    ready,
    species,
    passiveSkills,
    result,
    diagnostic,
    solve,
    getRecipes,
    clearResult,
    retryInit,
  } = useBreedingWorker();

  const persisted = usePersistedWorkspace();
  const recentHistory = useRecentCombinations();
  const customPresets = useCustomPresets();
  const {
    originIds,
    targetIds,
    excludedPalIds,
    desiredPassiveIds,
    depthSlack,
    maxDepth,
  } = persisted;

  const [activeTab, setActiveTab] = useState<PlanTab>("min-steps");
  const [selectedPlanIdx, setSelectedPlanIdx] = useState<number>(0);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedSingleTargetId, setSelectedSingleTargetId] =
    useState<string>("");
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [passivePickerOpen, setPassivePickerOpen] = useState(false);
  const [inspectedPalId, setInspectedPalId] = useState<string | null>(null);
  const [subRecipes, setSubRecipes] = useState<SubRecipeEntry[]>([]);
  const [recipesByPal, setRecipesByPal] = useState<
    Record<string, PalRecipeResult>
  >({});
  const [loadingRecipeIds, setLoadingRecipeIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const { hovered, showHover, hideHover } = usePalHover();

  const openDetailModal = useCallback(
    (palId: string) => {
      hideHover();
      setInspectedPalId(palId);
    },
    [hideHover],
  );

  const loadRecipeForPal = useCallback(
    async (palId: string) => {
      if (!ready) return;
      setLoadingRecipeIds((prev) => {
        const next = new Set(prev);
        next.add(palId);
        return next;
      });
      const res = await getRecipes({
        childId: palId,
        originIds,
        excludedPalIds,
        maxDepth: Number(maxDepth),
      });
      if (res) {
        setRecipesByPal((prev) => ({ ...prev, [palId]: res }));
      }
      setLoadingRecipeIds((prev) => {
        if (!prev.has(palId)) return prev;
        const next = new Set(prev);
        next.delete(palId);
        return next;
      });
    },
    [ready, getRecipes, originIds, excludedPalIds, maxDepth],
  );

  const addSubRecipe = useCallback(
    (palId: string, contextLabel: string) => {
      hideHover();
      setSubRecipes((prev) => {
        if (prev.some((item) => item.palId === palId)) {
          return prev;
        }
        return [...prev, { palId, contextLabel }];
      });
      void loadRecipeForPal(palId);
    },
    [hideHover, loadRecipeForPal],
  );

  const removeSubRecipe = useCallback((palId: string) => {
    setSubRecipes((prev) => prev.filter((item) => item.palId !== palId));
  }, []);

  useEffect(() => {
    if (!ready || subRecipes.length === 0) return;
    let cancelled = false;
    for (const entry of subRecipes) {
      void getRecipes({
        childId: entry.palId,
        originIds,
        excludedPalIds,
        maxDepth: Number(maxDepth),
      }).then((res) => {
        if (!cancelled && res) {
          setRecipesByPal((prev) => ({ ...prev, [entry.palId]: res }));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [ready, subRecipes, getRecipes, originIds, excludedPalIds, maxDepth]);

  const speciesById = useMemo(() => {
    const map = new Map<string, PalSpecies>();
    for (const sp of species) map.set(sp.id, sp);
    return map;
  }, [species]);

  const passiveById = useMemo(() => {
    const map = new Map<string, PassiveSkill>();
    for (const p of passiveSkills) map.set(p.id, p);
    return map;
  }, [passiveSkills]);

  const triggerSolve = useCallback(() => {
    if (!ready) return;
    if (originIds.length === 0 || targetIds.length === 0) {
      clearResult();
      return;
    }
    solve({
      originId: originIds[0]!,
      originIds,
      targetIds,
      constraints: {
        maxDepth: Number(maxDepth),
        depthSlack: Number(depthSlack),
        excludedPalIds,
      },
    });
  }, [
    ready,
    originIds,
    targetIds,
    maxDepth,
    depthSlack,
    excludedPalIds,
    solve,
    clearResult,
  ]);

  useEffect(() => {
    triggerSolve();
  }, [triggerSolve]);

  const activeResult = useMemo(
    () =>
      isResultMatchingInputs(result, originIds, targetIds) ? result : null,
    [result, originIds, targetIds],
  );

  const targetSummary = useMemo(
    () => getTargetSummary(targetIds, activeResult),
    [targetIds, activeResult],
  );

  const unreachableMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of activeResult?.unreachable ?? []) {
      map.set(u.targetId, u.reason);
    }
    return map;
  }, [activeResult]);

  const activeMinPlan =
    activeResult?.minStepsPlans[selectedPlanIdx] ??
    activeResult?.minStepsPlans[0] ??
    null;
  const preservePlan = activeResult?.preserveShortestPlan ?? null;

  useEffect(() => {
    if (!activeResult || activeResult.reachableTargetIds.length === 0) return;
    const best = activeResult.minStepsPlans[0];
    recordRecentCombination({
      originIds,
      targetIds,
      excludedPalIds,
      maxDepth,
      depthSlack,
      bestSteps: best ? best.totalSteps : null,
      savedSteps: best ? best.savedSteps : 0,
    });
  }, [activeResult, originIds, targetIds, excludedPalIds, maxDepth, depthSlack]);

  const effectiveSingleTarget = useMemo(() => {
    if (
      selectedSingleTargetId &&
      activeResult?.targetDags[selectedSingleTargetId]
    ) {
      return selectedSingleTargetId;
    }
    return activeResult?.reachableTargetIds[0] ?? targetIds[0] ?? "";
  }, [selectedSingleTargetId, activeResult, targetIds]);

  const activeGraph = useMemo(() => {
    if (!activeResult) return { nodes: [], edges: [] };
    if (activeTab === "min-steps" && activeMinPlan) {
      return buildPlanGraph(
        activeMinPlan,
        activeResult.originIds,
        activeResult.reachableTargetIds,
        activeResult.chainedTargets,
        speciesById,
      );
    }
    if (activeTab === "preserve-shortest" && preservePlan) {
      return buildPlanGraph(
        preservePlan,
        activeResult.originIds,
        activeResult.reachableTargetIds,
        activeResult.chainedTargets,
        speciesById,
      );
    }
    if (activeTab === "single-route" && effectiveSingleTarget) {
      const route = activeResult.targetDags[effectiveSingleTarget];
      if (route && route.reachable) {
        return buildSingleRouteGraph(
          route,
          activeResult.chainedTargets[effectiveSingleTarget],
          speciesById,
        );
      }
    }
    return { nodes: [], edges: [] };
  }, [
    activeResult,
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
        label: "최소 교배안",
        badge: activeMinPlan ? `${activeMinPlan.totalSteps}단계` : undefined,
      },
      {
        id: "preserve-shortest",
        label: "개별 최단안",
        badge: preservePlan ? `${preservePlan.totalSteps}단계` : undefined,
      },
      {
        id: "hub-ranking",
        label: "공통 중간 팰",
        badge: activeResult ? `${activeResult.bridgeHubs.length}종` : undefined,
      },
      {
        id: "single-route",
        label: "개별 경로",
      },
    ],
    [activeMinPlan, preservePlan, activeResult],
  );

  const hubColumns: readonly DataTableColumn<BridgeHubCandidate>[] = useMemo(
    () => [
      {
        key: "bridge",
        header: "중간 팰",
        render: (row) => {
          const sp = speciesById.get(row.bridgeId);
          return (
            <button
              type="button"
              onClick={() => openDetailModal(row.bridgeId)}
              onMouseEnter={(e) => {
                if (sp) showHover(sp, e.currentTarget.getBoundingClientRect(), true);
              }}
              onMouseLeave={hideHover}
              className="flex items-center gap-2 min-w-0 text-left hover:underline cursor-pointer"
            >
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
            </button>
          );
        },
      },
      {
        key: "coverage",
        header: "포함 목표",
        align: "right",
        mono: true,
        render: (row) =>
          `${row.coveredTargetIds.length}/${row.totalReachableTargets}`,
      },
      {
        key: "originDepth",
        header: "출발 단계",
        align: "right",
        mono: true,
        render: (row) => `${row.depthFromOrigin}단계`,
      },
      {
        key: "totalSteps",
        header: "총 단계",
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
    [speciesById, openDetailModal, showHover, hideHover],
  );

  const toggleOrigin = (palId: string) => {
    updateWorkspaceState((prev) => ({
      ...prev,
      originIds: prev.originIds.includes(palId)
        ? prev.originIds.filter((id) => id !== palId)
        : [...prev.originIds, palId],
    }));
    setSelectedEdgeId(null);
  };

  const toggleTarget = (palId: string) => {
    updateWorkspaceState((prev) => ({
      ...prev,
      targetIds: prev.targetIds.includes(palId)
        ? prev.targetIds.filter((id) => id !== palId)
        : [...prev.targetIds, palId],
    }));
  };

  const toggleExcluded = (palId: string) => {
    updateWorkspaceState((prev) => ({
      ...prev,
      excludedPalIds: prev.excludedPalIds.includes(palId)
        ? prev.excludedPalIds.filter((id) => id !== palId)
        : [...prev.excludedPalIds, palId],
    }));
  };

  const restoreCombination = (entry: RecentCombinationEntry) => {
    saveWorkspaceState({
      originIds: entry.originIds,
      targetIds: entry.targetIds,
      excludedPalIds: entry.excludedPalIds,
      desiredPassiveIds,
      maxDepth: entry.maxDepth,
      depthSlack: entry.depthSlack,
    });
    setSelectedPlanIdx(0);
    setSelectedEdgeId(null);
  };

  const formatPalNames = (ids: readonly string[]) => {
    const names = ids.map((id) => speciesById.get(id)?.nameKo ?? id);
    if (names.length <= 2) return names.join(", ");
    return `${names.slice(0, 2).join(", ")} 외 ${names.length - 2}종`;
  };

  const isCalculating =
    !ready ||
    (originIds.length > 0 &&
      targetIds.length > 0 &&
      diagnostic.status === "running");

  const railContent = (
    <div className="space-y-4">
      <AccordionSection
        title="출발 팰"
        countText={`${originIds.length}종`}
        defaultOpen
        actionLabel="+ 추가"
        onAction={() => {
          if (ready) setPickerTarget("origins");
        }}
      >
        <div className="space-y-1">
          {originIds.map((oid) => {
            const sp = speciesById.get(oid);
            return (
              <PalToken
                key={oid}
                dexNo={sp?.dexNo ?? "#???"}
                nameKo={sp?.nameKo ?? oid}
                elements={sp?.elements ?? ["neutral"]}
                iconUrl={sp?.iconUrl}
                combiRank={sp?.combiRank}
                roleVariant="origin"
                density="row"
                onSelect={() => openDetailModal(oid)}
                onMouseEnter={(e) => {
                  if (sp) showHover(sp, e.currentTarget.getBoundingClientRect(), true);
                }}
                onMouseLeave={hideHover}
                onRemove={() =>
                  updateWorkspaceState((prev) => ({
                    ...prev,
                    originIds: prev.originIds.filter((id) => id !== oid),
                  }))
                }
              />
            );
          })}
          {originIds.length === 0 && (
            <div className="pt-1">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setPickerTarget("origins")}
                disabled={!ready}
              >
                + 출발 팰 추가
              </Button>
            </div>
          )}
        </div>
      </AccordionSection>

      <AccordionSection
        title="목표 팰"
        countText={targetSummary.countText}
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
            const depth = activeResult?.individualShortestDepths[tid];
            const chain = activeResult?.chainedTargets[tid];
            const viaName = chain
              ? (speciesById.get(chain.viaTargetId)?.nameKo ?? chain.viaTargetId)
              : "";
            const rightLabel = reason
              ? (UNREACHABLE_LABELS[reason] ?? reason)
              : chain
                ? `${viaName} 경유 ${chain.totalDepth}단계`
                : depth !== undefined
                  ? `최단 ${depth}단계`
                  : "";
            return (
              <PalToken
                key={tid}
                dexNo={sp?.dexNo ?? "#???"}
                nameKo={sp?.nameKo ?? tid}
                elements={sp?.elements ?? ["neutral"]}
                iconUrl={sp?.iconUrl}
                density="row"
                roleVariant={reason ? "unreachable" : "target"}
                rightText={rightLabel}
                onSelect={() => openDetailModal(tid)}
                onMouseEnter={(e) => {
                  if (sp) showHover(sp, e.currentTarget.getBoundingClientRect(), true);
                }}
                onMouseLeave={hideHover}
                onRemove={() =>
                  updateWorkspaceState((prev) => ({
                    ...prev,
                    targetIds: prev.targetIds.filter((id) => id !== tid),
                  }))
                }
              />
            );
          })}
          <div className="pt-1 flex items-center gap-1.5">
            {targetIds.length === 0 && (
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => setPickerTarget("targets")}
                disabled={!ready}
              >
                + 목표 팰 추가
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              className={targetIds.length === 0 ? "flex-1" : "w-full"}
              onClick={() => setPresetModalOpen(true)}
              disabled={!ready}
            >
              목표 프리셋
            </Button>
          </div>
        </div>
      </AccordionSection>

      <AccordionSection
        title="전승 패시브"
        countText={`${desiredPassiveIds.length}/${MAX_DESIRED_PASSIVES}`}
        defaultOpen
        actionLabel="+ 선택"
        onAction={() => {
          if (ready) setPassivePickerOpen(true);
        }}
      >
        <div className="pt-1 space-y-2">
          {desiredPassiveIds.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {desiredPassiveIds.map((pid) => {
                const p = passiveById.get(pid);
                if (!p) return null;
                return (
                  <PassiveTierBadge
                    key={pid}
                    passive={p}
                    onRemove={() =>
                      updateWorkspaceState((prev) => ({
                        ...prev,
                        desiredPassiveIds: prev.desiredPassiveIds.filter(
                          (id) => id !== pid,
                        ),
                      }))
                    }
                  />
                );
              })}
            </div>
          ) : (
            <p className="text-[12px] text-[var(--ink-muted)]">
              출발 팰에서 이어갈 패시브를 최대 {MAX_DESIRED_PASSIVES}개 기록할 수 있습니다.
            </p>
          )}
        </div>
      </AccordionSection>

      <AccordionSection
        title="교배 조건"
        countText={`최대 ${maxDepth}단계`}
        defaultOpen
      >
        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
              최대 교배 단계
            </div>
            <SegmentedControl
              options={MAX_DEPTH_OPTIONS}
              value={maxDepth}
              onChange={(v) =>
                updateWorkspaceState((prev) => ({ ...prev, maxDepth: v }))
              }
              ariaLabel="최대 교배 단계"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
              대안 경로 여유
            </div>
            <SegmentedControl
              options={DEPTH_SLACK_OPTIONS}
              value={depthSlack}
              onChange={(v) =>
                updateWorkspaceState((prev) => ({ ...prev, depthSlack: v }))
              }
              ariaLabel="대안 경로 여유"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                제외할 팰 ({excludedPalIds.length})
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
                제외된 팰 없음
              </p>
            )}
          </div>
        </div>
      </AccordionSection>

      {recentHistory.length > 0 && (
        <AccordionSection
          title="최근 기록"
          countText={`${recentHistory.length}건`}
          defaultOpen={false}
          actionLabel="전체 삭제"
          onAction={clearRecentCombinations}
        >
          <div className="space-y-1 pt-1">
            {recentHistory.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--surface-raised)] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => restoreCombination(entry)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="text-[12px] font-medium text-[var(--ink-primary)] truncate">
                    {formatPalNames(entry.originIds)} → {formatPalNames(entry.targetIds)}
                  </div>
                  {entry.bestSteps !== null && (
                    <div className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                      {entry.savedSteps > 0
                        ? `${entry.bestSteps}단계 (-${entry.savedSteps})`
                        : `${entry.bestSteps}단계`}
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => removeRecentCombination(entry.id)}
                  aria-label="최근 기록 삭제"
                  className="p-1 rounded-[var(--radius-xs)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-panel)] cursor-pointer shrink-0"
                >
                  <CloseIcon size={12} />
                </button>
              </div>
            ))}
          </div>
        </AccordionSection>
      )}

      <Button
        variant="primary"
        size="md"
        className="w-full"
        data-testid="recalculate-btn"
        onClick={triggerSolve}
        disabled={!ready || originIds.length === 0 || targetIds.length === 0}
      >
        <span className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
          <RefreshIcon size={15} />
          <span>교배 경로 다시 계산</span>
        </span>
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--surface-base)] text-[var(--ink-primary)]">
      <header className="sticky top-0 z-30 h-16 border-b border-[var(--border-subtle)] bg-[var(--surface-base)]/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto h-full px-4 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-3 min-w-0">
            <h1 className="text-[18px] font-bold tracking-tight text-[var(--ink-primary)] whitespace-nowrap">
              PalCalc
            </h1>
            <span className="hidden sm:inline text-[13px] text-[var(--ink-muted)] truncate">
              팰월드 교배 계산기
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

      <div className="max-w-[1440px] mx-auto px-4 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
          {mobileRailOpen && (
            <aside className="lg:hidden p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
              {railContent}
            </aside>
          )}

          <aside className="hidden lg:block sticky top-[84px] p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
            {railContent}
          </aside>

          <main
            data-testid="lineage-workspace"
            className="min-w-0 space-y-4"
          >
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

            {!isCalculating && activeResult && activeResult.unreachable.length > 0 && (
              <div
                role="status"
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[12px] text-[var(--ink-secondary)]"
              >
                <StatusIcon status="warn" size={15} />
                <span>
                  {activeResult.unreachable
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

            <section className="rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] overflow-hidden">
              <div className="px-4 pt-3 pb-2 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <Tabs
                  items={planTabs}
                  activeId={activeTab}
                  onChange={(id) => {
                    setActiveTab(id);
                    setSelectedEdgeId(null);
                  }}
                  ariaLabel="교배 경로 보기 방식"
                />

                {activeResult && (
                  <div className="flex flex-wrap items-center gap-2">
                    <MetricChip
                      label="개별 교배 합"
                      value={`${activeResult.baselineIndividualSum}단계`}
                      tone="neutral"
                    />
                    {activeMinPlan && (
                      <MetricChip
                        label="최소 교배안"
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

              {activeTab === "min-steps" &&
                activeResult &&
                activeResult.minStepsPlans.length > 1 && (
                  <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--surface-base)] flex flex-wrap items-center gap-2">
                    <span className="text-[12px] text-[var(--ink-secondary)]">
                      다른 경로:
                    </span>
                    {activeResult.minStepsPlans.map((plan, idx) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlanIdx(idx);
                          setSelectedEdgeId(null);
                        }}
                        className={[
                          "px-2.5 py-1.5 rounded-[var(--radius-xs)] text-[13px] font-medium transition-colors cursor-pointer border",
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

              {activeTab === "single-route" && activeResult && (
                <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--surface-base)] flex flex-wrap items-center gap-2">
                  <span className="text-[12px] text-[var(--ink-secondary)]">
                    대상 목표 팰:
                  </span>
                  {activeResult.reachableTargetIds.map((tid) => {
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
                          "px-2.5 py-1.5 rounded-[var(--radius-xs)] text-[13px] font-medium transition-colors cursor-pointer border",
                          active
                            ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)]"
                            : "bg-[var(--surface-input)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                        ].join(" ")}
                      >
                        {sp?.nameKo ?? tid} ({activeResult.individualShortestDepths[tid]}단계)
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="p-4">
                {isCalculating ? (
                  <GraphSkeleton />
                ) : originIds.length === 0 && targetIds.length === 0 ? (
                  <div className="py-14 flex flex-col items-center justify-center gap-4 text-center">
                    <p className="text-[14px] text-[var(--ink-secondary)]">
                      출발 팰과 목표 팰을 선택하면 최적 교배 경로와 공통 중간 팰을 계산합니다.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <Button
                        variant="primary"
                        size="md"
                        data-testid="add-origin-btn"
                        onClick={() => setPickerTarget("origins")}
                        disabled={!ready}
                      >
                        출발 팰 선택
                      </Button>
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => setPickerTarget("targets")}
                        disabled={!ready}
                      >
                        목표 팰 선택
                      </Button>
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => setPresetModalOpen(true)}
                        disabled={!ready}
                      >
                        작업 프리셋 (목장 등)
                      </Button>
                    </div>
                    {recentHistory.length > 0 && (
                      <div className="w-full max-w-[520px] pt-4 border-t border-[var(--border-subtle)] text-left space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                            최근 계산한 조합
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={clearRecentCombinations}
                          >
                            전체 삭제
                          </Button>
                        </div>
                        <div className="space-y-1">
                          {recentHistory.slice(0, 5).map((entry) => (
                            <button
                              key={`empty-${entry.id}`}
                              type="button"
                              onClick={() => restoreCombination(entry)}
                              className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-base)] hover:bg-[var(--surface-raised)] border border-[var(--border-subtle)] text-left transition-colors cursor-pointer"
                            >
                              <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                                {formatPalNames(entry.originIds)} → {formatPalNames(entry.targetIds)}
                              </span>
                              {entry.bestSteps !== null && (
                                <span className="shrink-0 font-mono tabular-nums text-[12px] text-[var(--accent-bridge)]">
                                  {entry.savedSteps > 0
                                    ? `${entry.bestSteps}단계 (-${entry.savedSteps})`
                                    : `${entry.bestSteps}단계`}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : originIds.length === 0 ? (
                  <div className="py-14 flex flex-col items-center justify-center gap-3 text-center">
                    <p className="text-[14px] text-[var(--ink-secondary)]">
                      출발 팰을 1종 이상 선택하면 교배 경로를 계산합니다.
                    </p>
                    <Button
                      variant="primary"
                      size="md"
                      data-testid="add-origin-btn"
                      onClick={() => setPickerTarget("origins")}
                      disabled={!ready}
                    >
                      출발 팰 선택
                    </Button>
                  </div>
                ) : targetIds.length === 0 ? (
                  <div className="py-14 flex flex-col items-center justify-center gap-3 text-center">
                    <p className="text-[14px] text-[var(--ink-secondary)]">
                      목표 팰을 선택하면 교배 경로와 공통 중간 팰을 계산합니다.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => setPickerTarget("targets")}
                        disabled={!ready}
                      >
                        목표 팰 선택
                      </Button>
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => setPresetModalOpen(true)}
                        disabled={!ready}
                      >
                        작업 프리셋
                      </Button>
                    </div>
                  </div>
                ) : activeTab === "hub-ranking" ? (
                  activeResult && activeResult.bridgeHubs.length > 0 ? (
                    <DataTable<BridgeHubCandidate>
                      caption="공통 중간 팰 비교"
                      columns={hubColumns}
                      rows={activeResult.bridgeHubs.slice(0, 15)}
                      rowKey={(r) => r.bridgeId}
                      highlightedKey={activeResult.bridgeHubs[0]?.bridgeId}
                      emptyTitle="공통 중간 팰 후보가 없습니다."
                    />
                  ) : (
                    <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
                      현재 목표 조합에서 2종 이상을 묶어 단계를 줄이는 공통 중간 팰이 없습니다.
                    </div>
                  )
                ) : (
                  <LineageGraph
                    nodes={activeGraph.nodes}
                    edges={activeGraph.edges}
                    speciesById={speciesById}
                    selectedEdgeId={activeEdge?.id ?? null}
                    onSelectEdge={(id) => setSelectedEdgeId(id)}
                    onInspectPal={openDetailModal}
                    onHoverPal={(sp, rect) => showHover(sp, rect, true)}
                    onLeavePal={hideHover}
                    emptyMessage="현재 교배 조건으로 도달할 수 있는 경로가 없습니다."
                    emptyAction={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          updateWorkspaceState((prev) => ({
                            ...prev,
                            maxDepth: "5",
                            excludedPalIds: [],
                          }))
                        }
                      >
                        조건 완화하기
                      </Button>
                    }
                  />
                )}
              </div>
            </section>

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
                          ? "성별 지정(수+암)"
                          : opt.genderRule === "PARENT_A_FEMALE_PARENT_B_MALE"
                            ? "성별 지정(암+수)"
                            : opt.isSpecial
                              ? "특수 조합"
                              : sp
                                ? `교배력 ${sp.combiRank}`
                                : "";
                      const fromName =
                        speciesById.get(activeEdge.from)?.nameKo ??
                        activeEdge.from;
                      const toName =
                        speciesById.get(activeEdge.to)?.nameKo ?? activeEdge.to;
                      const isOriginPal = originIds.includes(opt.partnerId);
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
                          statusBadge={
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addSubRecipe(
                                    opt.partnerId,
                                    `${fromName} → ${toName} 파트너`,
                                  );
                                }}
                                className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-input)] hover:bg-[var(--accent-signal)] hover:text-[var(--ink-inverse)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--ink-primary)] transition-colors cursor-pointer"
                              >
                                만드는 법
                              </button>
                              {!isOriginPal && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleExcluded(opt.partnerId);
                                  }}
                                  className="px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
                                >
                                  제외
                                </button>
                              )}
                            </div>
                          }
                          onSelect={() => openDetailModal(opt.partnerId)}
                          onMouseEnter={(e) => {
                            if (sp) showHover(sp, e.currentTarget.getBoundingClientRect(), true);
                          }}
                          onMouseLeave={hideHover}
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

            <SubRecipePanel
              entries={subRecipes}
              recipesByPal={recipesByPal}
              loadingPalIds={loadingRecipeIds}
              speciesById={speciesById}
              originIds={originIds}
              targetIds={targetIds}
              onAddSubRecipe={addSubRecipe}
              onRemoveSubRecipe={removeSubRecipe}
              onClearAll={() => setSubRecipes([])}
              onAddTarget={(palId) => {
                if (!targetIds.includes(palId)) {
                  toggleTarget(palId);
                }
              }}
              onInspectPal={openDetailModal}
              onHoverPal={(sp, rect) => showHover(sp, rect, true)}
              onLeavePal={hideHover}
            />
          </main>
        </div>
      </div>

      {pickerTarget === "origins" && (
        <PalPicker
          title="출발 팰 선택"
          species={species}
          selectedIds={originIds}
          mode="multi"
          onSelect={toggleOrigin}
          onHoverPal={(sp, rect) => showHover(sp, rect, false)}
          onLeavePal={hideHover}
          onClose={() => {
            hideHover();
            setPickerTarget(null);
          }}
        />
      )}
      {pickerTarget === "targets" && (
        <PalPicker
          title="목표 팰 선택"
          species={species}
          selectedIds={targetIds}
          mode="multi"
          onSelect={toggleTarget}
          onHoverPal={(sp, rect) => showHover(sp, rect, false)}
          onLeavePal={hideHover}
          onClose={() => {
            hideHover();
            setPickerTarget(null);
          }}
        />
      )}
      {pickerTarget === "excluded" && (
        <PalPicker
          title="제외할 팰 선택"
          species={species}
          selectedIds={excludedPalIds}
          disabledIds={originIds}
          mode="multi"
          onSelect={toggleExcluded}
          onHoverPal={(sp, rect) => showHover(sp, rect, false)}
          onLeavePal={hideHover}
          onClose={() => {
            hideHover();
            setPickerTarget(null);
          }}
        />
      )}
      {presetModalOpen && (
        <PresetModal
          species={species}
          passiveById={passiveById}
          currentTargetIds={targetIds}
          currentPassiveIds={desiredPassiveIds}
          customPresets={customPresets}
          onApplyTargets={(nextTargets, nextPassives) => {
            updateWorkspaceState((prev) => ({
              ...prev,
              targetIds: nextTargets,
              desiredPassiveIds:
                nextPassives !== undefined ? nextPassives : prev.desiredPassiveIds,
            }));
          }}
          onSaveCustomPreset={(name) => {
            saveCustomPreset({
              name,
              targetIds,
              desiredPassiveIds,
            });
          }}
          onDeleteCustomPreset={deleteCustomPreset}
          onClose={() => setPresetModalOpen(false)}
        />
      )}
      {passivePickerOpen && (
        <PassivePicker
          passiveSkills={passiveSkills}
          selectedIds={desiredPassiveIds}
          onChange={(nextIds) =>
            updateWorkspaceState((prev) => ({
              ...prev,
              desiredPassiveIds: nextIds,
            }))
          }
          onClose={() => setPassivePickerOpen(false)}
        />
      )}
      {inspectedPalId && speciesById.get(inspectedPalId) && (
        <PalDetailModal
          pal={speciesById.get(inspectedPalId)!}
          passiveById={passiveById}
          isOrigin={originIds.includes(inspectedPalId)}
          isTarget={targetIds.includes(inspectedPalId)}
          isExcluded={excludedPalIds.includes(inspectedPalId)}
          canViewSingleRoute={Boolean(
            activeResult &&
              activeResult.reachableTargetIds.includes(inspectedPalId),
          )}
          onToggleOrigin={toggleOrigin}
          onToggleTarget={toggleTarget}
          onToggleExcluded={toggleExcluded}
          onViewSingleRoute={(palId) => {
            setSelectedSingleTargetId(palId);
            setActiveTab("single-route");
          }}
          onAddSubRecipe={(palId) => addSubRecipe(palId, "상세 정보에서 추가")}
          onClose={() => setInspectedPalId(null)}
        />
      )}
      {!inspectedPalId && !presetModalOpen && !passivePickerOpen && (
        <PalHoverCard state={hovered} passiveById={passiveById} />
      )}
    </div>
  );
}
