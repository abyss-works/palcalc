"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  SearchInput,
  SegmentedControl,
  StatusIcon,
  Tabs,
  type DataTableColumn,
  type SegmentedOption,
  type TabItem,
} from "@/components/ui";
import type { GenderRule, PalSpecies, PassiveSkill } from "@/data/schema";
import type {
  AlternativeIntermediateOption,
  AlternativeIntermediatesResult,
  BridgeHubCandidate,
  ChainedTargetInfo,
  DirectBreedingPair,
  DirectRecipeResult,
  IntegratedPlan,
  PlanEdge,
  TargetRouteEdgeSummary,
  TargetRouteOption,
} from "@/engine/types";
import { useBreedingWorker } from "@/workers/use-breeding-worker";
import { BreedingChecklistPanel } from "./breeding-checklist-panel";
import { CommonAncestorPanel } from "./common-ancestor-panel";
import {
  LineageGraph,
  type GraphEdgeItem,
  type GraphNodeItem,
  type GraphPartnerLink,
} from "./lineage-graph";
import { PalDetailModal } from "./pal-detail-overlay";
import { PalHoverCard, usePalHover } from "./pal-hover-card";
import { PalPicker } from "./pal-picker";
import { PassivePicker } from "./passive-picker";
import { PresetModal } from "./preset-modal";
import { SingleRouteExplorer } from "./single-route-explorer";
import {
  getTargetSummary,
  isAncestorResultMatchingInputs,
  isResultMatchingInputs,
} from "./workspace-state";
import {
  buildCombinationKey,
  clearRecentCombinations,
  decodeWorkspaceShareQuery,
  deleteCustomPreset,
  encodeWorkspaceShareQuery,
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

type PlanTab =
  | "min-steps"
  | "preserve-shortest"
  | "hub-ranking"
  | "single-route"
  | "checklist";
type PickerTarget = "origins" | "targets" | "excluded" | "owned" | null;
type PartnerSortKey = "special-dex" | "recommended" | "rank-asc" | "rank-desc";

const PARTNER_SORT_OPTIONS: ReadonlyArray<{ id: PartnerSortKey; label: string }> = [
  { id: "special-dex", label: "특수 우선 도감순" },
  { id: "recommended", label: "보유 우선" },
  { id: "rank-asc", label: "교배력 낮은순" },
  { id: "rank-desc", label: "교배력 높은순" },
];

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

interface TributaryRecipe {
  parentA: string;
  parentB: string;
  isSpecial: boolean;
  genderRule: GenderRule;
}

interface RecipeDrillState {
  targetPalId: string;
  returnEdgeKey: string;
  contextLabel: string;
}

interface IntermediateOverride {
  newPalId: string;
  incomingEdges: readonly TargetRouteEdgeSummary[];
  outgoingEdges: readonly TargetRouteEdgeSummary[];
}

let altSwapSeqCounter = 0;

interface IntermediateSwapState {
  planId: string;
  originalNodeKey: string;
  currentPalId: string;
  parentIds: readonly string[];
  childIds: readonly string[];
  altCount: number;
}

function applyIntermediateOverrides(
  plan: IntegratedPlan,
  combinationId: string,
  overrides: Readonly<Record<string, IntermediateOverride>>,
  originIds: readonly string[],
  targetIds: readonly string[],
  baselineIndividualSum: number,
): {
  plan: IntegratedPlan;
  originalKeyByCurrentKey: Record<string, string>;
} {
  const prefix = `${combinationId}|${plan.id}|`;
  const activeOverrides = new Map<string, IntermediateOverride>();
  for (const [k, ov] of Object.entries(overrides)) {
    if (k.startsWith(prefix)) {
      activeOverrides.set(k.slice(prefix.length), ov);
    }
  }

  const originalKeyByCurrentKey: Record<string, string> = {};
  if (activeOverrides.size === 0) {
    return { plan, originalKeyByCurrentKey };
  }

  const nextEdges: PlanEdge[] = [];
  for (const edge of plan.edges) {
    const fromKey = `${edge.from}@${edge.depthFrom}`;
    const toKey = `${edge.to}@${edge.depthTo}`;
    const fromOv = activeOverrides.get(fromKey);
    const toOv = activeOverrides.get(toKey);

    if (fromOv && toOv) {
      nextEdges.push(edge);
      continue;
    }

    if (toOv) {
      const matched = toOv.incomingEdges.find((ie) => ie.from === edge.from);
      if (matched) {
        originalKeyByCurrentKey[`${toOv.newPalId}@${edge.depthTo}`] = toKey;
        nextEdges.push({
          from: edge.from,
          to: toOv.newPalId,
          depthFrom: edge.depthFrom,
          depthTo: edge.depthTo,
          partners: matched.partners,
          hasSpecial: matched.hasSpecial,
        });
        continue;
      }
    }

    if (fromOv) {
      const matched = fromOv.outgoingEdges.find((oe) => oe.to === edge.to);
      if (matched) {
        originalKeyByCurrentKey[`${fromOv.newPalId}@${edge.depthFrom}`] = fromKey;
        nextEdges.push({
          from: fromOv.newPalId,
          to: edge.to,
          depthFrom: edge.depthFrom,
          depthTo: edge.depthTo,
          partners: matched.partners,
          hasSpecial: matched.hasSpecial,
        });
        continue;
      }
    }

    nextEdges.push(edge);
  }

  const dedupedMap = new Map<string, PlanEdge>();
  for (const e of nextEdges) {
    const key = `${e.from}@${e.depthFrom}->${e.to}@${e.depthTo}`;
    if (!dedupedMap.has(key)) dedupedMap.set(key, e);
  }
  const dedupedEdges = Array.from(dedupedMap.values()).sort(
    (a, b) =>
      a.depthFrom - b.depthFrom ||
      a.from.localeCompare(b.from) ||
      a.to.localeCompare(b.to),
  );

  const originSet = new Set(originIds);
  const targetSet = new Set(targetIds);
  const outCount = new Map<string, number>();
  for (const e of dedupedEdges) {
    if (e.from === e.to) continue;
    outCount.set(e.from, (outCount.get(e.from) ?? 0) + 1);
  }
  const bridgeIds: string[] = [];
  for (const [node, deg] of outCount.entries()) {
    if (!originSet.has(node) && (deg >= 2 || (deg >= 1 && targetSet.has(node)))) {
      bridgeIds.push(node);
    }
  }

  const swappableNodeCounts: Record<string, number> = {
    ...(plan.swappableNodeCounts ?? {}),
  };
  for (const [currKey, origKey] of Object.entries(originalKeyByCurrentKey)) {
    const origCount = plan.swappableNodeCounts?.[origKey];
    if (origCount !== undefined) {
      delete swappableNodeCounts[origKey];
      swappableNodeCounts[currKey] = origCount;
    }
  }

  const totalSteps = dedupedEdges.length;
  return {
    plan: {
      ...plan,
      edges: dedupedEdges,
      totalSteps,
      savedSteps: Math.max(0, baselineIndividualSum - totalSteps),
      bridgeIds,
      swappableNodeCounts,
    },
    originalKeyByCurrentKey,
  };
}

function buildPlanGraph(
  plan: IntegratedPlan,
  originIds: readonly string[],
  targetIds: readonly string[],
  chainedTargets: Readonly<Record<string, ChainedTargetInfo>>,
  speciesById: ReadonlyMap<string, PalSpecies>,
  originalKeyByCurrentKey?: Readonly<Record<string, string>>,
): {
  nodes: GraphNodeItem[];
  edges: GraphEdgeItem[];
} {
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

    const swapCount = plan.swappableNodeCounts?.[nodeKey];
    const swapKey =
      swapCount && swapCount >= 2
        ? (originalKeyByCurrentKey?.[nodeKey] ?? nodeKey)
        : undefined;

    nodes.push({
      id: nodeKey,
      palId,
      depth,
      role,
      subtitle,
      savingsBadge:
        isBridge && plan.savedSteps > 0 ? `-${plan.savedSteps}단계` : undefined,
      swapKey,
      swapLabel:
        swapCount && swapCount >= 2 ? `경유 변경 ${swapCount}` : undefined,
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

function mergeTributaryBranches(
  base: { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] },
  originIds: readonly string[],
  selectedPartners: Readonly<Record<string, string>>,
  tributaryRecipes: Readonly<Record<string, TributaryRecipe>>,
  speciesById: ReadonlyMap<string, PalSpecies>,
): {
  nodes: GraphNodeItem[];
  edges: GraphEdgeItem[];
  partnerLinks: GraphPartnerLink[];
} {
  const originSet = new Set(originIds);
  const nodes: GraphNodeItem[] = [...base.nodes];
  const nodeDepthById = new Map<string, number>();
  for (const n of nodes) {
    nodeDepthById.set(n.id ?? n.palId, n.depth);
  }

  const edges: GraphEdgeItem[] = base.edges.map((e) => {
    const key = `${e.from}->${e.to}`;
    const chosen = selectedPartners[key];
    const validChosen =
      chosen && e.partners.some((p) => p.partnerId === chosen)
        ? chosen
        : undefined;
    return validChosen ? { ...e, selectedPartnerId: validChosen } : e;
  });

  const partnerLinks: GraphPartnerLink[] = [];

  const expandPartner = (
    partnerId: string,
    targetEdge: GraphEdgeItem,
    targetFromDepth: number,
    visited: Set<string>,
    level: number,
  ) => {
    if (level > 3 || visited.has(partnerId)) return;
    const recipe = tributaryRecipes[partnerId];
    if (!recipe) return;

    const nextVisited = new Set(visited);
    nextVisited.add(partnerId);

    const partnerName = speciesById.get(partnerId)?.nameKo ?? partnerId;
    const targetToName = speciesById.get(targetEdge.to)?.nameKo ?? targetEdge.to;

    const pNodeId = `trib:${targetEdge.id}:${partnerId}`;
    nodes.push({
      id: pNodeId,
      palId: partnerId,
      depth: targetFromDepth,
      role: "intermediate",
      depthLabelOverride: "파트너",
      subtitle: `${targetToName} 상대방 팰`,
    });
    nodeDepthById.set(pNodeId, targetFromDepth);

    partnerLinks.push({
      partnerNodeId: pNodeId,
      targetEdgeId: targetEdge.id,
    });

    const aDepth = targetFromDepth - 1;
    const aNodeId = `trib:${pNodeId}:A:${recipe.parentA}`;
    const aIsOrigin = originSet.has(recipe.parentA);
    nodes.push({
      id: aNodeId,
      palId: recipe.parentA,
      depth: aDepth,
      role: aIsOrigin ? "origin" : "intermediate",
      depthLabelOverride: aIsOrigin ? "출발" : "재료",
      subtitle: `${partnerName} 조합 재료`,
    });
    nodeDepthById.set(aNodeId, aDepth);

    const tEdge: GraphEdgeItem = {
      id: `${aNodeId}->${pNodeId}`,
      from: recipe.parentA,
      to: partnerId,
      fromNodeId: aNodeId,
      toNodeId: pNodeId,
      partners: [
        {
          partnerId: recipe.parentB,
          isSpecial: recipe.isSpecial,
          genderRule: recipe.genderRule,
        },
      ],
      selectedPartnerId: recipe.parentB,
      hasSpecial: recipe.isSpecial,
      isTributary: true,
    };
    edges.push(tEdge);

    if (tributaryRecipes[recipe.parentB]) {
      expandPartner(recipe.parentB, tEdge, aDepth, nextVisited, level + 1);
    }
    if (tributaryRecipes[recipe.parentA]) {
      expandParentNode(recipe.parentA, aNodeId, aDepth, nextVisited, level + 1);
    }
  };

  const expandParentNode = (
    childId: string,
    childNodeId: string,
    childDepth: number,
    visited: Set<string>,
    level: number,
  ) => {
    if (level > 3 || visited.has(childId)) return;
    const recipe = tributaryRecipes[childId];
    if (!recipe) return;

    const nextVisited = new Set(visited);
    nextVisited.add(childId);

    const childName = speciesById.get(childId)?.nameKo ?? childId;
    const aDepth = childDepth - 1;
    const aNodeId = `trib:${childNodeId}:A:${recipe.parentA}`;
    const aIsOrigin = originSet.has(recipe.parentA);
    nodes.push({
      id: aNodeId,
      palId: recipe.parentA,
      depth: aDepth,
      role: aIsOrigin ? "origin" : "intermediate",
      depthLabelOverride: aIsOrigin ? "출발" : "재료",
      subtitle: `${childName} 조합 재료`,
    });
    nodeDepthById.set(aNodeId, aDepth);

    const tEdge: GraphEdgeItem = {
      id: `${aNodeId}->${childNodeId}`,
      from: recipe.parentA,
      to: childId,
      fromNodeId: aNodeId,
      toNodeId: childNodeId,
      partners: [
        {
          partnerId: recipe.parentB,
          isSpecial: recipe.isSpecial,
          genderRule: recipe.genderRule,
        },
      ],
      selectedPartnerId: recipe.parentB,
      hasSpecial: recipe.isSpecial,
      isTributary: true,
    };
    edges.push(tEdge);

    if (tributaryRecipes[recipe.parentB]) {
      expandPartner(recipe.parentB, tEdge, aDepth, nextVisited, level + 1);
    }
    if (tributaryRecipes[recipe.parentA]) {
      expandParentNode(recipe.parentA, aNodeId, aDepth, nextVisited, level + 1);
    }
  };

  const initialEdges = [...edges];
  for (const edge of initialEdges) {
    if (!edge.selectedPartnerId) continue;
    const fromDepth = nodeDepthById.get(edge.fromNodeId ?? edge.from) ?? 0;
    expandPartner(edge.selectedPartnerId, edge, fromDepth, new Set(), 0);
  }

  return { nodes, edges, partnerLinks };
}

function buildLinearRouteGraph(
  route: TargetRouteOption,
  chained: ChainedTargetInfo | undefined,
  speciesById: ReadonlyMap<string, PalSpecies>,
): { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] } {
  const viaName = chained
    ? (speciesById.get(chained.viaTargetId)?.nameKo ?? chained.viaTargetId)
    : "";

  const nodes: GraphNodeItem[] = route.palIds.map((palId, idx) => {
    const isOrigin = idx === 0;
    const isTarget = idx === route.palIds.length - 1;
    const isBridge =
      !isOrigin && !isTarget && Boolean(chained && palId === chained.viaTargetId);
    const role = isOrigin
      ? "origin"
      : isTarget
        ? "target"
        : isBridge
          ? "bridge"
          : "intermediate";
    const subtitle = isOrigin
      ? "출발 팰"
      : isTarget
        ? route.isSelfBreed
          ? "동종 교배 1단계"
          : chained
            ? `${viaName} 경유 ${route.steps}단계`
            : `${route.steps}단계 도달`
        : isBridge
          ? "보유 경유 팰"
          : `${idx}단계 중간 팰`;

    return {
      id: `${palId}@${idx}`,
      palId,
      depth: idx,
      role,
      subtitle,
    };
  });

  const edges: GraphEdgeItem[] = route.edges.map((e, idx) => ({
    id: `${e.from}@${idx}->${e.to}@${idx + 1}`,
    from: e.from,
    to: e.to,
    fromNodeId: `${e.from}@${idx}`,
    toNodeId: `${e.to}@${idx + 1}`,
    partners: e.partners,
    hasSpecial: e.hasSpecial,
    isBridgePath: e.hasSpecial,
  }));

  return { nodes, edges };
}

export function BreedingWorkspace() {
  const {
    ready,
    species,
    passiveSkills,
    result,
    ancestorResult,
    ancestorLoading,
    targetRoutesResult,
    targetRoutesLoading,
    diagnostic,
    solve,
    findAncestors,
    clearAncestors,
    getTargetRoutes,
    clearTargetRoutes,
    getAlternativeIntermediates,
    getDirectRecipes,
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
    ownedPalIds,
    ownedPartnersOnly,
    desiredPassiveIds,
    depthSlack,
    maxDepth,
  } = persisted;

  const [activeTab, setActiveTab] = useState<PlanTab>("min-steps");
  const [selectedPlanIdx, setSelectedPlanIdx] = useState<number>(0);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedSingleTargetId, setSelectedSingleTargetId] =
    useState<string>("");
  const [singleRouteSteps, setSingleRouteSteps] = useState<number | null>(null);
  const [singleRouteId, setSingleRouteId] = useState<string | null>(null);
  const [singleRouteSearch, setSingleRouteSearch] = useState("");
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [passivePickerOpen, setPassivePickerOpen] = useState(false);
  const [inspectedPalId, setInspectedPalId] = useState<string | null>(null);
  const [partnerSort, setPartnerSort] = useState<PartnerSortKey>("special-dex");
  const [shareCopied, setShareCopied] = useState(false);
  const hydratedShareRef = useRef(false);
  const [selectedPartners, setSelectedPartners] = useState<
    Record<string, string>
  >({});
  const [tributaryRecipes, setTributaryRecipes] = useState<
    Record<string, TributaryRecipe>
  >({});
  const [recipeDrill, setRecipeDrill] = useState<RecipeDrillState | null>(null);
  const [directRecipeCache, setDirectRecipeCache] = useState<
    Record<string, DirectRecipeResult>
  >({});
  const [recipeSearchQuery, setRecipeSearchQuery] = useState("");
  const [recipeLimit, setRecipeLimit] = useState(24);
  const [intermediateOverrides, setIntermediateOverrides] = useState<
    Record<string, IntermediateOverride>
  >({});
  const [intermediateSwap, setIntermediateSwap] =
    useState<IntermediateSwapState | null>(null);
  const [altIntermediatesResult, setAltIntermediatesResult] =
    useState<AlternativeIntermediatesResult | null>(null);
  const [altIntermediatesLoading, setAltIntermediatesLoading] = useState(false);
  const [swapSearchQuery, setSwapSearchQuery] = useState("");
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const { hovered, showHover, hideHover } = usePalHover();

  const openDetailModal = useCallback(
    (palId: string) => {
      hideHover();
      setInspectedPalId(palId);
    },
    [hideHover],
  );

  const selectPartnerForEdge = useCallback(
    (edgeKey: string, partnerId: string) => {
      setSelectedPartners((prev) => {
        if (prev[edgeKey] === partnerId) {
          const next = { ...prev };
          delete next[edgeKey];
          return next;
        }
        return { ...prev, [edgeKey]: partnerId };
      });
    },
    [],
  );

  const openRecipeDrill = useCallback(
    (targetPalId: string, returnEdgeKey: string, contextLabel: string) => {
      hideHover();
      setRecipeSearchQuery("");
      setRecipeLimit(24);
      setRecipeDrill({ targetPalId, returnEdgeKey, contextLabel });
      if (!directRecipeCache[targetPalId] && ready) {
        void getDirectRecipes(targetPalId).then((res) => {
          if (res) {
            setDirectRecipeCache((prev) => ({ ...prev, [targetPalId]: res }));
          }
        });
      }
    },
    [hideHover, directRecipeCache, ready, getDirectRecipes],
  );

  const commitTributaryRecipe = useCallback(
    (pair: DirectBreedingPair) => {
      if (!recipeDrill) return;
      const { targetPalId, returnEdgeKey } = recipeDrill;
      setTributaryRecipes((prev) => ({
        ...prev,
        [targetPalId]: {
          parentA: pair.parentA,
          parentB: pair.parentB,
          isSpecial: pair.isSpecial,
          genderRule: pair.genderRule,
        },
      }));
      if (returnEdgeKey) {
        setSelectedPartners((prev) => ({
          ...prev,
          [returnEdgeKey]: targetPalId,
        }));
      }
      setRecipeDrill(null);
      setRecipeSearchQuery("");
    },
    [recipeDrill],
  );

  const removeTributaryRecipe = useCallback((palId: string) => {
    setTributaryRecipes((prev) => {
      if (!prev[palId]) return prev;
      const next = { ...prev };
      delete next[palId];
      return next;
    });
  }, []);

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

  const ownedSet = useMemo(() => new Set(ownedPalIds), [ownedPalIds]);

  const hasNegativeInnatePassive = useCallback(
    (sp: PalSpecies | undefined): boolean => {
      if (!sp || desiredPassiveIds.length === 0) return false;
      return sp.innatePassiveIds.some((pid) => {
        const p = passiveById.get(pid);
        return Boolean(p && p.rank < 0);
      });
    },
    [desiredPassiveIds.length, passiveById],
  );

  useEffect(() => {
    if (!ready || hydratedShareRef.current || typeof window === "undefined") return;
    hydratedShareRef.current = true;
    const validIds = new Set(species.map((s) => s.id));
    const patch = decodeWorkspaceShareQuery(window.location.search, validIds);
    if (patch) {
      updateWorkspaceState((prev) => ({
        ...prev,
        ...patch,
      }));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [ready, species]);

  const allowedPartnerIds = useMemo(() => {
    if (!ownedPartnersOnly || ownedPalIds.length === 0) return undefined;
    return Array.from(new Set([...ownedPalIds, ...originIds]));
  }, [ownedPartnersOnly, ownedPalIds, originIds]);

  const triggerSolve = useCallback(() => {
    if (!ready) return;
    if (targetIds.length === 0) {
      clearResult();
      clearAncestors();
      return;
    }
    if (originIds.length === 0) {
      clearResult();
      findAncestors({
        targetIds,
        ownedPalIds,
        constraints: {
          maxDepth: Number(maxDepth),
          depthSlack: Number(depthSlack),
          excludedPalIds,
          allowedPartnerIds,
        },
      });
      return;
    }
    clearAncestors();
    solve({
      originId: originIds[0]!,
      originIds,
      targetIds,
      constraints: {
        maxDepth: Number(maxDepth),
        depthSlack: Number(depthSlack),
        excludedPalIds,
        allowedPartnerIds,
      },
    });
  }, [
    ready,
    originIds,
    targetIds,
    ownedPalIds,
    maxDepth,
    depthSlack,
    excludedPalIds,
    allowedPartnerIds,
    solve,
    findAncestors,
    clearResult,
    clearAncestors,
  ]);

  useEffect(() => {
    triggerSolve();
  }, [triggerSolve]);

  const activeResult = useMemo(
    () =>
      isResultMatchingInputs(result, originIds, targetIds) ? result : null,
    [result, originIds, targetIds],
  );

  const activeAncestorResult = useMemo(
    () =>
      originIds.length === 0 &&
      isAncestorResultMatchingInputs(ancestorResult, targetIds)
        ? ancestorResult
        : null,
    [originIds.length, ancestorResult, targetIds],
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

  const currentCombinationId = useMemo(
    () =>
      buildCombinationKey({
        originIds,
        targetIds,
        excludedPalIds,
        maxDepth,
        depthSlack,
      }),
    [originIds, targetIds, excludedPalIds, maxDepth, depthSlack],
  );

  const rawActiveMinPlan =
    activeResult?.minStepsPlans[selectedPlanIdx] ??
    activeResult?.minStepsPlans[0] ??
    null;
  const rawPreservePlan = activeResult?.preserveShortestPlan ?? null;

  const effectiveMinPlanData = useMemo(() => {
    if (!rawActiveMinPlan || !activeResult) return null;
    return applyIntermediateOverrides(
      rawActiveMinPlan,
      currentCombinationId,
      intermediateOverrides,
      activeResult.originIds,
      activeResult.reachableTargetIds,
      activeResult.baselineIndividualSum,
    );
  }, [rawActiveMinPlan, activeResult, currentCombinationId, intermediateOverrides]);

  const effectivePreservePlanData = useMemo(() => {
    if (!rawPreservePlan || !activeResult) return null;
    return applyIntermediateOverrides(
      rawPreservePlan,
      currentCombinationId,
      intermediateOverrides,
      activeResult.originIds,
      activeResult.reachableTargetIds,
      activeResult.baselineIndividualSum,
    );
  }, [rawPreservePlan, activeResult, currentCombinationId, intermediateOverrides]);

  const activeMinPlan = effectiveMinPlanData?.plan ?? null;
  const preservePlan = effectivePreservePlanData?.plan ?? null;

  const openIntermediateSwap = useCallback(
    (planId: string, originalNodeKey: string) => {
      const planData =
        activeTab === "preserve-shortest"
          ? effectivePreservePlanData
          : effectiveMinPlanData;
      if (!planData || !ready) return;

      let currentNodeKey = originalNodeKey;
      for (const [currK, origK] of Object.entries(
        planData.originalKeyByCurrentKey,
      )) {
        if (origK === originalNodeKey) {
          currentNodeKey = currK;
          break;
        }
      }

      const currentPalId = currentNodeKey.split("@")[0] ?? "";
      const parentSet = new Set<string>();
      const childSet = new Set<string>();
      for (const e of planData.plan.edges) {
        if (`${e.to}@${e.depthTo}` === currentNodeKey) parentSet.add(e.from);
        if (`${e.from}@${e.depthFrom}` === currentNodeKey) childSet.add(e.to);
      }
      const parentIds = Array.from(parentSet);
      const childIds = Array.from(childSet);
      if (parentIds.length === 0 || childIds.length === 0) return;

      const altCount = planData.plan.swappableNodeCounts?.[currentNodeKey] ?? 2;
      hideHover();
      setRecipeDrill(null);
      setSwapSearchQuery("");
      setIntermediateSwap({
        planId,
        originalNodeKey,
        currentPalId,
        parentIds,
        childIds,
        altCount,
      });
      setAltIntermediatesLoading(true);
      setAltIntermediatesResult(null);

      const reqId = ++altSwapSeqCounter;
      void getAlternativeIntermediates({
        parentIds,
        childIds,
        currentPalId,
        constraints: {
          maxDepth: Number(maxDepth),
          depthSlack: Number(depthSlack),
          excludedPalIds,
          allowedPartnerIds,
        },
        ownedPalIds,
      }).then((res) => {
        if (altSwapSeqCounter !== reqId) return;
        setAltIntermediatesResult(res);
        setAltIntermediatesLoading(false);
      });
    },
    [
      activeTab,
      effectiveMinPlanData,
      effectivePreservePlanData,
      ready,
      hideHover,
      getAlternativeIntermediates,
      maxDepth,
      depthSlack,
      excludedPalIds,
      allowedPartnerIds,
      ownedPalIds,
    ],
  );

  const commitIntermediateSwap = useCallback(
    (option: AlternativeIntermediateOption) => {
      if (!intermediateSwap) return;
      const { planId, originalNodeKey, childIds } = intermediateSwap;
      const origPalId = originalNodeKey.split("@")[0] ?? "";
      const origDepth = Number(originalNodeKey.split("@")[1] ?? "1");
      const storeKey = `${currentCombinationId}|${planId}|${originalNodeKey}`;

      setIntermediateOverrides((prev) => {
        if (option.palId === origPalId) {
          if (!prev[storeKey]) return prev;
          const next = { ...prev };
          delete next[storeKey];
          return next;
        }
        return {
          ...prev,
          [storeKey]: {
            newPalId: option.palId,
            incomingEdges: option.incomingEdges,
            outgoingEdges: option.outgoingEdges,
          },
        };
      });

      setIntermediateSwap(null);
      setSwapSearchQuery("");
      if (childIds[0]) {
        setSelectedEdgeId(
          `${option.palId}@${origDepth}->${childIds[0]}@${origDepth + 1}`,
        );
      } else {
        setSelectedEdgeId(null);
      }
    },
    [intermediateSwap, currentCombinationId],
  );

  const resetIntermediateSwap = useCallback(() => {
    if (!intermediateSwap) return;
    const storeKey = `${currentCombinationId}|${intermediateSwap.planId}|${intermediateSwap.originalNodeKey}`;
    setIntermediateOverrides((prev) => {
      if (!prev[storeKey]) return prev;
      const next = { ...prev };
      delete next[storeKey];
      return next;
    });
    setIntermediateSwap(null);
    setSwapSearchQuery("");
    setSelectedEdgeId(null);
  }, [intermediateSwap, currentCombinationId]);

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

  const singleRouteFilterPalIds = useMemo(() => {
    const q = singleRouteSearch.trim().toLowerCase();
    if (!q) return undefined;
    const matched = species
      .filter(
        (sp) =>
          sp.nameKo.toLowerCase().includes(q) ||
          sp.nameEn.toLowerCase().includes(q) ||
          sp.dexNo.toLowerCase().includes(q),
      )
      .map((sp) => sp.id);
    return matched.length > 0 ? matched : ["__NO_MATCH__"];
  }, [singleRouteSearch, species]);

  const chainedPrefixForSingleTarget = useMemo(() => {
    if (!activeResult || !effectiveSingleTarget) return undefined;
    const chain = activeResult.chainedTargets[effectiveSingleTarget];
    if (!chain) return undefined;
    const viaDag = activeResult.targetDags[chain.viaTargetId];
    return viaDag?.samplePaths[0];
  }, [activeResult, effectiveSingleTarget]);

  useEffect(() => {
    if (
      !ready ||
      activeTab !== "single-route" ||
      originIds.length === 0 ||
      !effectiveSingleTarget
    ) {
      clearTargetRoutes();
      return;
    }
    const chain = activeResult?.chainedTargets[effectiveSingleTarget];
    getTargetRoutes({
      originIds,
      targetId: effectiveSingleTarget,
      constraints: {
        maxDepth: Number(maxDepth),
        depthSlack: Number(depthSlack),
        excludedPalIds,
        allowedPartnerIds,
      },
      ownedPalIds,
      filterPalIds: singleRouteFilterPalIds,
      chainedViaTargetId: chain?.viaTargetId,
      chainedPrefixPath: chainedPrefixForSingleTarget,
      limitPerDepth: 80,
    });
  }, [
    ready,
    activeTab,
    originIds,
    effectiveSingleTarget,
    maxDepth,
    depthSlack,
    excludedPalIds,
    allowedPartnerIds,
    ownedPalIds,
    singleRouteFilterPalIds,
    activeResult,
    chainedPrefixForSingleTarget,
    getTargetRoutes,
    clearTargetRoutes,
  ]);

  const activeTargetRoutes = useMemo(() => {
    if (!targetRoutesResult || !effectiveSingleTarget) return null;
    if (targetRoutesResult.targetId !== effectiveSingleTarget) return null;
    if (
      targetRoutesResult.originIds.length !== originIds.length ||
      targetRoutesResult.originIds.some((id, idx) => originIds[idx] !== id)
    ) {
      return null;
    }
    return targetRoutesResult;
  }, [targetRoutesResult, effectiveSingleTarget, originIds]);

  const activeRouteBucket = useMemo(() => {
    if (!activeTargetRoutes || activeTargetRoutes.buckets.length === 0) {
      return null;
    }
    if (singleRouteSteps !== null) {
      const found = activeTargetRoutes.buckets.find(
        (b) => b.steps === singleRouteSteps,
      );
      if (found) return found;
    }
    return activeTargetRoutes.buckets[0] ?? null;
  }, [activeTargetRoutes, singleRouteSteps]);

  const selectedSingleRoute = useMemo(() => {
    if (!activeRouteBucket || activeRouteBucket.routes.length === 0) {
      return null;
    }
    if (singleRouteId) {
      const found = activeRouteBucket.routes.find(
        (r) => r.id === singleRouteId,
      );
      if (found) return found;
    }
    return activeRouteBucket.routes[0] ?? null;
  }, [activeRouteBucket, singleRouteId]);

  const activeGraph = useMemo(() => {
    if (!activeResult) {
      return { nodes: [], edges: [], partnerLinks: [] as GraphPartnerLink[] };
    }
    let base: { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] } = {
      nodes: [],
      edges: [],
    };
    if (activeTab === "min-steps" && effectiveMinPlanData) {
      base = buildPlanGraph(
        effectiveMinPlanData.plan,
        activeResult.originIds,
        activeResult.reachableTargetIds,
        activeResult.chainedTargets,
        speciesById,
        effectiveMinPlanData.originalKeyByCurrentKey,
      );
    } else if (activeTab === "preserve-shortest" && effectivePreservePlanData) {
      base = buildPlanGraph(
        effectivePreservePlanData.plan,
        activeResult.originIds,
        activeResult.reachableTargetIds,
        activeResult.chainedTargets,
        speciesById,
        effectivePreservePlanData.originalKeyByCurrentKey,
      );
    } else if (activeTab === "single-route" && selectedSingleRoute) {
      base = buildLinearRouteGraph(
        selectedSingleRoute,
        activeResult.chainedTargets[effectiveSingleTarget],
        speciesById,
      );
    }
    if (base.nodes.length === 0) {
      return { nodes: [], edges: [], partnerLinks: [] as GraphPartnerLink[] };
    }
    return mergeTributaryBranches(
      base,
      activeResult.originIds,
      selectedPartners,
      tributaryRecipes,
      speciesById,
    );
  }, [
    activeResult,
    activeTab,
    effectiveMinPlanData,
    effectivePreservePlanData,
    selectedSingleRoute,
    effectiveSingleTarget,
    selectedPartners,
    tributaryRecipes,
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
      {
        id: "checklist",
        label: "교배 순서표",
        badge: activeMinPlan ? `${activeMinPlan.totalSteps}건` : undefined,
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

  const toggleOwned = (palId: string) => {
    updateWorkspaceState((prev) => ({
      ...prev,
      ownedPalIds: prev.ownedPalIds.includes(palId)
        ? prev.ownedPalIds.filter((id) => id !== palId)
        : [...prev.ownedPalIds, palId],
    }));
  };

  const clearTargets = useCallback(() => {
    updateWorkspaceState((prev) => ({ ...prev, targetIds: [] }));
    setSelectedPlanIdx(0);
    setSelectedEdgeId(null);
    setRecipeDrill(null);
    setIntermediateSwap(null);
    setSingleRouteSteps(null);
    setSingleRouteId(null);
    setSelectedSingleTargetId("");
  }, []);

  const clearOrigins = useCallback(() => {
    updateWorkspaceState((prev) => ({ ...prev, originIds: [] }));
    setSelectedPlanIdx(0);
    setSelectedEdgeId(null);
    setRecipeDrill(null);
    setIntermediateSwap(null);
    setSingleRouteSteps(null);
    setSingleRouteId(null);
  }, []);

  const applyOrigins = (nextOriginIds: readonly string[]) => {
    updateWorkspaceState((prev) => ({
      ...prev,
      originIds: [...nextOriginIds],
      excludedPalIds: prev.excludedPalIds.filter(
        (id) => !nextOriginIds.includes(id),
      ),
    }));
    setSelectedPlanIdx(0);
    setSelectedEdgeId(null);
    setActiveTab("min-steps");
  };

  const handleCopyShareLink = () => {
    if (typeof window === "undefined") return;
    const qs = encodeWorkspaceShareQuery({
      originIds,
      targetIds,
      excludedPalIds,
      maxDepth,
      depthSlack,
    });
    const url = `${window.location.origin}/${qs}`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(() => {
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2000);
      });
    }
  };

  const restoreCombination = (entry: RecentCombinationEntry) => {
    saveWorkspaceState({
      originIds: entry.originIds,
      targetIds: entry.targetIds,
      excludedPalIds: entry.excludedPalIds,
      ownedPalIds,
      ownedPartnersOnly,
      desiredPassiveIds,
      maxDepth: entry.maxDepth,
      depthSlack: entry.depthSlack,
    });
    setSelectedPlanIdx(0);
    setSelectedEdgeId(null);
    setRecipeDrill(null);
    setIntermediateSwap(null);
    setSingleRouteSteps(null);
    setSingleRouteId(null);
    setSelectedSingleTargetId("");
  };

  const formatCompactPalLabel = useCallback(
    (ids: readonly string[]) => {
      if (ids.length === 0) return "";
      const first = speciesById.get(ids[0]!)?.nameKo ?? ids[0]!;
      return ids.length === 1 ? first : `${first} 외 ${ids.length - 1}종`;
    },
    [speciesById],
  );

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
        secondaryActionLabel={originIds.length > 0 ? "초기화" : undefined}
        onSecondaryAction={clearOrigins}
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
          {originIds.length > 0 && targetIds.length > 0 && (
            <div className="pt-1">
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={clearOrigins}
              >
                출발 비우고 공통 조상 역탐색
              </Button>
            </div>
          )}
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
        secondaryActionLabel={targetIds.length > 0 ? "초기화" : undefined}
        onSecondaryAction={clearTargets}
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
              className="flex-1"
              onClick={() => setPresetModalOpen(true)}
              disabled={!ready}
            >
              목표 프리셋
            </Button>
            {targetIds.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearTargets}
                disabled={!ready}
              >
                목표 초기화
              </Button>
            )}
          </div>
        </div>
      </AccordionSection>

      <AccordionSection
        title="전승 패시브"
        countText={
          desiredPassiveIds.length > 0
            ? `${desiredPassiveIds.length}/${MAX_DESIRED_PASSIVES}`
            : "미설정"
        }
        defaultOpen={false}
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
        title="보유 팰"
        countText={
          ownedPalIds.length > 0
            ? ownedPartnersOnly
              ? `${ownedPalIds.length}종 전용`
              : `${ownedPalIds.length}종`
            : "없음"
        }
        defaultOpen={false}
        actionLabel="+ 추가"
        onAction={() => {
          if (ready) setPickerTarget("owned");
        }}
      >
        <div className="pt-1 space-y-2">
          {ownedPalIds.length > 0 ? (
            <>
              <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-input)] border border-[var(--border-subtle)] cursor-pointer">
                <span className="text-[12px] font-medium text-[var(--ink-primary)]">
                  보유 팰만 파트너로 사용
                </span>
                <input
                  type="checkbox"
                  checked={ownedPartnersOnly}
                  onChange={(e) =>
                    updateWorkspaceState((prev) => ({
                      ...prev,
                      ownedPartnersOnly: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[var(--accent-bridge)] cursor-pointer"
                />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ownedPalIds.map((oid) => {
                  const sp = speciesById.get(oid);
                  return (
                    <FilterChip
                      key={oid}
                      label={sp?.nameKo ?? oid}
                      onRemove={() => toggleOwned(oid)}
                    />
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-[12px] text-[var(--ink-muted)]">
              보유 중인 팰을 등록하면 파트너 후보에서 우선 표시하거나 보유 팰만으로 경로를 찾을 수 있습니다.
            </p>
          )}
        </div>
      </AccordionSection>

      <AccordionSection
        title="세부 조건"
        countText={
          excludedPalIds.length > 0
            ? `최대 ${maxDepth}단계 / 제외 ${excludedPalIds.length}`
            : `최대 ${maxDepth}단계 / 여유 +${depthSlack}`
        }
        defaultOpen={false}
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
    <div className="flex-1 bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <h1 className="sr-only">팰월드 교배 계산기</h1>

      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-4 sm:py-5">
        {recentHistory.length > 0 && (
          <nav
            aria-label="최근 검색 조합"
            data-testid="recent-combinations-bar"
            className="mb-3 flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]"
          >
            <span className="shrink-0 text-[11px] font-semibold text-[var(--ink-muted)]">
              최근
            </span>
            <div className="flex-1 min-w-0 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar">
              {recentHistory.map((entry) => {
                const originLabel = formatCompactPalLabel(entry.originIds);
                const targetLabel = formatCompactPalLabel(entry.targetIds);
                const firstTargetSp = speciesById.get(entry.targetIds[0] ?? "");
                const isActive = entry.id === currentCombinationId;

                return (
                  <div
                    key={entry.id}
                    className={[
                      "shrink-0 inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-[var(--radius-sm)] border transition-colors",
                      isActive
                        ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)]"
                        : "bg-[var(--surface-base)] border-[var(--border-subtle)] hover:bg-[var(--surface-raised)] hover:border-[var(--border-strong)]",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      onClick={() => restoreCombination(entry)}
                      className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <span className="text-[11px] font-normal text-[var(--ink-muted)]">
                        {originLabel}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-[10px] text-[var(--ink-muted)]/70"
                      >
                        →
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {firstTargetSp && (
                          <PalAvatar
                            nameKo={firstTargetSp.nameKo}
                            elements={firstTargetSp.elements}
                            iconUrl={firstTargetSp.iconUrl}
                            size="sm"
                          />
                        )}
                        <span
                          className={
                            isActive
                              ? "text-[12px] font-bold text-[var(--ink-primary)]"
                              : "text-[12px] font-semibold text-[var(--ink-primary)]"
                          }
                        >
                          {targetLabel}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeRecentCombination(entry.id);
                      }}
                      aria-label={`${targetLabel} 최근 기록 삭제`}
                      className="p-0.5 rounded-[var(--radius-xs)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-panel)] cursor-pointer"
                    >
                      <CloseIcon size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
            {recentHistory.length > 1 && (
              <button
                type="button"
                onClick={clearRecentCombinations}
                className="shrink-0 px-2 py-1 rounded-[var(--radius-xs)] text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer whitespace-nowrap"
              >
                전체 삭제
              </button>
            )}
          </nav>
        )}

        <div className="lg:hidden mb-3 grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => setPickerTarget("origins")}
            disabled={!ready}
            className="h-10 px-2 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent-signal)] text-[12px] font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <span>출발</span>
            <span className="font-mono tabular-nums text-[11px] text-[var(--accent-signal)]">
              {originIds.length}
            </span>
          </button>
          <div className="h-10 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent-bridge)] flex items-stretch overflow-hidden">
            <button
              type="button"
              onClick={() => setPickerTarget("targets")}
              disabled={!ready}
              className="flex-1 min-w-0 px-1.5 text-[12px] font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <span>목표</span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--accent-bridge-hover)]">
                {targetIds.length}
              </span>
            </button>
            {targetIds.length > 0 && (
              <button
                type="button"
                onClick={clearTargets}
                disabled={!ready}
                aria-label="목표 팰 초기화"
                className="w-7 shrink-0 border-l border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <CloseIcon size={12} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPresetModalOpen(true)}
            disabled={!ready}
            className="h-10 px-2 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[12px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            프리셋
          </button>
          <button
            type="button"
            onClick={() => setMobileRailOpen(true)}
            className="h-10 px-2 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border-default)] text-[12px] font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>세부 설정</span>
            <ChevronIcon size={13} direction="down" />
          </button>
        </div>

        {mobileRailOpen && (
          <div
            role="dialog"
            aria-label="교배 조건 설정"
            className="lg:hidden fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/75"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileRailOpen(false);
            }}
          >
            <div className="w-full sm:max-w-[440px] max-h-[85vh] flex flex-col rounded-t-[var(--radius-lg)] sm:rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-strong)] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-rail)] shrink-0">
                <span className="text-[14px] font-bold text-[var(--ink-primary)]">
                  교배 설정
                </span>
                <button
                  type="button"
                  onClick={() => setMobileRailOpen(false)}
                  aria-label="설정 닫기"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                >
                  <CloseIcon size={16} />
                </button>
              </div>
              <div className="p-4 overflow-y-auto">{railContent}</div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
          <aside className="hidden lg:block sticky top-[76px] p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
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
                    setIntermediateSwap(null);
                  }}
                  ariaLabel="교배 경로 보기 방식"
                />

                {activeResult && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="hidden sm:inline-flex">
                      <MetricChip
                        label="개별 교배 합"
                        value={`${activeResult.baselineIndividualSum}단계`}
                        tone="neutral"
                      />
                    </div>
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
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCopyShareLink}
                    >
                      {shareCopied ? "링크 복사됨" : "링크 복사"}
                    </Button>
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
                          setIntermediateSwap(null);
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

              {activeTab === "single-route" &&
                activeResult &&
                activeResult.reachableTargetIds.length > 1 && (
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
                          setSingleRouteSteps(null);
                          setSingleRouteId(null);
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
                  </div>
                ) : originIds.length === 0 ? (
                  <CommonAncestorPanel
                    result={activeAncestorResult}
                    loading={ancestorLoading}
                    targetIds={targetIds}
                    ownedPalIds={ownedPalIds}
                    speciesById={speciesById}
                    onApplyOrigins={applyOrigins}
                    onAddOrigin={(palId) => {
                      updateWorkspaceState((prev) => ({
                        ...prev,
                        originIds: prev.originIds.includes(palId)
                          ? prev.originIds
                          : [...prev.originIds, palId],
                      }));
                    }}
                    onToggleOwned={toggleOwned}
                    onInspectPal={openDetailModal}
                    onOpenOriginPicker={() => setPickerTarget("origins")}
                    onHoverPal={(sp, rect, allow) => showHover(sp, rect, allow)}
                    onLeavePal={hideHover}
                  />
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
                ) : activeTab === "checklist" ? (
                  <BreedingChecklistPanel
                    plan={activeMinPlan ?? preservePlan}
                    originIds={originIds}
                    ownedPalIds={ownedPalIds}
                    desiredPassiveIds={desiredPassiveIds}
                    selectedPartners={selectedPartners}
                    tributaryRecipes={tributaryRecipes}
                    speciesById={speciesById}
                    passiveById={passiveById}
                    onInspectPal={openDetailModal}
                    onToggleOwned={toggleOwned}
                    onFocusEdge={(edgeId) => {
                      setActiveTab("min-steps");
                      setSelectedEdgeId(edgeId);
                      setRecipeDrill(null);
                    }}
                    onHoverPal={(sp, rect, allow) => showHover(sp, rect, allow)}
                    onLeavePal={hideHover}
                  />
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
                ) : activeTab === "single-route" ? (
                  <SingleRouteExplorer
                    result={activeTargetRoutes}
                    loading={targetRoutesLoading}
                    speciesById={speciesById}
                    ownedSet={ownedSet}
                    activeBucket={activeRouteBucket}
                    selectedRoute={selectedSingleRoute}
                    onSelectSteps={(steps) => {
                      setSingleRouteSteps(steps);
                      setSingleRouteId(null);
                      setSelectedEdgeId(null);
                      setRecipeDrill(null);
                    }}
                    onSelectRoute={(route) => {
                      setSingleRouteSteps(route.steps);
                      setSingleRouteId(route.id);
                      setSelectedEdgeId(null);
                      setRecipeDrill(null);
                    }}
                    searchQuery={singleRouteSearch}
                    onSearchChange={setSingleRouteSearch}
                    maxDepth={Number(maxDepth)}
                    onIncreaseMaxDepth={
                      Number(maxDepth) < 5
                        ? () => {
                            const nextDepth = String(
                              Math.min(5, Number(maxDepth) + 1),
                            ) as MaxDepthOption;
                            updateWorkspaceState((prev) => ({
                              ...prev,
                              maxDepth: nextDepth,
                            }));
                          }
                        : undefined
                    }
                    graphNode={
                      <LineageGraph
                        nodes={activeGraph.nodes}
                        edges={activeGraph.edges}
                        partnerLinks={activeGraph.partnerLinks}
                        speciesById={speciesById}
                        selectedEdgeId={activeEdge?.id ?? null}
                        onSelectEdge={(id) => {
                          setSelectedEdgeId(id);
                          setRecipeDrill(null);
                        }}
                        onInspectPal={openDetailModal}
                        onHoverPal={(sp, rect) => showHover(sp, rect, true)}
                        onLeavePal={hideHover}
                        emptyMessage="선택한 경로를 표시할 수 없습니다."
                      />
                    }
                    onInspectPal={openDetailModal}
                    onHoverPal={(sp, rect, allow) => showHover(sp, rect, allow)}
                    onLeavePal={hideHover}
                  />
                ) : (
                  <LineageGraph
                    nodes={activeGraph.nodes}
                    edges={activeGraph.edges}
                    partnerLinks={activeGraph.partnerLinks}
                    speciesById={speciesById}
                    selectedEdgeId={activeEdge?.id ?? null}
                    onSelectEdge={(id) => {
                      setSelectedEdgeId(id);
                      setRecipeDrill(null);
                      setIntermediateSwap(null);
                    }}
                    onSwapNode={(swapKey) => {
                      const planId =
                        activeTab === "preserve-shortest"
                          ? preservePlan?.id
                          : activeMinPlan?.id;
                      if (planId) openIntermediateSwap(planId, swapKey);
                    }}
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

            {activeTab !== "hub-ranking" &&
              activeTab !== "checklist" &&
              (intermediateSwap || recipeDrill || activeEdge) && (
              <section className="p-4 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
                {intermediateSwap ? (
                  (() => {
                    const parentLabel = intermediateSwap.parentIds
                      .map((id) => speciesById.get(id)?.nameKo ?? id)
                      .join(", ");
                    const childLabel = intermediateSwap.childIds
                      .map((id) => speciesById.get(id)?.nameKo ?? id)
                      .join(", ");
                    const origPalId =
                      intermediateSwap.originalNodeKey.split("@")[0] ?? "";
                    const isOverridden =
                      intermediateSwap.currentPalId !== origPalId;
                    const q = swapSearchQuery.trim().toLowerCase();
                    const allOptions = altIntermediatesResult?.options ?? [];
                    const filteredOptions = allOptions.filter((opt) => {
                      if (!q) return true;
                      const sp = speciesById.get(opt.palId);
                      return (
                        sp?.nameKo.toLowerCase().includes(q) ||
                        sp?.nameEn.toLowerCase().includes(q) ||
                        sp?.dexNo.toLowerCase().includes(q)
                      );
                    });

                    const formatHopHint = (e: TargetRouteEdgeSummary) => {
                      const fromKo = speciesById.get(e.from)?.nameKo ?? e.from;
                      const toKo = speciesById.get(e.to)?.nameKo ?? e.to;
                      const pInfo =
                        e.partners.length === 1
                          ? (speciesById.get(e.partners[0]!.partnerId)?.nameKo ??
                              e.partners[0]!.partnerId)
                          : `${e.partners.length}종`;
                      return `${fromKo} → ${toKo} (${pInfo})`;
                    };

                    return (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setIntermediateSwap(null)}
                            >
                              ← 돌아가기
                            </Button>
                            <h3 className="text-[14px] font-bold text-[var(--ink-primary)] truncate">
                              경유 팰 변경 ({parentLabel} → {childLabel})
                            </h3>
                            <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
                              {allOptions.length > 0
                                ? `${filteredOptions.length}종`
                                : `${intermediateSwap.altCount}종`}
                            </span>
                          </div>
                          {isOverridden && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={resetIntermediateSwap}
                            >
                              원래대로
                            </Button>
                          )}
                        </div>

                        {altIntermediatesLoading ? (
                          <div className="py-6 text-center text-[12px] text-[var(--ink-muted)]">
                            경유 팰 후보를 불러오고 있습니다...
                          </div>
                        ) : (
                          <>
                            {allOptions.length > 4 && (
                              <SearchInput
                                label="경유 팰 검색"
                                value={swapSearchQuery}
                                onChange={setSwapSearchQuery}
                                placeholder="경유할 팰 이름 검색"
                                autoFocus
                              />
                            )}
                            {filteredOptions.length === 0 ? (
                              <p className="py-6 text-center text-[12px] text-[var(--ink-muted)]">
                                조건에 맞는 경유 팰이 없습니다.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                {filteredOptions.map((opt) => {
                                  const sp = speciesById.get(opt.palId);
                                  const isPicked = opt.isCurrent;
                                  const hopSummary = [
                                    ...opt.incomingEdges.map(formatHopHint),
                                    ...opt.outgoingEdges.map(formatHopHint),
                                  ].join(" / ");
                                  return (
                                    <div
                                      key={opt.palId}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => commitIntermediateSwap(opt)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                          e.preventDefault();
                                          commitIntermediateSwap(opt);
                                        }
                                      }}
                                      onMouseEnter={(e) => {
                                        if (sp) {
                                          showHover(
                                            sp,
                                            e.currentTarget.getBoundingClientRect(),
                                            true,
                                          );
                                        }
                                      }}
                                      onMouseLeave={hideHover}
                                      className={[
                                        "flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border transition-colors cursor-pointer",
                                        isPicked
                                          ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)]"
                                          : "bg-[var(--surface-canvas)] border-[var(--border-subtle)] hover:bg-[var(--surface-raised)] hover:border-[var(--border-strong)]",
                                      ].join(" ")}
                                    >
                                      <div className="min-w-0 space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                          <PalAvatar
                                            nameKo={sp?.nameKo ?? opt.palId}
                                            elements={sp?.elements ?? ["neutral"]}
                                            iconUrl={sp?.iconUrl}
                                            size="sm"
                                          />
                                          <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                                            {sp?.dexNo ?? "#???"}
                                          </span>
                                          <span className="text-[13px] font-bold text-[var(--ink-primary)] truncate">
                                            {sp?.nameKo ?? opt.palId}
                                          </span>
                                          {opt.isOwned && (
                                            <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-ok-bg)] border border-[var(--status-ok-border)] text-[10px] font-semibold text-[var(--status-ok-ink)] shrink-0">
                                              보유
                                            </span>
                                          )}
                                          {opt.hasSpecial && (
                                            <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/70 text-[10px] font-bold text-[var(--accent-bridge-hover)] shrink-0">
                                              특수
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[11px] text-[var(--ink-muted)] truncate">
                                          {hopSummary}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openDetailModal(opt.palId);
                                          }}
                                          className="px-2 py-1 rounded-[var(--radius-xs)] border bg-[var(--surface-input)] border-[var(--border-subtle)] text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                                        >
                                          상세
                                        </button>
                                        <Button
                                          variant={isPicked ? "primary" : "secondary"}
                                          size="sm"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            commitIntermediateSwap(opt);
                                          }}
                                        >
                                          {isPicked ? "적용됨" : "선택"}
                                        </Button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })()
                ) : recipeDrill ? (
                  (() => {
                    const drillPal = speciesById.get(recipeDrill.targetPalId);
                    const drillName = drillPal?.nameKo ?? recipeDrill.targetPalId;
                    const cached = directRecipeCache[recipeDrill.targetPalId];
                    const q = recipeSearchQuery.trim().toLowerCase();
                    const filteredPairs = (cached?.pairs ?? []).filter((pair) => {
                      if (!q) return true;
                      const a = speciesById.get(pair.parentA);
                      const b = speciesById.get(pair.parentB);
                      return (
                        a?.nameKo.toLowerCase().includes(q) ||
                        a?.nameEn.toLowerCase().includes(q) ||
                        a?.dexNo.toLowerCase().includes(q) ||
                        b?.nameKo.toLowerCase().includes(q) ||
                        b?.nameEn.toLowerCase().includes(q) ||
                        b?.dexNo.toLowerCase().includes(q)
                      );
                    });
                    const sortedPairs = [...filteredPairs].sort((x, y) => {
                      const xa = speciesById.get(x.parentA);
                      const xb = speciesById.get(x.parentB);
                      const ya = speciesById.get(y.parentA);
                      const yb = speciesById.get(y.parentB);
                      if (partnerSort === "special-dex") {
                        if (x.isSpecial !== y.isSpecial) {
                          return x.isSpecial ? -1 : 1;
                        }
                      } else if (partnerSort === "recommended") {
                        const xOwned =
                          (ownedSet.has(x.parentA) ? 1 : 0) +
                          (ownedSet.has(x.parentB) ? 1 : 0);
                        const yOwned =
                          (ownedSet.has(y.parentA) ? 1 : 0) +
                          (ownedSet.has(y.parentB) ? 1 : 0);
                        if (xOwned !== yOwned) return yOwned - xOwned;
                        if (x.isSpecial !== y.isSpecial) {
                          return x.isSpecial ? -1 : 1;
                        }
                      } else if (partnerSort === "rank-asc") {
                        const rXa = xa ? xa.combiRank: 9999;
                        const rXb = xb ? xb.combiRank: 9999;
                        const rYa = ya ? ya.combiRank: 9999;
                        const rYb = yb ? yb.combiRank: 9999;
                        const xMax = Math.max(rXa, rXb);
                        const yMax = Math.max(rYa, rYb);
                        if (xMax !== yMax) return xMax - yMax;
                      } else if (partnerSort === "rank-desc") {
                        const rXa = xa ? xa.combiRank: 0;
                        const rXb = xb ? xb.combiRank: 0;
                        const rYa = ya ? ya.combiRank: 0;
                        const rYb = yb ? yb.combiRank: 0;
                        const xMax = Math.max(rXa, rXb);
                        const yMax = Math.max(rYa, rYb);
                        if (xMax !== yMax) return yMax - xMax;
                      }
                      const minX = Math.min(xa?.dexNumber ?? 9999, xb?.dexNumber ?? 9999);
                      const minY = Math.min(ya?.dexNumber ?? 9999, yb?.dexNumber ?? 9999);
                      if (minX !== minY) return minX - minY;
                      const maxX = Math.max(xa?.dexNumber ?? 9999, xb?.dexNumber ?? 9999);
                      const maxY = Math.max(ya?.dexNumber ?? 9999, yb?.dexNumber ?? 9999);
                      if (maxX !== maxY) return maxX - maxY;
                      return (
                        x.parentA.localeCompare(y.parentA) ||
                        x.parentB.localeCompare(y.parentB)
                      );
                    });
                    const visiblePairs = sortedPairs.slice(0, recipeLimit);
                    const specialPairs = visiblePairs.filter((p) => p.isSpecial);
                    const normalPairs = visiblePairs.filter((p) => !p.isSpecial);
                    const renderPairCard = (pair: DirectBreedingPair) => {
                      const spA = speciesById.get(pair.parentA);
                      const spB = speciesById.get(pair.parentB);
                      const currentRecipe =
                        tributaryRecipes[recipeDrill.targetPalId];
                      const isPicked =
                        currentRecipe?.parentA === pair.parentA &&
                        currentRecipe?.parentB === pair.parentB;
                      const genderNote =
                        pair.genderRule === "PARENT_A_MALE_PARENT_B_FEMALE"
                          ? "수+암"
                          : pair.genderRule === "PARENT_A_FEMALE_PARENT_B_MALE"
                            ? "암+수"
                            : null;
                      return (
                        <div
                          key={`${pair.parentA}-${pair.parentB}-${pair.genderRule}`}
                          className={[
                            "flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] border transition-colors",
                            isPicked
                              ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)]"
                              : pair.isSpecial
                                ? "bg-[var(--accent-bridge-tint)]/55 border-[var(--accent-bridge)]/70 hover:bg-[var(--accent-bridge-tint)]"
                                : "bg-[var(--surface-canvas)] border-[var(--border-subtle)] hover:bg-[var(--surface-raised)]",
                          ].join(" ")}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {[
                              { id: pair.parentA, sp: spA },
                              { id: pair.parentB, sp: spB },
                            ].map((item, idx) => (
                              <div
                                key={`${item.id}-${idx}`}
                                className="inline-flex items-center gap-1.5 min-w-0"
                              >
                                {idx === 1 && (
                                  <span className="text-[12px] font-bold text-[var(--ink-muted)]">
                                    +
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openDetailModal(item.id)}
                                  onMouseEnter={(e) => {
                                    if (item.sp) {
                                      showHover(
                                        item.sp,
                                        e.currentTarget.getBoundingClientRect(),
                                        true,
                                      );
                                    }
                                  }}
                                  onMouseLeave={hideHover}
                                  className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[var(--radius-xs)] hover:bg-[var(--surface-panel)] text-[12px] font-semibold text-[var(--ink-primary)] cursor-pointer min-w-0"
                                >
                                  <PalAvatar
                                    nameKo={item.sp?.nameKo ?? item.id}
                                    elements={item.sp?.elements ?? ["neutral"]}
                                    iconUrl={item.sp?.iconUrl}
                                    size="sm"
                                  />
                                  <span className="truncate">
                                    {item.sp?.nameKo ?? item.id}
                                  </span>
                                </button>
                              </div>
                            ))}
                            {pair.isSpecial && (
                              <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/70 text-[10px] font-bold text-[var(--accent-bridge-hover)] shrink-0">
                                특수
                              </span>
                            )}
                            {genderNote && (
                              <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] text-[10px] text-[var(--ink-secondary)] shrink-0">
                                {genderNote}
                              </span>
                            )}
                          </div>

                          <Button
                            variant={isPicked ? "primary" : "secondary"}
                            size="sm"
                            onClick={() => commitTributaryRecipe(pair)}
                          >
                            {isPicked ? "적용됨" : "선택"}
                          </Button>
                        </div>
                      );
                    };
                    const hasAttached = Boolean(
                      tributaryRecipes[recipeDrill.targetPalId],
                    );

                    return (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setRecipeDrill(null)}
                            >
                              ← 돌아가기
                            </Button>
                            <div className="flex items-center gap-2 min-w-0">
                              <PalAvatar
                                nameKo={drillName}
                                elements={drillPal?.elements ?? ["neutral"]}
                                iconUrl={drillPal?.iconUrl}
                                size="sm"
                              />
                              <h3 className="text-[14px] font-bold text-[var(--ink-primary)] truncate">
                                {drillName} 조합 고르기
                              </h3>
                              <span className="font-mono tabular-nums text-[12px] text-[var(--ink-muted)]">
                                {filteredPairs.length}개
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openDetailModal(recipeDrill.targetPalId)}
                            >
                              포획 위치
                            </Button>
                            {hasAttached && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  removeTributaryRecipe(recipeDrill.targetPalId);
                                  setRecipeDrill(null);
                                }}
                              >
                                트리에서 제거
                              </Button>
                            )}
                          </div>
                        </div>

                        <p className="text-[12px] text-[var(--ink-muted)]">
                          {recipeDrill.contextLabel}에 쓸 {drillName}을(를) 만들 부모 조합을 선택하면 위 교배 트리에 바로 통합됩니다.
                        </p>

                        {!cached ? (
                          <div className="py-6 text-center text-[12px] text-[var(--ink-muted)]">
                            조합 목록을 불러오고 있습니다...
                          </div>
                        ) : cached.selfBreedOnly ? (
                          <div className="px-3 py-2.5 rounded-[var(--radius-sm)] bg-amber-500/10 border border-amber-400/30 text-[12px] text-amber-200">
                            동종 교배 전용 팰입니다. 포획 위치에서 직접 포획해 주세요.
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-end justify-between gap-2">
                              <div className="flex-1 min-w-[180px]">
                                <SearchInput
                                  label="부모 팰 검색"
                                  value={recipeSearchQuery}
                                  onChange={setRecipeSearchQuery}
                                  placeholder="보유 중인 팰 이름으로 조합 검색"
                                  autoFocus
                                />
                              </div>
                              <select
                                aria-label="조합 정렬 기준"
                                value={partnerSort}
                                onChange={(e) =>
                                  setPartnerSort(e.target.value as PartnerSortKey)
                                }
                                className="h-9 px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-input)] border border-[var(--border-default)] text-[12px] text-[var(--ink-primary)] cursor-pointer"
                              >
                                {PARTNER_SORT_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {sortedPairs.length === 0 ? (
                              <p className="py-6 text-center text-[12px] text-[var(--ink-muted)]">
                                조건에 맞는 조합이 없습니다.
                              </p>
                            ) : specialPairs.length > 0 ? (
                              <div className="space-y-3">
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-bold text-[var(--accent-bridge-hover)]">
                                      특수 교배
                                    </span>
                                    <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                                      {specialPairs.length}개
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                    {specialPairs.map(renderPairCard)}
                                  </div>
                                </div>

                                {normalPairs.length > 0 && (
                                  <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                                        일반 교배
                                      </span>
                                      <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                                        {normalPairs.length}개
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                      {normalPairs.map(renderPairCard)}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                {visiblePairs.map(renderPairCard)}
                              </div>
                            )}

                            {filteredPairs.length > recipeLimit && (
                              <div className="pt-1 flex justify-center">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setRecipeLimit((n) => n + 24)}
                                >
                                  더 보기 ({filteredPairs.length - recipeLimit}개 남음)
                                </Button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })()
                ) : activeEdge?.isTributary ? (
                  (() => {
                    const parentASp = speciesById.get(activeEdge.from);
                    const partnerId = activeEdge.selectedPartnerId ?? "";
                    const parentBSp = speciesById.get(partnerId);
                    const childSp = speciesById.get(activeEdge.to);
                    const childName = childSp?.nameKo ?? activeEdge.to;
                    return (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[14px] font-bold text-[var(--ink-primary)]">
                            {childName} 추가 조합 ({parentASp?.nameKo ?? activeEdge.from} +{" "}
                            {parentBSp?.nameKo ?? partnerId})
                          </h3>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                openRecipeDrill(
                                  activeEdge.to,
                                  "",
                                  `${childName} 조합 변경`,
                                )
                              }
                            >
                              조합 변경
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeTributaryRecipe(activeEdge.to)}
                            >
                              트리에서 제거
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                          {[
                            { id: activeEdge.from, sp: parentASp },
                            { id: partnerId, sp: parentBSp },
                          ]
                            .filter((x) => Boolean(x.id))
                            .map((item) => {
                              const canExpand =
                                !originIds.includes(item.id) &&
                                !item.sp?.selfBreedOnly;
                              const expanded = Boolean(tributaryRecipes[item.id]);
                              return (
                                <PalToken
                                  key={item.id}
                                  dexNo={item.sp?.dexNo ?? "#???"}
                                  nameKo={item.sp?.nameKo ?? item.id}
                                  elements={item.sp?.elements ?? ["neutral"]}
                                  iconUrl={item.sp?.iconUrl}
                                  density="row"
                                  roleVariant="partner"
                                  rightText={
                                    expanded
                                      ? "조합 적용됨"
                                      : canExpand
                                        ? "조합 추가"
                                        : originIds.includes(item.id)
                                          ? "출발 팰"
                                          : "동종 전용"
                                  }
                                  statusBadge={
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openDetailModal(item.id);
                                      }}
                                      className="px-2 py-0.5 rounded-[var(--radius-xs)] border bg-[var(--surface-input)] border-[var(--border-subtle)] text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                                    >
                                      상세
                                    </button>
                                  }
                                  onSelect={() => {
                                    if (canExpand) {
                                      openRecipeDrill(
                                        item.id,
                                        "",
                                        `${childName} 재료`,
                                      );
                                    } else {
                                      openDetailModal(item.id);
                                    }
                                  }}
                                  onMouseEnter={(e) => {
                                    if (item.sp) {
                                      showHover(
                                        item.sp,
                                        e.currentTarget.getBoundingClientRect(),
                                        true,
                                      );
                                    }
                                  }}
                                  onMouseLeave={hideHover}
                                />
                              );
                            })}
                        </div>
                      </div>
                    );
                  })()
                ) : activeEdge ? (
                  (() => {
                    const edgeKey = `${activeEdge.from}->${activeEdge.to}`;
                    const fromName =
                      speciesById.get(activeEdge.from)?.nameKo ?? activeEdge.from;
                    const toName =
                      speciesById.get(activeEdge.to)?.nameKo ?? activeEdge.to;
                    const chosenId = selectedPartners[edgeKey];
                    const sortedPartners = [...activeEdge.partners].sort((x, y) => {
                      const sx = speciesById.get(x.partnerId);
                      const sy = speciesById.get(y.partnerId);
                      if (partnerSort === "special-dex") {
                        if (x.isSpecial !== y.isSpecial) {
                          return x.isSpecial ? -1 : 1;
                        }
                      } else if (partnerSort === "recommended") {
                        const xOwned = ownedSet.has(x.partnerId) ? 1 : 0;
                        const yOwned = ownedSet.has(y.partnerId) ? 1 : 0;
                        if (xOwned !== yOwned) return yOwned - xOwned;
                        if (x.isSpecial !== y.isSpecial) {
                          return x.isSpecial ? -1 : 1;
                        }
                        const xNeg = hasNegativeInnatePassive(sx) ? 1 : 0;
                        const yNeg = hasNegativeInnatePassive(sy) ? 1 : 0;
                        if (xNeg !== yNeg) return xNeg - yNeg;
                      } else if (partnerSort === "rank-asc") {
                        const rx = sx ? sx.combiRank: 9999;
                        const ry = sy ? sy.combiRank: 9999;
                        if (rx !== ry) return rx - ry;
                      } else if (partnerSort === "rank-desc") {
                        const rx = sx ? sx.combiRank: 0;
                        const ry = sy ? sy.combiRank: 0;
                        if (rx !== ry) return ry - rx;
                      }
                      const dx = sx?.dexNumber ?? 9999;
                      const dy = sy?.dexNumber ?? 9999;
                      if (dx !== dy) return dx - dy;
                      return x.partnerId.localeCompare(y.partnerId);
                    });
                    const visiblePartners = sortedPartners.slice(0, 40);
                    const specialPartners = visiblePartners.filter((p) => p.isSpecial);
                    const normalPartners = visiblePartners.filter((p) => !p.isSpecial);
                    const renderPartnerRow = (opt: (typeof visiblePartners)[number]) => {
                      const sp = speciesById.get(opt.partnerId);
                      const isOwnedPartner = ownedSet.has(opt.partnerId);
                      const hasNegPassive = hasNegativeInnatePassive(sp);
                      const genderLabel =
                        opt.genderRule === "PARENT_A_MALE_PARENT_B_FEMALE"
                          ? "성별 지정(수+암)"
                          : opt.genderRule === "PARENT_A_FEMALE_PARENT_B_MALE"
                            ? "성별 지정(암+수)"
                            : hasNegPassive
                              ? "고유 패시브 주의"
                              : opt.isSpecial
                                ? "특수 교배"
                                : sp
                                  ? `교배력 ${sp.combiRank}`
                                  : "";
                      const isOriginPal = originIds.includes(opt.partnerId);
                      const isSelectedPartner = chosenId === opt.partnerId;
                      const hasSubRecipe = Boolean(
                        tributaryRecipes[opt.partnerId],
                      );
                      const canDrill = !isOriginPal && !sp?.selfBreedOnly;
                      return (
                        <PalToken
                          key={`${opt.partnerId}-${opt.genderRule}`}
                          dexNo={sp?.dexNo ?? "#???"}
                          nameKo={sp?.nameKo ?? opt.partnerId}
                          elements={sp?.elements ?? ["neutral"]}
                          iconUrl={sp?.iconUrl}
                          density="row"
                          selected={isSelectedPartner}
                          roleVariant={opt.isSpecial ? "bridge" : "partner"}
                          rightText={hasSubRecipe ? "조합 적용됨" : genderLabel}
                          statusBadge={
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleOwned(opt.partnerId);
                                }}
                                className={[
                                  "px-1.5 py-0.5 rounded-[var(--radius-xs)] border text-[11px] font-semibold transition-colors cursor-pointer",
                                  isOwnedPartner
                                    ? "bg-[var(--status-ok-bg)] border-[var(--status-ok-border)] text-[var(--status-ok-ink)]"
                                    : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
                                ].join(" ")}
                              >
                                보유
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  selectPartnerForEdge(edgeKey, opt.partnerId);
                                }}
                                className={[
                                  "px-2 py-0.5 rounded-[var(--radius-xs)] border text-[11px] font-semibold transition-colors cursor-pointer",
                                  isSelectedPartner
                                    ? "bg-[var(--accent-signal)] border-[var(--accent-signal)] text-[var(--ink-inverse)]"
                                    : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent-signal)]",
                                ].join(" ")}
                              >
                                {isSelectedPartner ? "선택됨" : "선택"}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetailModal(opt.partnerId);
                                }}
                                className="px-2 py-0.5 rounded-[var(--radius-xs)] border bg-[var(--surface-input)] border-[var(--border-subtle)] text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                              >
                                상세
                              </button>
                              {!isOriginPal && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleExcluded(opt.partnerId);
                                  }}
                                  className="hidden sm:inline-flex px-1.5 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
                                >
                                  제외
                                </button>
                              )}
                            </div>
                          }
                          onSelect={() => {
                            if (canDrill) {
                              openRecipeDrill(
                                opt.partnerId,
                                edgeKey,
                                `${fromName} → ${toName}`,
                              );
                            } else {
                              openDetailModal(opt.partnerId);
                            }
                          }}
                          onMouseEnter={(e) => {
                            if (sp) {
                              showHover(
                                sp,
                                e.currentTarget.getBoundingClientRect(),
                                true,
                              );
                            }
                          }}
                          onMouseLeave={hideHover}
                        />
                      );
                    };
                    const swappableNodeOnEdge =
                      activeTab === "min-steps" ||
                      activeTab === "preserve-shortest"
                        ? (() => {
                            const planData =
                              activeTab === "preserve-shortest"
                                ? effectivePreservePlanData
                                : effectiveMinPlanData;
                            if (!planData) return null;
                            const candidates = [
                              activeEdge.fromNodeId,
                              activeEdge.toNodeId,
                            ].filter((k): k is string => Boolean(k));
                            for (const nodeKey of candidates) {
                              const cnt =
                                planData.plan.swappableNodeCounts?.[nodeKey];
                              if (cnt && cnt >= 2) {
                                const origKey =
                                  planData.originalKeyByCurrentKey[nodeKey] ??
                                  nodeKey;
                                const palId = nodeKey.split("@")[0] ?? "";
                                return {
                                  planId: planData.plan.id,
                                  origKey,
                                  palName:
                                    speciesById.get(palId)?.nameKo ?? palId,
                                  count: cnt,
                                };
                              }
                            }
                            return null;
                          })()
                        : null;
                    return (
                      <AccordionSection
                        title={`선택 구간 상대방 팰 (${fromName} → ${toName})`}
                        countText={
                          chosenId
                            ? `${speciesById.get(chosenId)?.nameKo ?? chosenId} 선택됨`
                            : `${activeEdge.partners.length}종`
                        }
                        defaultOpen
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-[var(--ink-muted)]">
                              상대방 팰 정렬
                            </span>
                            {swappableNodeOnEdge && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  openIntermediateSwap(
                                    swappableNodeOnEdge.planId,
                                    swappableNodeOnEdge.origKey,
                                  )
                                }
                              >
                                {swappableNodeOnEdge.palName} 경유 변경 ({swappableNodeOnEdge.count}종)
                              </Button>
                            )}
                          </div>
                          <select
                            aria-label="상대방 팰 정렬 기준"
                            value={partnerSort}
                            onChange={(e) =>
                              setPartnerSort(e.target.value as PartnerSortKey)
                            }
                            className="h-7 px-2 rounded-[var(--radius-xs)] bg-[var(--surface-input)] border border-[var(--border-default)] text-[11px] text-[var(--ink-primary)] cursor-pointer"
                          >
                            {PARTNER_SORT_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {specialPartners.length > 0 ? (
                          <div className="space-y-3 pt-1">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-bridge-tint)] border border-[var(--accent-bridge)]/60 text-[11px] font-bold text-[var(--accent-bridge-hover)]">
                                  특수 교배
                                </span>
                                <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                                  {specialPartners.length}종
                                </span>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                {specialPartners.map(renderPartnerRow)}
                              </div>
                            </div>

                            {normalPartners.length > 0 && (
                              <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                                    일반 교배
                                  </span>
                                  <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
                                    {normalPartners.length}종
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                                  {normalPartners.map(renderPartnerRow)}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1 pt-1">
                            {visiblePartners.map(renderPartnerRow)}
                          </div>
                        )}
                        {activeEdge.partners.length > 40 && (
                          <p className="mt-2 text-[12px] text-[var(--ink-muted)]">
                            총 {activeEdge.partners.length}종 중 상위 40종을 표시 중입니다.
                          </p>
                        )}
                      </AccordionSection>
                    );
                  })()
                ) : null}
              </section>
            )}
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
          onClearAll={clearOrigins}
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
          onClearAll={clearTargets}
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
          onClearAll={() =>
            updateWorkspaceState((prev) => ({ ...prev, excludedPalIds: [] }))
          }
          onHoverPal={(sp, rect) => showHover(sp, rect, false)}
          onLeavePal={hideHover}
          onClose={() => {
            hideHover();
            setPickerTarget(null);
          }}
        />
      )}
      {pickerTarget === "owned" && (
        <PalPicker
          title="보유 중인 팰 선택"
          species={species}
          selectedIds={ownedPalIds}
          mode="multi"
          onSelect={toggleOwned}
          onClearAll={() =>
            updateWorkspaceState((prev) => ({
              ...prev,
              ownedPalIds: [],
              ownedPartnersOnly: false,
            }))
          }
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
          isOwned={ownedPalIds.includes(inspectedPalId)}
          canViewSingleRoute={Boolean(
            activeResult &&
              activeResult.reachableTargetIds.includes(inspectedPalId),
          )}
          onToggleOrigin={toggleOrigin}
          onToggleTarget={toggleTarget}
          onToggleExcluded={toggleExcluded}
          onToggleOwned={toggleOwned}
          onViewSingleRoute={(palId) => {
            setSelectedSingleTargetId(palId);
            setActiveTab("single-route");
          }}
          onClose={() => setInspectedPalId(null)}
        />
      )}
      {!inspectedPalId && !presetModalOpen && !passivePickerOpen && (
        <PalHoverCard state={hovered} passiveById={passiveById} />
      )}
    </div>
  );
}
