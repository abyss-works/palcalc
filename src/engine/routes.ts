import { computeReverseDistances } from "./dag";
import { applyConstraints } from "./graph";
import type {
  BreedingGraph,
  PalId,
  TargetRouteDepthBucket,
  TargetRouteEdgeSummary,
  TargetRouteOption,
  TargetRoutesRequest,
  TargetRoutesResult,
  TransitionEdge,
} from "./types";

const DEEP_POOL_CAP = 320;
const DEEP_CALL_CAP = 25_000;

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function toEdgeSummary(edge: TransitionEdge): TargetRouteEdgeSummary {
  return {
    from: edge.from,
    to: edge.to,
    partners: edge.partners,
    hasSpecial: edge.hasSpecial,
  };
}

function makeRouteOption(
  palIds: readonly PalId[],
  edges: readonly TransitionEdge[],
  ownedSet: ReadonlySet<PalId>,
  isSelfBreed: boolean,
): TargetRouteOption {
  let ownedIntermediateCount = 0;
  for (let i = 1; i < palIds.length - 1; i++) {
    if (ownedSet.has(palIds[i]!)) ownedIntermediateCount++;
  }

  let ownedPartnerHopCount = 0;
  let minPartnerCount = Number.POSITIVE_INFINITY;
  let totalPartnerCount = 0;
  let hasSpecial = false;

  for (const edge of edges) {
    const count = edge.partners.length;
    if (count < minPartnerCount) minPartnerCount = count;
    totalPartnerCount += count;
    if (edge.hasSpecial) hasSpecial = true;
    if (edge.partners.some((p) => ownedSet.has(p.partnerId))) {
      ownedPartnerHopCount++;
    }
  }

  if (!Number.isFinite(minPartnerCount)) minPartnerCount = 0;

  return {
    id: palIds.join(">"),
    originId: palIds[0]!,
    targetId: palIds[palIds.length - 1]!,
    steps: edges.length,
    palIds: [...palIds],
    edges: edges.map(toEdgeSummary),
    ownedIntermediateCount,
    ownedPartnerHopCount,
    minPartnerCount,
    totalPartnerCount,
    hasSpecial,
    isSelfBreed,
  };
}

function matchesFilter(
  palIds: readonly PalId[],
  edges: readonly TransitionEdge[],
  filterSet: ReadonlySet<PalId> | null,
): boolean {
  if (!filterSet || filterSet.size === 0) return true;
  for (let i = 1; i < palIds.length - 1; i++) {
    if (filterSet.has(palIds[i]!)) return true;
  }
  for (const edge of edges) {
    for (const p of edge.partners) {
      if (filterSet.has(p.partnerId)) return true;
    }
  }
  return false;
}

function compareRoutes(
  a: TargetRouteOption,
  b: TargetRouteOption,
  graph: BreedingGraph,
): number {
  const ownedA = a.ownedIntermediateCount + a.ownedPartnerHopCount;
  const ownedB = b.ownedIntermediateCount + b.ownedPartnerHopCount;
  if (ownedA !== ownedB) return ownedB - ownedA;
  if (a.hasSpecial !== b.hasSpecial) return a.hasSpecial ? -1 : 1;
  if (a.minPartnerCount !== b.minPartnerCount) {
    return b.minPartnerCount - a.minPartnerCount;
  }
  if (a.totalPartnerCount !== b.totalPartnerCount) {
    return b.totalPartnerCount - a.totalPartnerCount;
  }

  const len = Math.min(a.palIds.length, b.palIds.length);
  for (let i = 1; i < len - 1; i++) {
    const da = graph.speciesById.get(a.palIds[i]!)?.dexNumber ?? 9999;
    const db = graph.speciesById.get(b.palIds[i]!)?.dexNumber ?? 9999;
    if (da !== db) return da - db;
  }

  return a.id.localeCompare(b.id);
}

function scoreOutgoingEdge(
  edge: TransitionEdge,
  graph: BreedingGraph,
  ownedSet: ReadonlySet<PalId>,
  filterSet: ReadonlySet<PalId> | null,
): number {
  let score = 0;
  if (filterSet) {
    if (filterSet.has(edge.to)) score += 4000;
    if (edge.partners.some((p) => filterSet.has(p.partnerId))) score += 2500;
  }
  if (ownedSet.has(edge.to)) score += 1000;
  if (edge.partners.some((p) => ownedSet.has(p.partnerId))) score += 500;
  if (edge.hasSpecial) score += 120;
  score += Math.min(edge.partners.length, 60) * 4;
  const dex = graph.speciesById.get(edge.to)?.dexNumber ?? 9999;
  score -= dex * 0.01;
  return score;
}

