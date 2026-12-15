import {
  buildTargetDag,
  classifyTargetReachability,
  computeForwardDistances,
  computeReverseDistances,
} from "./dag";
import { applyConstraints } from "./graph";
import type {
  BreedingGraph,
  BridgeHubCandidate,
  EngineProgress,
  IntegratedPlan,
  MultiTargetRequest,
  MultiTargetResult,
  PalId,
  PlanEdge,
  SolverMode,
  TargetDagResult,
  TransitionEdge,
  UnreachableTarget,
} from "./types";

const INF = 1_000_000;

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function findEdge(
  graph: BreedingGraph,
  from: PalId,
  to: PalId,
): TransitionEdge | undefined {
  return graph.outEdges.get(from)?.find((e) => e.to === to);
}

function buildPlanFromEdgePairs(
  id: string,
  label: string,
  originId: PalId,
  targetIds: readonly PalId[],
  edgePairs: readonly [PalId, PalId][],
  graph: BreedingGraph,
  baselineIndividualSum: number,
  individualShortestDepths: Readonly<Record<PalId, number>>,
): IntegratedPlan {
  const uniqueEdges = new Map<string, [PalId, PalId]>();
  for (const [u, v] of edgePairs) {
    if (u === v) continue;
    uniqueEdges.set(`${u}\0${v}`, [u, v]);
  }

  const adj = new Map<PalId, PalId[]>();
  for (const [u, v] of uniqueEdges.values()) {
    const list = adj.get(u) ?? [];
    list.push(v);
    adj.set(u, list);
  }

  const depth = new Map<PalId, number>([[originId, 0]]);
  const queue: PalId[] = [originId];
  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    const du = depth.get(u)!;
    for (const v of adj.get(u) ?? []) {
      if (!depth.has(v)) {
        depth.set(v, du + 1);
        queue.push(v);
      }
    }
  }

  const outCount = new Map<PalId, number>();
  const edges: PlanEdge[] = [];
  for (const [u, v] of uniqueEdges.values()) {
    const raw = findEdge(graph, u, v);
    if (!raw) continue;
    outCount.set(u, (outCount.get(u) ?? 0) + 1);
    edges.push({
      from: u,
      to: v,
      depthFrom: depth.get(u) ?? 0,
      depthTo: depth.get(v) ?? 1,
      partners: raw.partners,
      hasSpecial: raw.hasSpecial,
    });
  }

  edges.sort(
    (a, b) =>
      a.depthFrom - b.depthFrom ||
      a.from.localeCompare(b.from) ||
      a.to.localeCompare(b.to),
  );

  const targetSet = new Set(targetIds);
  const bridgeIds: PalId[] = [];
  for (const [node, deg] of outCount.entries()) {
    if (node !== originId && deg >= 2) {
      bridgeIds.push(node);
    } else if (node !== originId && deg >= 1 && targetSet.has(node)) {
      bridgeIds.push(node);
    }
  }

  let maxDepthUsed = 0;
  let detourCount = 0;
  for (const t of targetIds) {
    const dt = depth.get(t) ?? 0;
    if (dt > maxDepthUsed) maxDepthUsed = dt;
    if (dt > (individualShortestDepths[t] ?? dt)) detourCount++;
  }

  const totalSteps = edges.length;
  return {
    id,
    label,
    totalSteps,
    savedSteps: Math.max(0, baselineIndividualSum - totalSteps),
    maxDepthUsed,
    detourCount,
    bridgeIds,
    coveredTargetIds: [...targetIds],
    edges,
  };
}

/**
 * Exact Directed Steiner Arborescence DP (Dreyfus-Wagner) for small target counts (k <= 8).
 * Finds minimum-edge arborescence rooted at originId covering all targets.
 */
