import type {
  BreedingDataset,
  GenderRule,
  PalSpecies,
  SpecialCombination,
} from "../data/schema";

export type PalId = string;

export interface PartnerOption {
  partnerId: PalId;
  isSpecial: boolean;
  genderRule: GenderRule;
}

export interface TransitionEdge {
  from: PalId;
  to: PalId;
  partners: readonly PartnerOption[];
  hasSpecial: boolean;
}

export interface BreedingGraph {
  dataset: BreedingDataset;
  speciesById: ReadonlyMap<PalId, PalSpecies>;
  outEdges: ReadonlyMap<PalId, readonly TransitionEdge[]>;
  inEdges: ReadonlyMap<PalId, readonly TransitionEdge[]>;
  selfEdges: ReadonlyMap<PalId, TransitionEdge>;
  totalPairsEvaluated: number;
  totalEdges: number;
}

export interface BreedingConstraints {
  maxDepth: number;
  depthSlack: number;
  excludedPalIds: readonly PalId[];
  allowedPartnerIds?: readonly PalId[];
}

export type UnreachableReason =
  | "SELF_BREED_ONLY"
  | "FILTERED_OUT"
  | "DEPTH_EXCEEDED";

export interface UnreachableTarget {
  targetId: PalId;
  reason: UnreachableReason;
}

export interface DagNode {
  palId: PalId;
  depth: number;
}

export interface TargetDagResult {
  originId: PalId;
  targetId: PalId;
  reachable: boolean;
  unreachableReason?: UnreachableReason;
  shortestDepth: number | null;
  maxIncludedDepth: number | null;
  nodes: readonly DagNode[];
  edges: readonly TransitionEdge[];
  samplePaths: readonly (readonly PalId[])[];
  totalPathsEstimate: number;
  truncated: boolean;
}

export interface BridgeHubCandidate {
  bridgeId: PalId;
  coveredTargetIds: readonly PalId[];
  totalReachableTargets: number;
  depthFromOrigin: number;
  depthSumToTargets: number;
  totalPlanSteps: number;
  savedSteps: number;
  detourCount: number;
}

export interface PlanEdge {
  from: PalId;
  to: PalId;
  depthFrom: number;
  depthTo: number;
  partners: readonly PartnerOption[];
  hasSpecial: boolean;
}

export interface IntegratedPlan {
  id: string;
  label: string;
  totalSteps: number;
  savedSteps: number;
  maxDepthUsed: number;
  detourCount: number;
  bridgeIds: readonly PalId[];
  coveredTargetIds: readonly PalId[];
  edges: readonly PlanEdge[];
  swappableNodeCounts?: Readonly<Record<string, number>>;
}

export type SolverMode = "exact" | "heuristic";

export type EnginePhase =
  | "filtering"
  | "shortest-path"
  | "steiner-dp"
  | "ready";

export interface EngineProgress {
  phase: EnginePhase;
  percent: number;
  elapsedMs: number;
  visitedNodes: number;
  evaluatedEdges: number;
}

export interface MultiTargetRequest {
  originId: PalId;
  originIds?: readonly PalId[];
  targetIds: readonly PalId[];
  constraints: BreedingConstraints;
  maxEnumeratedPaths?: number;
}

export interface ChainedTargetInfo {
  viaTargetId: PalId;
  segmentDepth: number;
  totalDepth: number;
}

export interface MultiTargetResult {
  originId: PalId;
  originIds: readonly PalId[];
  targetIds: readonly PalId[];
  reachableTargetIds: readonly PalId[];
  bestOriginByTarget: Readonly<Record<PalId, PalId>>;
  chainedTargets: Readonly<Record<PalId, ChainedTargetInfo>>;
  unreachable: readonly UnreachableTarget[];
  individualShortestDepths: Readonly<Record<PalId, number>>;
  baselineIndividualSum: number;
  solverMode: SolverMode;
  minStepsPlans: readonly IntegratedPlan[];
  preserveShortestPlan: IntegratedPlan | null;
  bridgeHubs: readonly BridgeHubCandidate[];
  targetDags: Readonly<Record<PalId, TargetDagResult>>;
  exploredNodes: number;
  exploredEdges: number;
  elapsedMs: number;
}