function enumerateFromOrigins(
  filteredGraph: BreedingGraph,
  edgeByPair: ReadonlyMap<PalId, ReadonlyMap<PalId, TransitionEdge>>,
  origins: readonly PalId[],
  targetId: PalId,
  maxDepth: number,
  ownedSet: ReadonlySet<PalId>,
  filterSet: ReadonlySet<PalId> | null,
  limitPerDepth: number,
  prefixPalIds: readonly PalId[] = [],
  prefixEdges: readonly TransitionEdge[] = [],
): TargetRouteDepthBucket[] {
  const reverseDist = computeReverseDistances(filteredGraph, targetId, maxDepth);
  const blockedPrefix = new Set<PalId>(prefixPalIds);
  const sortedOutCache = new Map<PalId, readonly TransitionEdge[]>();

  const getSortedOut = (u: PalId): readonly TransitionEdge[] => {
    const cached = sortedOutCache.get(u);
    if (cached) return cached;
    const raw = filteredGraph.outEdges.get(u) ?? [];
    const sorted = [...raw].sort((a, b) => {
      const diff =
        scoreOutgoingEdge(b, filteredGraph, ownedSet, filterSet) -
        scoreOutgoingEdge(a, filteredGraph, ownedSet, filterSet);
      if (diff !== 0) return diff;
      return a.to.localeCompare(b.to);
    });
    sortedOutCache.set(u, sorted);
    return sorted;
  };

  const buckets: TargetRouteDepthBucket[] = [];
  const stepOffset = prefixEdges.length;

  for (let steps = 1; steps <= maxDepth; steps++) {
    const seenIds = new Set<string>();
    const collected: TargetRouteOption[] = [];
    let truncated = false;

    const pushCandidate = (
      segPals: readonly PalId[],
      segEdges: readonly TransitionEdge[],
      isSelfBreed: boolean,
    ) => {
      const fullPals =
        prefixPalIds.length > 0 ? [...prefixPalIds, ...segPals] : segPals;
      const fullEdges =
        prefixEdges.length > 0 ? [...prefixEdges, ...segEdges] : segEdges;
      if (!matchesFilter(fullPals, fullEdges, filterSet)) return;
      const opt = makeRouteOption(fullPals, fullEdges, ownedSet, isSelfBreed);
      if (seenIds.has(opt.id)) return;
      seenIds.add(opt.id);
      collected.push(opt);
    };

    if (steps === 1) {
      for (const oid of origins) {
        if (oid === targetId) {
          const selfEdge = filteredGraph.selfEdges.get(oid);
          if (selfEdge && selfEdge.partners.length > 0) {
            pushCandidate([oid, oid], [selfEdge], true);
          }
          continue;
        }
        const direct = edgeByPair.get(oid)?.get(targetId);
        if (direct && direct.partners.length > 0) {
          pushCandidate([oid, targetId], [direct], false);
        }
      }
    } else if (steps === 2) {
      for (const oid of origins) {
        const out = filteredGraph.outEdges.get(oid) ?? [];
        for (const e1 of out) {
          const mid = e1.to;
          if (mid === oid || mid === targetId || blockedPrefix.has(mid)) continue;
          const e2 = edgeByPair.get(mid)?.get(targetId);
          if (!e2 || e2.partners.length === 0) continue;
          pushCandidate([oid, mid, targetId], [e1, e2], false);
        }
      }
    } else {
      let calls = 0;

      for (const oid of origins) {
        if (collected.length >= DEEP_POOL_CAP || calls >= DEEP_CALL_CAP) {
          truncated = true;
          break;
        }
        const dFromOrigin = reverseDist.get(oid);
        if (oid !== targetId && (dFromOrigin === undefined || dFromOrigin > steps)) {
          continue;
        }

        const visited = new Set<PalId>(blockedPrefix);
        visited.add(oid);
        const palStack: PalId[] = [oid];
        const edgeStack: TransitionEdge[] = [];

        const dfs = (u: PalId, depth: number) => {
          if (collected.length >= DEEP_POOL_CAP || calls >= DEEP_CALL_CAP) {
            truncated = true;
            return;
          }
          calls++;
          const rem = steps - depth;
          if (rem === 1) {
            const lastEdge = edgeByPair.get(u)?.get(targetId);
            if (lastEdge && lastEdge.partners.length > 0) {
              palStack.push(targetId);
              edgeStack.push(lastEdge);
              pushCandidate(palStack, edgeStack, false);
              edgeStack.pop();
              palStack.pop();
            }
            return;
          }

          const out = getSortedOut(u);
          for (const e of out) {
            const next = e.to;
            if (next === targetId || visited.has(next)) continue;
            const remDist = reverseDist.get(next);
            if (remDist === undefined || remDist > rem - 1) continue;

            visited.add(next);
            palStack.push(next);
            edgeStack.push(e);
            dfs(next, depth + 1);
            edgeStack.pop();
            palStack.pop();
            visited.delete(next);

            if (collected.length >= DEEP_POOL_CAP || calls >= DEEP_CALL_CAP) {
              truncated = true;
              return;
            }
          }
        };

        dfs(oid, 0);
      }
    }

    if (collected.length > 0) {
      collected.sort((a, b) => compareRoutes(a, b, filteredGraph));
      buckets.push({
        steps: stepOffset + steps,
        totalCount: collected.length,
        truncated,
        routes: collected.slice(0, limitPerDepth),
      });
    }
  }

  return buckets;
}