function solveSteinerExact(
  graph: BreedingGraph,
  originId: PalId,
  targets: readonly PalId[],
  candidateNodes: readonly PalId[],
  restrictedOut?: ReadonlyMap<PalId, readonly PalId[]>,
): [PalId, PalId][] | null {
  const k = targets.length;
  if (k === 0) return [];

  const nodes = candidateNodes;
  const n = nodes.length;
  const idxOf = new Map<PalId, number>();
  for (let i = 0; i < n; i++) idxOf.set(nodes[i], i);

  const originIdx = idxOf.get(originId);
  if (originIdx === undefined) return null;

  const targetIndices = targets.map((t) => idxOf.get(t));
  if (targetIndices.some((x) => x === undefined)) return null;

  // Build compact adjacency & all-pairs shortest paths (BFS from each candidate node)
  const outAdj: number[][] = Array.from({ length: n }, () => []);
  for (let u = 0; u < n; u++) {
    const uId = nodes[u];
    const nextIds = restrictedOut
      ? restrictedOut.get(uId) ?? []
      : (graph.outEdges.get(uId) ?? []).map((e) => e.to);
    for (const vId of nextIds) {
      const v = idxOf.get(vId);
      if (v !== undefined && v !== u) outAdj[u].push(v);
    }
  }

  const dist: Int32Array[] = Array.from({ length: n }, () => new Int32Array(n).fill(INF));
  const nextHop: Int32Array[] = Array.from({ length: n }, () => new Int32Array(n).fill(-1));

  // Reverse BFS from each destination v so nextHop[u][v] gives first hop from u toward v
  const inAdj: number[][] = Array.from({ length: n }, () => []);
  for (let u = 0; u < n; u++) {
    for (const v of outAdj[u]) inAdj[v].push(u);
  }

  const q = new Int32Array(n);
  for (let dest = 0; dest < n; dest++) {
    dist[dest][dest] = 0;
    let h = 0;
    let t = 0;
    q[t++] = dest;
    while (h < t) {
      const curr = q[h++];
      const d = dist[curr][dest];
      for (const prev of inAdj[curr]) {
        if (dist[prev][dest] > d + 1) {
          dist[prev][dest] = d + 1;
          nextHop[prev][dest] = curr;
          q[t++] = prev;
        }
      }
    }
  }

  const totalMasks = 1 << k;
  const dp: Int32Array[] = Array.from({ length: totalMasks }, () =>
    new Int32Array(n).fill(INF),
  );
  // Backpointers: splitMask > 0 means split (splitMask, mask ^ splitMask) at v;
  // splitMask === -1 means move from v to parentNode along shortest path.
  const bpType: Int32Array[] = Array.from({ length: totalMasks }, () =>
    new Int32Array(n).fill(0),
  );
  const bpArg: Int32Array[] = Array.from({ length: totalMasks }, () =>
    new Int32Array(n).fill(-1),
  );

  for (let i = 0; i < k; i++) {
    const tIdx = targetIndices[i]!;
    const mask = 1 << i;
    for (let v = 0; v < n; v++) {
      if (dist[v][tIdx] < INF) {
        dp[mask][v] = dist[v][tIdx];
        bpType[mask][v] = 1; // direct shortest path v -> tIdx
        bpArg[mask][v] = tIdx;
      }
    }
  }

  for (let mask = 1; mask < totalMasks; mask++) {
    if ((mask & (mask - 1)) === 0) continue; // single bit already initialized

    // 1. Combine sub-masks at the same root v
    for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
      const other = mask ^ sub;
      if (sub > other) continue;
      for (let v = 0; v < n; v++) {
        const cand = dp[sub][v] + dp[other][v];
        if (cand < dp[mask][v]) {
          dp[mask][v] = cand;
          bpType[mask][v] = 2; // split
          bpArg[mask][v] = sub;
        }
      }
    }

    // 2. Relax shortest-path transitions v -> u
    for (let v = 0; v < n; v++) {
      let best = dp[mask][v];
      let bestU = -1;
      for (let u = 0; u < n; u++) {
        const d = dist[v][u];
        if (d === 0 || d >= INF) continue;
        const cand = d + dp[mask][u];
        if (cand < best) {
          best = cand;
          bestU = u;
        }
      }
      if (bestU !== -1) {
        dp[mask][v] = best;
        bpType[mask][v] = 3; // path v -> bestU then solve (mask, bestU)
        bpArg[mask][v] = bestU;
      }
    }
  }

  const fullMask = totalMasks - 1;
  if (dp[fullMask][originIdx] >= INF) return null;

  const edges: [PalId, PalId][] = [];
  const addShortestPath = (u: number, v: number) => {
    let curr = u;
    let guard = 0;
    while (curr !== v && guard < n) {
      const nxt = nextHop[curr][v];
      if (nxt === -1) break;
      edges.push([nodes[curr], nodes[nxt]]);
      curr = nxt;
      guard++;
    }
  };

  const reconstruct = (mask: number, v: number) => {
    const kind = bpType[mask][v];
    const arg = bpArg[mask][v];
    if (kind === 1) {
      addShortestPath(v, arg);
    } else if (kind === 2) {
      reconstruct(arg, v);
      reconstruct(mask ^ arg, v);
    } else if (kind === 3) {
      addShortestPath(v, arg);
      reconstruct(mask, arg);
    }
  };

  reconstruct(fullMask, originIdx);
  return edges;
}