export interface RuleIndex {
  speciesById: ReadonlyMap<PalId, PalSpecies>;
  standardPool: readonly PalSpecies[];
  specialByPair: ReadonlyMap<string, readonly SpecialCombination[]>;
}

export interface DirectBreedingPair {
  parentA: PalId;
  parentB: PalId;
  isSpecial: boolean;
  genderRule: GenderRule;
}

export interface DirectRecipeResult {
  childId: PalId;
  selfBreedOnly: boolean;
  pairs: readonly DirectBreedingPair[];
}

export interface DirectOffspringRecipe {
  partnerId: PalId;
  childId: PalId;
  isSpecial: boolean;
  genderRule: GenderRule;
}

export interface CommonAncestorRequest {
  targetIds: readonly PalId[];
  constraints: BreedingConstraints;
  ownedPalIds?: readonly PalId[];
  maxCandidates?: number;
}

export interface CommonAncestorCandidate {
  palId: PalId;
  coveredTargetIds: readonly PalId[];
  directTargetIds: readonly PalId[];
  depthByTarget: Readonly<Record<PalId, number>>;
  totalStepsSum: number;
  maxDepthUsed: number;
  directPartnerSum: number;
  isOwned: boolean;
  isTarget: boolean;
  selfBreedOnly: boolean;
}

export interface AncestorOriginSet {
  size: number;
  label: string;
  originIds: readonly PalId[];
  coveredTargetIds: readonly PalId[];
  directTargetCount: number;
  totalStepsSum: number;
  maxDepthUsed: number;
  ownedCount: number;
  assignmentByTarget: Readonly<Record<PalId, { originId: PalId; depth: number }>>;
}

export interface CommonAncestorResult {
  targetIds: readonly PalId[];
  candidates: readonly CommonAncestorCandidate[];
  recommendedSets: readonly AncestorOriginSet[];
  selfBreedOnlyTargets: readonly PalId[];
  unreachableTargets: readonly UnreachableTarget[];
  elapsedMs: number;
}

export interface TargetRouteEdgeSummary {
  from: PalId;
  to: PalId;
  partners: readonly PartnerOption[];
  hasSpecial: boolean;
}

export interface TargetRouteOption {
  id: string;
  originId: PalId;
  targetId: PalId;
  steps: number;
  palIds: readonly PalId[];
  edges: readonly TargetRouteEdgeSummary[];
  ownedIntermediateCount: number;
  ownedPartnerHopCount: number;
  minPartnerCount: number;
  totalPartnerCount: number;
  hasSpecial: boolean;
  isSelfBreed: boolean;
}

export interface TargetRouteDepthBucket {
  steps: number;
  totalCount: number;
  truncated: boolean;
  routes: readonly TargetRouteOption[];
}

export interface TargetRoutesRequest {
  originIds: readonly PalId[];
  targetId: PalId;
  constraints: BreedingConstraints;
  ownedPalIds?: readonly PalId[];
  filterPalIds?: readonly PalId[];
  chainedViaTargetId?: PalId;
  chainedPrefixPath?: readonly PalId[];
  limitPerDepth?: number;
}

export interface TargetRoutesResult {
  originIds: readonly PalId[];
  targetId: PalId;
  maxDepthSearched: number;
  shortestDepth: number | null;
  buckets: readonly TargetRouteDepthBucket[];
  elapsedMs: number;
}

export interface AlternativeIntermediateOption {
  palId: PalId;
  isCurrent: boolean;
  incomingEdges: readonly TargetRouteEdgeSummary[];
  outgoingEdges: readonly TargetRouteEdgeSummary[];
  isOwned: boolean;
  ownedPartnerHopCount: number;
  minPartnerCount: number;
  totalPartnerCount: number;
  hasSpecial: boolean;
}

export interface AlternativeIntermediatesRequest {
  parentIds: readonly PalId[];
  childIds: readonly PalId[];
  currentPalId: PalId;
  constraints: BreedingConstraints;
  ownedPalIds?: readonly PalId[];
}

export interface AlternativeIntermediatesResult {
  parentIds: readonly PalId[];
  childIds: readonly PalId[];
  currentPalId: PalId;
  options: readonly AlternativeIntermediateOption[];
  elapsedMs: number;
}