export function findTargetRoutes(
  fullGraph: BreedingGraph,
  request: TargetRoutesRequest,
): TargetRoutesResult {
  const t0 = nowMs();
  const maxDepth = Math.max(1, Math.min(5, Math.floor(request.constraints.maxDepth)));
  const limitPerDepth = Math.max(
    10,
    Math.min(200, Math.floor(request.limitPerDepth ?? 60)),
  );
  const origins = Array.from(
    new Set(request.originIds.filter((id) => fullGraph.speciesById.has(id))),
  );
  const targetId = request.targetId;

  if (origins.length === 0 || !fullGraph.speciesById.has(targetId)) {
    return {
      originIds: origins,
      targetId,
      maxDepthSearched: maxDepth,
      shortestDepth: null,
      buckets: [],
      elapsedMs: Math.max(0, Math.round(nowMs() - t0)),
    };
  }

  const protectedIds = new Set<PalId>([
    ...origins,
    targetId,
    ...(request.chainedPrefixPath ?? []),
  ]);
  const filteredGraph = applyConstraints(
    fullGraph,
    request.constraints,
    protectedIds,
  );

  const edgeByPair = new Map<PalId, Map<PalId, TransitionEdge>>();
  for (const [fromId, list] of filteredGraph.outEdges.entries()) {
    const inner = new Map<PalId, TransitionEdge>();
    for (const edge of list) {
      inner.set(edge.to, edge);
    }
    edgeByPair.set(fromId, inner);
  }

  const ownedSet = new Set<PalId>(request.ownedPalIds ?? []);
  const filterSet =
    request.filterPalIds && request.filterPalIds.length > 0
      ? new Set<PalId>(request.filterPalIds)
      : null;

  let buckets = enumerateFromOrigins(
    filteredGraph,
    edgeByPair,
    origins,
    targetId,
    maxDepth,
    ownedSet,
    filterSet,
    limitPerDepth,
  );

  let maxDepthSearched = maxDepth;

  // Fallback for chained targets unlocked via another already-acquired target
  if (
    buckets.length === 0 &&
    request.chainedViaTargetId &&
    request.chainedPrefixPath &&
    request.chainedPrefixPath.length >= 2 &&
    request.chainedPrefixPath[request.chainedPrefixPath.length - 1] ===
      request.chainedViaTargetId
  ) {
    const prefixEdges: TransitionEdge[] = [];
    let prefixValid = true;
    for (let i = 0; i < request.chainedPrefixPath.length - 1; i++) {
      const u = request.chainedPrefixPath[i]!;
      const v = request.chainedPrefixPath[i + 1]!;
      const e = edgeByPair.get(u)?.get(v);
      if (!e) {
        prefixValid = false;
        break;
      }
      prefixEdges.push(e);
    }

    if (prefixValid) {
      const prefixPals = request.chainedPrefixPath.slice(0, -1);
      buckets = enumerateFromOrigins(
        filteredGraph,
        edgeByPair,
        [request.chainedViaTargetId],
        targetId,
        maxDepth,
        ownedSet,
        filterSet,
        limitPerDepth,
        prefixPals,
        prefixEdges,
      );
      maxDepthSearched = prefixEdges.length + maxDepth;
    }
  }

  buckets.sort((a, b) => a.steps - b.steps);

  return {
    originIds: origins,
    targetId,
    maxDepthSearched,
    shortestDepth: buckets[0]?.steps ?? null,
    buckets,
    elapsedMs: Math.max(0, Math.round(nowMs() - t0)),
  };
}