function shortestPathEdges(
  graph: BreedingGraph,
  startId: PalId,
  endId: PalId,
  maxDepth: number,
): [PalId, PalId][] {
  if (startId === endId) return [];
  const parent = new Map<PalId, PalId>();
  const depth = new Map<PalId, number>([[startId, 0]]);
  const queue: PalId[] = [startId];
  let head = 0;

  while (head < queue.length) {
    const u = queue[head++];
    const du = depth.get(u)!;
    if (du >= maxDepth) continue;
    for (const e of graph.outEdges.get(u) ?? []) {
      if (!depth.has(e.to)) {
        depth.set(e.to, du + 1);
        parent.set(e.to, u);
        if (e.to === endId) {
          const path: [PalId, PalId][] = [];
          let curr = endId;
          while (curr !== startId) {
            const p = parent.get(curr)!;
            path.push([p, curr]);
            curr = p;
          }
          path.reverse();
          return path;
        }
        queue.push(e.to);
      }
    }
  }
  return [];
}

export function solveMultiTarget(
  fullGraph: BreedingGraph,
  request: MultiTargetRequest,
  onProgress?: (progress: EngineProgress) => void,
): MultiTargetResult {
  const t0 = nowMs();
  const { originId, constraints } = request;
  const uniqueTargets = Array.from(new Set(request.targetIds));
  const protectedIds = new Set<PalId>([originId, ...uniqueTargets]);

  onProgress?.({
    phase: "filtering",
    percent: 18,
    elapsedMs: Math.round(nowMs() - t0),
    visitedNodes: 0,
    evaluatedEdges: fullGraph.totalEdges,
  });

  const filteredGraph = applyConstraints(fullGraph, constraints, protectedIds);
  const forwardDist = computeForwardDistances(
    filteredGraph,
    originId,
    constraints.maxDepth,
  );

  onProgress?.({
    phase: "shortest-path",
    percent: 46,
    elapsedMs: Math.round(nowMs() - t0),
    visitedNodes: forwardDist.size,
    evaluatedEdges: filteredGraph.totalEdges,
  });

  const reachableTargetIds: PalId[] = [];
  const unreachable: UnreachableTarget[] = [];
  const individualShortestDepths: Record<PalId, number> = {};
  const targetDags: Record<PalId, TargetDagResult> = {};
  const reverseDists = new Map<PalId, Map<PalId, number>>();

  let baselineIndividualSum = 0;

  for (const tid of uniqueTargets) {
    const reach = classifyTargetReachability(
      fullGraph,
      filteredGraph,
      originId,
      tid,
      constraints.maxDepth,
      forwardDist,
    );
    if (!reach.reachable) {
      unreachable.push({ targetId: tid, reason: reach.reason });
      targetDags[tid] = buildTargetDag(
        filteredGraph,
        fullGraph,
        originId,
        tid,
        {
          maxDepth: constraints.maxDepth,
          depthSlack: constraints.depthSlack,
          maxEnumeratedPaths: request.maxEnumeratedPaths,
        },
        forwardDist,
      );
      continue;
    }

    reachableTargetIds.push(tid);
    individualShortestDepths[tid] = reach.shortestDepth;
    baselineIndividualSum += reach.shortestDepth;
    reverseDists.set(
      tid,
      computeReverseDistances(filteredGraph, tid, constraints.maxDepth),
    );
    targetDags[tid] = buildTargetDag(
      filteredGraph,
      fullGraph,
      originId,
      tid,
      {
        maxDepth: constraints.maxDepth,
        depthSlack: constraints.depthSlack,
        maxEnumeratedPaths: request.maxEnumeratedPaths,
      },
      forwardDist,
    );
  }

  onProgress?.({
    phase: "steiner-dp",
    percent: 76,
    elapsedMs: Math.round(nowMs() - t0),
    visitedNodes: forwardDist.size,
    evaluatedEdges: filteredGraph.totalEdges,
  });

  // 1. Common bridge hub ranking
  const nonTrivialTargets = reachableTargetIds.filter((t) => t !== originId);
  const bridgeHubs: BridgeHubCandidate[] = [];

  if (nonTrivialTargets.length >= 2) {
    for (const [midId, dAM] of forwardDist.entries()) {
      if (midId === originId || dAM === 0 || dAM >= constraints.maxDepth) continue;
      const covered: PalId[] = [];
      let sumMB = 0;
      let sumIndivCovered = 0;
      let detourCount = 0;

      for (const tid of nonTrivialTargets) {
        const dMB = reverseDists.get(tid)?.get(midId);
        if (dMB === undefined) continue;
        const indiv = individualShortestDepths[tid];
        const limit = Math.min(constraints.maxDepth, indiv + constraints.depthSlack);
        if (dAM + dMB <= limit) {
          covered.push(tid);
          sumMB += dMB;
          sumIndivCovered += indiv;
          if (dAM + dMB > indiv) detourCount++;
        }
      }

      if (covered.length >= 2) {
        const totalCoveredSteps = dAM + sumMB;
        const savedSteps = Math.max(0, sumIndivCovered - totalCoveredSteps);
        const uncoveredSum = nonTrivialTargets
          .filter((t) => !covered.includes(t))
          .reduce((acc, t) => acc + individualShortestDepths[t], 0);
        bridgeHubs.push({
          bridgeId: midId,
          coveredTargetIds: covered,
          totalReachableTargets: nonTrivialTargets.length,
          depthFromOrigin: dAM,
          depthSumToTargets: sumMB,
          totalPlanSteps: totalCoveredSteps + uncoveredSum,
          savedSteps,
          detourCount,
        });
      }
    }

    bridgeHubs.sort(
      (a, b) =>
        b.savedSteps - a.savedSteps ||
        b.coveredTargetIds.length - a.coveredTargetIds.length ||
        a.totalPlanSteps - b.totalPlanSteps ||
        a.detourCount - b.detourCount ||
        a.bridgeId.localeCompare(b.bridgeId),
    );
  }

  // 2. Integrated Plans (Exact Steiner DP for k <= 8, Heuristic for k > 8)
  const solverMode: SolverMode = nonTrivialTargets.length <= 8 ? "exact" : "heuristic";
  const minStepsPlans: IntegratedPlan[] = [];
  let preserveShortestPlan: IntegratedPlan | null = null;

  if (nonTrivialTargets.length > 0) {
    // Candidate node pool: union of all bounded target DAGs (compact & exact for bounded depth!)
    const candidateSet = new Set<PalId>([originId]);
    const shortestOnlyOut = new Map<PalId, Set<PalId>>();

    for (const tid of nonTrivialTargets) {
      const dag = targetDags[tid];
      for (const n of dag.nodes) candidateSet.add(n.palId);
      const dMin = individualShortestDepths[tid];
      const rDist = reverseDists.get(tid)!;
      for (const e of dag.edges) {
        const dA = forwardDist.get(e.from);
        const dB = rDist.get(e.to);
        if (dA !== undefined && dB !== undefined && dA + 1 + dB === dMin) {
          let s = shortestOnlyOut.get(e.from);
          if (!s) {
            s = new Set();
            shortestOnlyOut.set(e.from, s);
          }
          s.add(e.to);
        }
      }
    }

    const candidateNodes = Array.from(candidateSet);

    if (solverMode === "exact") {
      const primaryEdges = solveSteinerExact(
        filteredGraph,
        originId,
        nonTrivialTargets,
        candidateNodes,
      );
      if (primaryEdges) {
        const plan1 = buildPlanFromEdgePairs(
          "plan-1",
          "최소 단계 통합안 #1",
          originId,
          nonTrivialTargets,
          primaryEdges,
          filteredGraph,
          baselineIndividualSum,
          individualShortestDepths,
        );
        minStepsPlans.push(plan1);

        // Generate up to 2 alternative Pareto plans by banning primary bridge(s)
        if (plan1.bridgeIds.length > 0) {
          const altNodes = candidateNodes.filter((id) => id !== plan1.bridgeIds[0]);
          const altEdges = solveSteinerExact(
            filteredGraph,
            originId,
            nonTrivialTargets,
            altNodes,
          );
          if (altEdges) {
            const plan2 = buildPlanFromEdgePairs(
              "plan-2",
              "대안 통합안 #2",
              originId,
              nonTrivialTargets,
              altEdges,
              filteredGraph,
              baselineIndividualSum,
              individualShortestDepths,
            );
            minStepsPlans.push(plan2);
          }
        }
      }

      // Per-target shortest preservation plan (strictly shortest-DAG edges only)
      const restrictedMap = new Map<PalId, PalId[]>();
      for (const [u, s] of shortestOnlyOut.entries()) {
        restrictedMap.set(u, Array.from(s));
      }
      const shortestPreservedEdges = solveSteinerExact(
        filteredGraph,
        originId,
        nonTrivialTargets,
        candidateNodes,
        restrictedMap,
      );
      if (shortestPreservedEdges) {
        preserveShortestPlan = buildPlanFromEdgePairs(
          "plan-preserve-shortest",
          "개별 최단 보존안",
          originId,
          nonTrivialTargets,
          shortestPreservedEdges,
          filteredGraph,
          baselineIndividualSum,
          individualShortestDepths,
        );
      }
    } else {
      // Heuristic for k > 8: pick top bridge hub if it saves steps + direct shortest paths for rest
      const edgePairs: [PalId, PalId][] = [];
      const topHub = bridgeHubs[0];
      const covered = new Set<PalId>();
      if (topHub && topHub.savedSteps > 0) {
        edgePairs.push(
          ...shortestPathEdges(
            filteredGraph,
            originId,
            topHub.bridgeId,
            constraints.maxDepth,
          ),
        );
        for (const tid of topHub.coveredTargetIds) {
          edgePairs.push(
            ...shortestPathEdges(
              filteredGraph,
              topHub.bridgeId,
              tid,
              constraints.maxDepth,
            ),
          );
          covered.add(tid);
        }
      }
      for (const tid of nonTrivialTargets) {
        if (!covered.has(tid)) {
          edgePairs.push(
            ...shortestPathEdges(filteredGraph, originId, tid, constraints.maxDepth),
          );
        }
      }
      minStepsPlans.push(
        buildPlanFromEdgePairs(
          "plan-heuristic-1",
          "허브 기반 통합안 (근사)",
          originId,
          nonTrivialTargets,
          edgePairs,
          filteredGraph,
          baselineIndividualSum,
          individualShortestDepths,
        ),
      );

      const directEdges: [PalId, PalId][] = [];
      for (const tid of nonTrivialTargets) {
        directEdges.push(
          ...shortestPathEdges(filteredGraph, originId, tid, constraints.maxDepth),
        );
      }
      preserveShortestPlan = buildPlanFromEdgePairs(
        "plan-preserve-shortest",
        "개별 최단 보존안",
        originId,
        nonTrivialTargets,
        directEdges,
        filteredGraph,
        baselineIndividualSum,
        individualShortestDepths,
      );
    }
  }

  const elapsedMs = Math.max(1, Math.round(nowMs() - t0));
  onProgress?.({
    phase: "ready",
    percent: 100,
    elapsedMs,
    visitedNodes: forwardDist.size,
    evaluatedEdges: filteredGraph.totalEdges,
  });

  return {
    originId,
    targetIds: uniqueTargets,
    reachableTargetIds,
    unreachable,
    individualShortestDepths,
    baselineIndividualSum,
    solverMode,
    minStepsPlans,
    preserveShortestPlan,
    bridgeHubs: bridgeHubs.slice(0, 20),
    targetDags,
    exploredNodes: forwardDist.size,
    exploredEdges: filteredGraph.totalEdges,
    elapsedMs,
  };
}
