import {
  buildTargetDag,
  computeForwardDistances,
  computeMultiOriginForwardDistances,
  computeReverseDistances,
} from "./dag";
import { applyConstraints } from "./graph";
import { computePlanSwappableCounts } from "./routes";
import type {
  BreedingGraph,
  BridgeHubCandidate,
  ChainedTargetInfo,
  DagNode,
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
  originIds: readonly PalId[],
  targetIds: readonly PalId[],
  edgePairs: readonly [PalId, PalId][],
  selfTargetIds: readonly PalId[],
  graph: BreedingGraph,
  baselineIndividualSum: number,
  individualShortestDepths: Readonly<Record<PalId, number>>,
): IntegratedPlan {
  const originSet = new Set(originIds);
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

  const depth = new Map<PalId, number>();
  const queue: PalId[] = [];
  for (const oid of originIds) {
    if (!depth.has(oid)) {
      depth.set(oid, 0);
      queue.push(oid);
    }
  }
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

  // Ensure every directed edge strictly moves forward in depth (no same-column or backward edges)
  const maxPasses = uniqueEdges.size;
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    for (const [u, v] of uniqueEdges.values()) {
      const du = depth.get(u);
      const dv = depth.get(v);
      if (du !== undefined && dv !== undefined && du + 1 > dv && du + 1 <= maxPasses) {
        depth.set(v, du + 1);
        changed = true;
      }
    }
    if (!changed) break;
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

  for (const st of selfTargetIds) {
    const selfRaw = graph.selfEdges.get(st);
    if (!selfRaw || selfRaw.partners.length === 0) continue;
    edges.push({
      from: st,
      to: st,
      depthFrom: 0,
      depthTo: 1,
      partners: selfRaw.partners,
      hasSpecial: selfRaw.hasSpecial,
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
    if (!originSet.has(node) && deg >= 2) {
      bridgeIds.push(node);
    } else if (!originSet.has(node) && deg >= 1 && targetSet.has(node)) {
      bridgeIds.push(node);
    }
  }

  let maxDepthUsed = selfTargetIds.length > 0 ? 1 : 0;
  let detourCount = 0;
  const selfSet = new Set(selfTargetIds);
  for (const t of targetIds) {
    const dt = selfSet.has(t) ? 1 : (depth.get(t) ?? 0);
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
 * Exact Directed Steiner Forest DP (Dreyfus-Wagner + optimal multi-origin partition) for k <= 8.
 * Finds minimum-edge forest rooted at originIds covering all targets.
 */
function solveSteinerForest(
  graph: BreedingGraph,
  originIds: readonly PalId[],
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

  const originIndices = originIds
    .map((id) => idxOf.get(id))
    .filter((x): x is number => x !== undefined);
  if (originIndices.length === 0) return null;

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
  // Optimal partition across multiple origins (0 cost between separate origins)
  const forestDp = new Int32Array(totalMasks).fill(INF);
  const forestRoot = new Int32Array(totalMasks).fill(-1);
  const forestSplit = new Int32Array(totalMasks).fill(0);

  for (let mask = 1; mask < totalMasks; mask++) {
    let bestCost = INF;
    let bestOrigin = -1;
    for (const oIdx of originIndices) {
      const c = dp[mask][oIdx];
      if (c < bestCost) {
        bestCost = c;
        bestOrigin = oIdx;
      }
    }
    forestDp[mask] = bestCost;
    forestRoot[mask] = bestOrigin;

    if (originIndices.length > 1) {
      for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
        const other = mask ^ sub;
        if (sub > other) continue;
        const cand = forestDp[sub] + forestDp[other];
        if (cand < forestDp[mask]) {
          forestDp[mask] = cand;
          forestSplit[mask] = sub;
          forestRoot[mask] = -1;
        }
      }
    }
  }

  if (forestDp[fullMask] >= INF) return null;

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

  const reconstructTree = (mask: number, v: number) => {
    const kind = bpType[mask][v];
    const arg = bpArg[mask][v];
    if (kind === 1) {
      addShortestPath(v, arg);
    } else if (kind === 2) {
      reconstructTree(arg, v);
      reconstructTree(mask ^ arg, v);
    } else if (kind === 3) {
      addShortestPath(v, arg);
      reconstructTree(mask, arg);
    }
  };

  const reconstructForest = (mask: number) => {
    const split = forestSplit[mask];
    if (split > 0) {
      reconstructForest(split);
      reconstructForest(mask ^ split);
    } else {
      const r = forestRoot[mask];
      if (r >= 0) reconstructTree(mask, r);
    }
  };

  reconstructForest(fullMask);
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
  const { constraints } = request;
  const rawOrigins =
    request.originIds && request.originIds.length > 0
      ? request.originIds
      : [request.originId];
  const origins = Array.from(
    new Set(rawOrigins.filter((id) => fullGraph.speciesById.has(id))),
  );
  const originId = origins[0] ?? request.originId;
  const originSet = new Set(origins);
  const uniqueTargets = Array.from(new Set(request.targetIds));
  const protectedIds = new Set<PalId>([...origins, ...uniqueTargets]);

  onProgress?.({
    phase: "filtering",
    percent: 18,
    elapsedMs: Math.round(nowMs() - t0),
    visitedNodes: 0,
    evaluatedEdges: fullGraph.totalEdges,
  });

  const filteredGraph = applyConstraints(fullGraph, constraints, protectedIds);
  const { dist: forwardDist, nearestOrigin } =
    computeMultiOriginForwardDistances(
      filteredGraph,
      origins,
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
  const sameOriginTargets: PalId[] = [];
  const unreachable: UnreachableTarget[] = [];
  const individualShortestDepths: Record<PalId, number> = {};
  const bestOriginByTarget: Record<PalId, PalId> = {};
  const targetDags: Record<PalId, TargetDagResult> = {};
  const reverseDists = new Map<PalId, Map<PalId, number>>();

  let baselineIndividualSum = 0;

  for (const tid of uniqueTargets) {
    // Same-species breeding when target is also one of the origins (1 step)
    if (originSet.has(tid)) {
      const selfEdge = filteredGraph.selfEdges.get(tid);
      if (selfEdge && selfEdge.partners.length > 0 && constraints.maxDepth >= 1) {
        reachableTargetIds.push(tid);
        sameOriginTargets.push(tid);
        individualShortestDepths[tid] = 1;
        bestOriginByTarget[tid] = tid;
        baselineIndividualSum += 1;
        reverseDists.set(tid, new Map([[tid, 0]]));
        targetDags[tid] = {
          originId: tid,
          targetId: tid,
          reachable: true,
          shortestDepth: 1,
          maxIncludedDepth: 1,
          nodes: [
            { palId: tid, depth: 0 },
            { palId: tid, depth: 1 },
          ],
          edges: [selfEdge],
          samplePaths: [[tid, tid]],
          totalPathsEstimate: selfEdge.partners.length,
          truncated: false,
        };
      } else {
        unreachable.push({ targetId: tid, reason: "FILTERED_OUT" });
        targetDags[tid] = {
          originId: tid,
          targetId: tid,
          reachable: false,
          unreachableReason: "FILTERED_OUT",
          shortestDepth: null,
          maxIncludedDepth: null,
          nodes: [],
          edges: [],
          samplePaths: [],
          totalPathsEstimate: 0,
          truncated: false,
        };
      }
      continue;
    }

    const dFiltered = forwardDist.get(tid);
    if (dFiltered !== undefined && dFiltered <= constraints.maxDepth) {
      const bestOrig = nearestOrigin.get(tid) ?? originId;
      reachableTargetIds.push(tid);
      individualShortestDepths[tid] = dFiltered;
      bestOriginByTarget[tid] = bestOrig;
      baselineIndividualSum += dFiltered;
      reverseDists.set(
        tid,
        computeReverseDistances(filteredGraph, tid, constraints.maxDepth),
      );
      targetDags[tid] = buildTargetDag(
        filteredGraph,
        fullGraph,
        bestOrig,
        tid,
        {
          maxDepth: constraints.maxDepth,
          depthSlack: constraints.depthSlack,
          maxEnumeratedPaths: request.maxEnumeratedPaths,
        },
      );
      continue;
    }

    // Unreachable directly from all origins within maxDepth -> classify reason
    const targetSpecies = fullGraph.speciesById.get(tid);
    if (targetSpecies?.selfBreedOnly) {
      unreachable.push({ targetId: tid, reason: "SELF_BREED_ONLY" });
    } else {
      const { dist: unboundedFiltered } = computeMultiOriginForwardDistances(
        filteredGraph,
        origins,
        10,
      );
      if (unboundedFiltered.has(tid)) {
        unreachable.push({ targetId: tid, reason: "DEPTH_EXCEEDED" });
      } else {
        const { dist: unboundedFull } = computeMultiOriginForwardDistances(
          fullGraph,
          origins,
          10,
        );
        unreachable.push({
          targetId: tid,
          reason: unboundedFull.has(tid) ? "FILTERED_OUT" : "SELF_BREED_ONLY",
        });
      }
    }
    const reason = unreachable[unreachable.length - 1]!.reason;
    targetDags[tid] = {
      originId,
      targetId: tid,
      reachable: false,
      unreachableReason: reason,
      shortestDepth: null,
      maxIncludedDepth: null,
      nodes: [],
      edges: [],
      samplePaths: [],
      totalPathsEstimate: 0,
      truncated: false,
    };
  }

  // 0.5 Iterative target chaining:
  // If target B exceeded maxDepth from all origins, but another target C was already reached
  // (so the player will own C), allow chaining A -> ... -> C -> ... -> B when d(C, B) <= maxDepth.
  const chainedTargets: Record<PalId, ChainedTargetInfo> = {};
  const acquiredDepth = new Map<PalId, number>();
  for (const tid of reachableTargetIds) {
    if (!originSet.has(tid)) {
      acquiredDepth.set(tid, individualShortestDepths[tid]);
    }
  }
  const forwardFromTarget = new Map<PalId, ReadonlyMap<PalId, number>>();

  const mergeChainedDag = (
    prefixDag: TargetDagResult,
    segmentDag: TargetDagResult,
    viaDepth: number,
    targetId: PalId,
    totalDepth: number,
  ): TargetDagResult => {
    const nodeDepthMap = new Map<PalId, number>();
    for (const n of prefixDag.nodes) {
      const prev = nodeDepthMap.get(n.palId);
      if (prev === undefined || n.depth < prev) {
        nodeDepthMap.set(n.palId, n.depth);
      }
    }
    for (const n of segmentDag.nodes) {
      const shifted = viaDepth + n.depth;
      const prev = nodeDepthMap.get(n.palId);
      if (prev === undefined || shifted < prev) {
        nodeDepthMap.set(n.palId, shifted);
      }
    }
    const nodes: DagNode[] = Array.from(nodeDepthMap.entries())
      .map(([palId, depth]) => ({ palId, depth }))
      .sort((a, b) => a.depth - b.depth || a.palId.localeCompare(b.palId));

    const edgeMap = new Map<string, TransitionEdge>();
    for (const e of prefixDag.edges) edgeMap.set(`${e.from}\0${e.to}`, e);
    for (const e of segmentDag.edges) edgeMap.set(`${e.from}\0${e.to}`, e);

    return {
      originId,
      targetId,
      reachable: true,
      shortestDepth: totalDepth,
      maxIncludedDepth: totalDepth + constraints.depthSlack,
      nodes,
      edges: Array.from(edgeMap.values()),
      samplePaths: segmentDag.samplePaths,
      totalPathsEstimate: Math.max(
        1,
        prefixDag.totalPathsEstimate * segmentDag.totalPathsEstimate,
      ),
      truncated: prefixDag.truncated || segmentDag.truncated,
    };
  };

  let unlockedInRound = true;
  while (unlockedInRound && acquiredDepth.size > 0) {
    unlockedInRound = false;
    for (const acqId of acquiredDepth.keys()) {
      if (!forwardFromTarget.has(acqId)) {
        forwardFromTarget.set(
          acqId,
          computeForwardDistances(filteredGraph, acqId, constraints.maxDepth),
        );
      }
    }

    const newlyUnlocked: Array<{
      targetId: PalId;
      viaTargetId: PalId;
      segmentDepth: number;
      totalDepth: number;
    }> = [];

    for (const u of unreachable) {
      if (u.reason !== "DEPTH_EXCEEDED") continue;
      let bestVia: PalId | null = null;
      let bestSeg = INF;
      let bestTotal = INF;

      for (const [viaId, viaDepth] of acquiredDepth.entries()) {
        if (viaId === u.targetId) continue;
        const seg = forwardFromTarget.get(viaId)?.get(u.targetId);
        if (seg === undefined || seg > constraints.maxDepth) continue;
        const total = viaDepth + seg;
        if (
          total < bestTotal ||
          (total === bestTotal && seg < bestSeg) ||
          (total === bestTotal &&
            seg === bestSeg &&
            bestVia !== null &&
            viaId.localeCompare(bestVia) < 0)
        ) {
          bestVia = viaId;
          bestSeg = seg;
          bestTotal = total;
        }
      }

      if (bestVia !== null) {
        newlyUnlocked.push({
          targetId: u.targetId,
          viaTargetId: bestVia,
          segmentDepth: bestSeg,
          totalDepth: bestTotal,
        });
      }
    }

    if (newlyUnlocked.length > 0) {
      unlockedInRound = true;
      const unlockedSet = new Set(newlyUnlocked.map((x) => x.targetId));
      for (let i = unreachable.length - 1; i >= 0; i--) {
        if (unlockedSet.has(unreachable[i].targetId)) {
          unreachable.splice(i, 1);
        }
      }

      for (const item of newlyUnlocked) {
        reachableTargetIds.push(item.targetId);
        individualShortestDepths[item.targetId] = item.totalDepth;
        bestOriginByTarget[item.targetId] =
          bestOriginByTarget[item.viaTargetId] ?? originId;
        baselineIndividualSum += item.totalDepth;
        acquiredDepth.set(item.targetId, item.totalDepth);
        chainedTargets[item.targetId] = {
          viaTargetId: item.viaTargetId,
          segmentDepth: item.segmentDepth,
          totalDepth: item.totalDepth,
        };
        reverseDists.set(
          item.targetId,
          computeReverseDistances(filteredGraph, item.targetId, constraints.maxDepth),
        );
        const segDag = buildTargetDag(
          filteredGraph,
          fullGraph,
          item.viaTargetId,
          item.targetId,
          {
            maxDepth: constraints.maxDepth,
            depthSlack: constraints.depthSlack,
            maxEnumeratedPaths: request.maxEnumeratedPaths,
          },
          forwardFromTarget.get(item.viaTargetId),
        );
        targetDags[item.targetId] = mergeChainedDag(
          targetDags[item.viaTargetId],
          segDag,
          acquiredDepth.get(item.viaTargetId)!,
          item.targetId,
          item.totalDepth,
        );
      }
    }
  }

  onProgress?.({
    phase: "steiner-dp",
    percent: 76,
    elapsedMs: Math.round(nowMs() - t0),
    visitedNodes: forwardDist.size,
    evaluatedEdges: filteredGraph.totalEdges,
  });

  // 1. Common bridge hub ranking
  const crossTargets = reachableTargetIds.filter((t) => !originSet.has(t));
  const bridgeHubs: BridgeHubCandidate[] = [];

  if (crossTargets.length >= 2) {
    for (const [midId, dAM] of forwardDist.entries()) {
      if (originSet.has(midId) || dAM === 0 || dAM > constraints.maxDepth) continue;
      const covered: PalId[] = [];
      let sumMB = 0;
      let sumIndivCovered = 0;
      let detourCount = 0;

      for (const tid of crossTargets) {
        const dMB = reverseDists.get(tid)?.get(midId);
        if (dMB === undefined) continue;
        const indiv = individualShortestDepths[tid];
        const isChained = Boolean(chainedTargets[tid]);
        const limit = isChained
          ? indiv + constraints.depthSlack
          : Math.min(constraints.maxDepth, indiv + constraints.depthSlack);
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
        const uncoveredSum = crossTargets
          .filter((t) => !covered.includes(t))
          .reduce((acc, t) => acc + individualShortestDepths[t], 0);
        bridgeHubs.push({
          bridgeId: midId,
          coveredTargetIds: covered,
          totalReachableTargets: crossTargets.length,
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

  // 2. Integrated Plans (Exact Steiner Forest DP for k <= 8, Heuristic for k > 8)
  const solverMode: SolverMode = crossTargets.length <= 8 ? "exact" : "heuristic";
  const minStepsPlans: IntegratedPlan[] = [];
  let preserveShortestPlan: IntegratedPlan | null = null;

  if (crossTargets.length === 0 && sameOriginTargets.length > 0) {
    const selfOnlyPlan = buildPlanFromEdgePairs(
      "plan-1",
      "경로 1",
      origins,
      reachableTargetIds,
      [],
      sameOriginTargets,
      filteredGraph,
      baselineIndividualSum,
      individualShortestDepths,
    );
    minStepsPlans.push(selfOnlyPlan);
    preserveShortestPlan = buildPlanFromEdgePairs(
      "plan-preserve-shortest",
      "개별 최단안",
      origins,
      reachableTargetIds,
      [],
      sameOriginTargets,
      filteredGraph,
      baselineIndividualSum,
      individualShortestDepths,
    );
  } else if (crossTargets.length > 0) {
    // Candidate node pool: all origins + union of all bounded target DAGs
    const candidateSet = new Set<PalId>(origins);
    const shortestOnlyOut = new Map<PalId, Set<PalId>>();

    for (const tid of crossTargets) {
      const dag = targetDags[tid];
      for (const n of dag.nodes) candidateSet.add(n.palId);
      const chain = chainedTargets[tid];
      const rDist = reverseDists.get(tid)!;
      if (chain) {
        const viaForward = forwardFromTarget.get(chain.viaTargetId);
        for (const e of dag.edges) {
          const dFromVia = viaForward?.get(e.from);
          const dToB = rDist.get(e.to);
          if (
            dFromVia !== undefined &&
            dToB !== undefined &&
            dFromVia + 1 + dToB === chain.segmentDepth
          ) {
            let s = shortestOnlyOut.get(e.from);
            if (!s) {
              s = new Set();
              shortestOnlyOut.set(e.from, s);
            }
            s.add(e.to);
          }
        }
      } else {
        const dMin = individualShortestDepths[tid];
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
    }

    const candidateNodes = Array.from(candidateSet);
    const crossTargetSet = new Set(crossTargets);

    if (solverMode === "exact") {
      const primaryEdges = solveSteinerForest(
        filteredGraph,
        origins,
        crossTargets,
        candidateNodes,
      );
      if (primaryEdges) {
        const plan1 = buildPlanFromEdgePairs(
          "plan-1",
          "경로 1",
          origins,
          reachableTargetIds,
          primaryEdges,
          sameOriginTargets,
          filteredGraph,
          baselineIndividualSum,
          individualShortestDepths,
        );
        minStepsPlans.push(plan1);

        // Generate an alternative route by avoiding primary bridge (or disabling outgoing relay from a target)
        if (plan1.bridgeIds.length > 0) {
          const primaryBridge = plan1.bridgeIds[0];
          let altEdges: [PalId, PalId][] | null = null;
          if (!crossTargetSet.has(primaryBridge)) {
            const altNodes = candidateNodes.filter((id) => id !== primaryBridge);
            altEdges = solveSteinerForest(
              filteredGraph,
              origins,
              crossTargets,
              altNodes,
            );
          } else {
            const noRelayOut = new Map<PalId, PalId[]>();
            for (const u of candidateNodes) {
              if (u === primaryBridge) {
                noRelayOut.set(u, []);
              } else {
                const outs = (filteredGraph.outEdges.get(u) ?? [])
                  .filter((e) => candidateSet.has(e.to))
                  .map((e) => e.to);
                noRelayOut.set(u, outs);
              }
            }
            altEdges = solveSteinerForest(
              filteredGraph,
              origins,
              crossTargets,
              candidateNodes,
              noRelayOut,
            );
          }
          if (altEdges) {
            const plan2 = buildPlanFromEdgePairs(
              "plan-2",
              "경로 2",
              origins,
              reachableTargetIds,
              altEdges,
              sameOriginTargets,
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
      const shortestPreservedEdges = solveSteinerForest(
        filteredGraph,
        origins,
        crossTargets,
        candidateNodes,
        restrictedMap,
      );
      if (shortestPreservedEdges) {
        preserveShortestPlan = buildPlanFromEdgePairs(
          "plan-preserve-shortest",
          "개별 최단안",
          origins,
          reachableTargetIds,
          shortestPreservedEdges,
          sameOriginTargets,
          filteredGraph,
          baselineIndividualSum,
          individualShortestDepths,
        );
      }
    } else {
      // Heuristic for k > 8: pick top bridge hub if it saves steps + direct/chained shortest paths for rest
      const edgePairs: [PalId, PalId][] = [];
      const topHub = bridgeHubs[0];
      const covered = new Set<PalId>();
      if (topHub && topHub.savedSteps > 0) {
        const hubOrig = nearestOrigin.get(topHub.bridgeId) ?? originId;
        edgePairs.push(
          ...shortestPathEdges(
            filteredGraph,
            hubOrig,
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
      for (const tid of crossTargets) {
        if (!covered.has(tid)) {
          const chain = chainedTargets[tid];
          if (chain) {
            edgePairs.push(
              ...shortestPathEdges(
                filteredGraph,
                chain.viaTargetId,
                tid,
                constraints.maxDepth,
              ),
            );
          } else {
            const bestOrig = bestOriginByTarget[tid] ?? originId;
            edgePairs.push(
              ...shortestPathEdges(filteredGraph, bestOrig, tid, constraints.maxDepth),
            );
          }
        }
      }
      minStepsPlans.push(
        buildPlanFromEdgePairs(
          "plan-heuristic-1",
          "추천 통합안",
          origins,
          reachableTargetIds,
          edgePairs,
          sameOriginTargets,
          filteredGraph,
          baselineIndividualSum,
          individualShortestDepths,
        ),
      );

      const directEdges: [PalId, PalId][] = [];
      for (const tid of crossTargets) {
        const chain = chainedTargets[tid];
        if (chain) {
          directEdges.push(
            ...shortestPathEdges(
              filteredGraph,
              chain.viaTargetId,
              tid,
              constraints.maxDepth,
            ),
          );
        } else {
          const bestOrig = bestOriginByTarget[tid] ?? originId;
          directEdges.push(
            ...shortestPathEdges(filteredGraph, bestOrig, tid, constraints.maxDepth),
          );
        }
      }
      preserveShortestPlan = buildPlanFromEdgePairs(
        "plan-preserve-shortest",
        "개별 최단안",
        origins,
        reachableTargetIds,
        directEdges,
        sameOriginTargets,
        filteredGraph,
        baselineIndividualSum,
        individualShortestDepths,
      );
    }
  }

  const annotatedMinPlans: IntegratedPlan[] = minStepsPlans.map((plan) => ({
    ...plan,
    swappableNodeCounts: computePlanSwappableCounts(
      filteredGraph,
      plan,
      origins,
      reachableTargetIds,
    ),
  }));
  const annotatedPreservePlan: IntegratedPlan | null = preserveShortestPlan
    ? {
        ...preserveShortestPlan,
        swappableNodeCounts: computePlanSwappableCounts(
          filteredGraph,
          preserveShortestPlan,
          origins,
          reachableTargetIds,
        ),
      }
    : null;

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
    originIds: origins,
    targetIds: uniqueTargets,
    reachableTargetIds,
    bestOriginByTarget,
    chainedTargets,
    unreachable,
    individualShortestDepths,
    baselineIndividualSum,
    solverMode,
    minStepsPlans: annotatedMinPlans,
    preserveShortestPlan: annotatedPreservePlan,
    bridgeHubs: bridgeHubs.slice(0, 20),
    targetDags,
    exploredNodes: forwardDist.size,
    exploredEdges: filteredGraph.totalEdges,
    elapsedMs,
  };
}
