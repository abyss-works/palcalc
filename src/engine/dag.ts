import type {
  BreedingGraph,
  DagNode,
  PalId,
  TargetDagResult,
  TransitionEdge,
  UnreachableReason,
} from "./types";

export function computeForwardDistances(
  graph: BreedingGraph,
  startId: PalId,
  maxDepth: number,
): Map<PalId, number> {
  const dist = new Map<PalId, number>();
  if (!graph.speciesById.has(startId)) return dist;

  dist.set(startId, 0);
  const queue: PalId[] = [startId];
  let head = 0;

  while (head < queue.length) {
    const u = queue[head++];
    const d = dist.get(u)!;
    if (d >= maxDepth) continue;
    const edges = graph.outEdges.get(u);
    if (!edges) continue;
    for (const e of edges) {
      if (!dist.has(e.to)) {
        dist.set(e.to, d + 1);
        queue.push(e.to);
      }
    }
  }

  return dist;
}

export function computeMultiOriginForwardDistances(
  graph: BreedingGraph,
  originIds: readonly PalId[],
  maxDepth: number,
): { dist: Map<PalId, number>; nearestOrigin: Map<PalId, PalId> } {
  const dist = new Map<PalId, number>();
  const nearestOrigin = new Map<PalId, PalId>();
  const queue: PalId[] = [];

  for (const oid of originIds) {
    if (!graph.speciesById.has(oid) || dist.has(oid)) continue;
    dist.set(oid, 0);
    nearestOrigin.set(oid, oid);
    queue.push(oid);
  }

  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    const d = dist.get(u)!;
    const root = nearestOrigin.get(u)!;
    if (d >= maxDepth) continue;
    const edges = graph.outEdges.get(u);
    if (!edges) continue;
    for (const e of edges) {
      if (!dist.has(e.to)) {
        dist.set(e.to, d + 1);
        nearestOrigin.set(e.to, root);
        queue.push(e.to);
      }
    }
  }

  return { dist, nearestOrigin };
}

export function computeReverseDistances(
  graph: BreedingGraph,
  targetId: PalId,
  maxDepth: number,
): Map<PalId, number> {
  const dist = new Map<PalId, number>();
  if (!graph.speciesById.has(targetId)) return dist;

  dist.set(targetId, 0);
  const queue: PalId[] = [targetId];
  let head = 0;

  while (head < queue.length) {
    const v = queue[head++];
    const d = dist.get(v)!;
    if (d >= maxDepth) continue;
    const edges = graph.inEdges.get(v);
    if (!edges) continue;
    for (const e of edges) {
      if (!dist.has(e.from)) {
        dist.set(e.from, d + 1);
        queue.push(e.from);
      }
    }
  }

  return dist;
}

export function classifyTargetReachability(
  fullGraph: BreedingGraph,
  filteredGraph: BreedingGraph,
  originId: PalId,
  targetId: PalId,
  maxDepth: number,
  filteredDistFromOrigin: ReadonlyMap<PalId, number>,
): { reachable: true; shortestDepth: number } | { reachable: false; reason: UnreachableReason } {
  if (originId === targetId) {
    return { reachable: true, shortestDepth: 0 };
  }

  const targetSpecies = fullGraph.speciesById.get(targetId);
  if (targetSpecies?.selfBreedOnly) {
    return { reachable: false, reason: "SELF_BREED_ONLY" };
  }

  const dFiltered = filteredDistFromOrigin.get(targetId);
  if (dFiltered !== undefined && dFiltered <= maxDepth) {
    return { reachable: true, shortestDepth: dFiltered };
  }

  const unboundedFiltered = computeForwardDistances(filteredGraph, originId, 10);
  if (unboundedFiltered.has(targetId)) {
    return { reachable: false, reason: "DEPTH_EXCEEDED" };
  }

  const unboundedFull = computeForwardDistances(fullGraph, originId, 10);
  if (unboundedFull.has(targetId)) {
    return { reachable: false, reason: "FILTERED_OUT" };
  }

  return { reachable: false, reason: "SELF_BREED_ONLY" };
}

export function buildTargetDag(
  filteredGraph: BreedingGraph,
  fullGraph: BreedingGraph,
  originId: PalId,
  targetId: PalId,
  options: {
    maxDepth: number;
    depthSlack: number;
    maxEnumeratedPaths?: number;
  },
  cachedForwardDist?: ReadonlyMap<PalId, number>,
): TargetDagResult {
  const forwardDist =
    cachedForwardDist ??
    computeForwardDistances(filteredGraph, originId, options.maxDepth);

  const reach = classifyTargetReachability(
    fullGraph,
    filteredGraph,
    originId,
    targetId,
    options.maxDepth,
    forwardDist,
  );

  if (!reach.reachable) {
    return {
      originId,
      targetId,
      reachable: false,
      unreachableReason: reach.reason,
      shortestDepth: null,
      maxIncludedDepth: null,
      nodes: [],
      edges: [],
      samplePaths: [],
      totalPathsEstimate: 0,
      truncated: false,
    };
  }

  const shortestDepth = reach.shortestDepth;
  if (shortestDepth === 0) {
    return {
      originId,
      targetId,
      reachable: true,
      shortestDepth: 0,
      maxIncludedDepth: 0,
      nodes: [{ palId: originId, depth: 0 }],
      edges: [],
      samplePaths: [[originId]],
      totalPathsEstimate: 1,
      truncated: false,
    };
  }

  const maxAllowed = Math.min(options.maxDepth, shortestDepth + options.depthSlack);
  const reverseDist = computeReverseDistances(filteredGraph, targetId, maxAllowed);

  const nodeDepths = new Map<PalId, number>();
  for (const [id, dA] of forwardDist.entries()) {
    const dB = reverseDist.get(id);
    if (dB !== undefined && dA + dB <= maxAllowed) {
      nodeDepths.set(id, dA);
    }
  }

  const edges: TransitionEdge[] = [];
  const dagOut = new Map<PalId, TransitionEdge[]>();
  let maxIncomingToTarget = -1;
  for (const [u, dA] of nodeDepths.entries()) {
    const out = filteredGraph.outEdges.get(u);
    if (!out) continue;
    for (const e of out) {
      const dB = reverseDist.get(e.to);
      if (dB !== undefined && dA + 1 + dB <= maxAllowed && nodeDepths.has(e.to)) {
        edges.push(e);
        if (e.to === targetId && dA > maxIncomingToTarget) {
          maxIncomingToTarget = dA;
        }
        const list = dagOut.get(u) ?? [];
        list.push(e);
        dagOut.set(u, list);
      }
    }
  }

  if (maxIncomingToTarget >= 0) {
    const currTargetDepth = nodeDepths.get(targetId) ?? shortestDepth;
    if (maxIncomingToTarget >= currTargetDepth) {
      nodeDepths.set(targetId, maxIncomingToTarget + 1);
    }
  }

  const maxPaths = options.maxEnumeratedPaths ?? 40;
  const samplePaths: PalId[][] = [];
  let totalPathsEstimate = 0;
  let truncated = false;
  const visited = new Set<PalId>([originId]);
  const stack: PalId[] = [originId];

  const dfs = (u: PalId, depth: number) => {
    if (totalPathsEstimate > maxPaths * 4) {
      truncated = true;
      return;
    }
    if (u === targetId) {
      totalPathsEstimate++;
      if (samplePaths.length < maxPaths) {
        samplePaths.push([...stack]);
      } else {
        truncated = true;
      }
      return;
    }
    if (depth >= maxAllowed) return;
    const nextEdges = dagOut.get(u);
    if (!nextEdges) return;
    for (const e of nextEdges) {
      if (visited.has(e.to)) continue;
      const rem = reverseDist.get(e.to);
      if (rem === undefined || depth + 1 + rem > maxAllowed) continue;
      visited.add(e.to);
      stack.push(e.to);
      dfs(e.to, depth + 1);
      stack.pop();
      visited.delete(e.to);
      if (truncated && samplePaths.length >= maxPaths && totalPathsEstimate > maxPaths * 4) {
        return;
      }
    }
  };

  dfs(originId, 0);

  const nodes: DagNode[] = Array.from(nodeDepths.entries())
    .map(([palId, depth]) => ({ palId, depth }))
    .sort((a, b) => a.depth - b.depth || a.palId.localeCompare(b.palId));

  return {
    originId,
    targetId,
    reachable: true,
    shortestDepth,
    maxIncludedDepth: maxAllowed,
    nodes,
    edges,
    samplePaths,
    totalPathsEstimate,
    truncated,
  };
}
