import { computeReverseDistances } from "./dag";
import { applyConstraints } from "./graph";
import type {
  AncestorOriginSet,
  BreedingGraph,
  CommonAncestorCandidate,
  CommonAncestorRequest,
  CommonAncestorResult,
  PalId,
  UnreachableTarget,
} from "./types";

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function isBetterSet(a: AncestorOriginSet, b: AncestorOriginSet): boolean {
  if (a.coveredTargetIds.length !== b.coveredTargetIds.length) {
    return a.coveredTargetIds.length > b.coveredTargetIds.length;
  }
  if (a.directTargetCount !== b.directTargetCount) {
    return a.directTargetCount > b.directTargetCount;
  }
  if (a.totalStepsSum !== b.totalStepsSum) {
    return a.totalStepsSum < b.totalStepsSum;
  }
  if (a.maxDepthUsed !== b.maxDepthUsed) {
    return a.maxDepthUsed < b.maxDepthUsed;
  }
  if (a.ownedCount !== b.ownedCount) {
    return a.ownedCount > b.ownedCount;
  }
  return a.originIds.join(",").localeCompare(b.originIds.join(",")) < 0;
}

function strictlyImprovesSet(
  candidate: AncestorOriginSet,
  baseline: AncestorOriginSet,
): boolean {
  if (candidate.coveredTargetIds.length > baseline.coveredTargetIds.length) {
    return true;
  }
  if (candidate.coveredTargetIds.length < baseline.coveredTargetIds.length) {
    return false;
  }
  if (candidate.directTargetCount > baseline.directTargetCount) {
    return true;
  }
  if (candidate.directTargetCount < baseline.directTargetCount) {
    return false;
  }
  return candidate.totalStepsSum < baseline.totalStepsSum;
}

export function findCommonAncestors(
  fullGraph: BreedingGraph,
  request: CommonAncestorRequest,
): CommonAncestorResult {
  const t0 = nowMs();
  const seenTargets = new Set<PalId>();
  const targetIds: PalId[] = [];
  for (const tid of request.targetIds) {
    if (fullGraph.speciesById.has(tid) && !seenTargets.has(tid)) {
      seenTargets.add(tid);
      targetIds.push(tid);
    }
  }

  if (targetIds.length === 0) {
    return {
      targetIds: [],
      candidates: [],
      recommendedSets: [],
      selfBreedOnlyTargets: [],
      unreachableTargets: [],
      elapsedMs: Math.max(0, Math.round(nowMs() - t0)),
    };
  }

  const maxDepth = Math.max(1, request.constraints.maxDepth);
  const ownedSet = new Set<PalId>(request.ownedPalIds ?? []);
  const excludedSet = new Set<PalId>(request.constraints.excludedPalIds);
  const targetSet = new Set<PalId>(targetIds);

  const filteredGraph = applyConstraints(
    fullGraph,
    request.constraints,
    targetSet,
  );

  const selfBreedOnlyTargets: PalId[] = [];
  const revDistByTarget = new Map<PalId, Map<PalId, number>>();
  const directPartnerCountByTarget = new Map<PalId, Map<PalId, number>>();

  for (const tid of targetIds) {
    const sp = fullGraph.speciesById.get(tid);
    if (sp?.selfBreedOnly) {
      selfBreedOnlyTargets.push(tid);
    }
    const revDist = computeReverseDistances(filteredGraph, tid, maxDepth);
    if (sp?.selfBreedOnly) {
      // Self-breed-only species can only be produced from itself (depth 0 as origin)
      const selfOnlyMap = new Map<PalId, number>();
      selfOnlyMap.set(tid, 0);
      revDistByTarget.set(tid, selfOnlyMap);
    } else {
      revDistByTarget.set(tid, revDist);
    }

    const dpMap = new Map<PalId, number>();
    for (const edge of filteredGraph.inEdges.get(tid) ?? []) {
      dpMap.set(edge.from, edge.partners.length);
    }
    directPartnerCountByTarget.set(tid, dpMap);
  }

  const candidates: CommonAncestorCandidate[] = [];
  const coveredAnyTarget = new Set<PalId>();

  for (const [palId, sp] of fullGraph.speciesById.entries()) {
    if (excludedSet.has(palId) && !targetSet.has(palId)) continue;

    const coveredTargetIds: PalId[] = [];
    const directTargetIds: PalId[] = [];
    const depthByTarget: Record<PalId, number> = {};
    let totalStepsSum = 0;
    let maxDepthUsed = 0;
    let directPartnerSum = 0;

    for (const tid of targetIds) {
      const d = revDistByTarget.get(tid)?.get(palId);
      if (d === undefined || d > maxDepth) continue;
      coveredTargetIds.push(tid);
      coveredAnyTarget.add(tid);
      depthByTarget[tid] = d;
      totalStepsSum += d;
      if (d > maxDepthUsed) maxDepthUsed = d;
      if (d <= 1) {
        directTargetIds.push(tid);
        if (d === 1) {
          directPartnerSum +=
            directPartnerCountByTarget.get(tid)?.get(palId) ?? 1;
        }
      }
    }

    if (coveredTargetIds.length === 0) continue;

    candidates.push({
      palId,
      coveredTargetIds,
      directTargetIds,
      depthByTarget,
      totalStepsSum,
      maxDepthUsed,
      directPartnerSum,
      isOwned: ownedSet.has(palId),
      isTarget: targetSet.has(palId),
      selfBreedOnly: sp.selfBreedOnly,
    });
  }

  candidates.sort((a, b) => {
    if (a.coveredTargetIds.length !== b.coveredTargetIds.length) {
      return b.coveredTargetIds.length - a.coveredTargetIds.length;
    }
    if (a.directTargetIds.length !== b.directTargetIds.length) {
      return b.directTargetIds.length - a.directTargetIds.length;
    }
    if (a.totalStepsSum !== b.totalStepsSum) {
      return a.totalStepsSum - b.totalStepsSum;
    }
    if (a.maxDepthUsed !== b.maxDepthUsed) {
      return a.maxDepthUsed - b.maxDepthUsed;
    }
    if (a.isOwned !== b.isOwned) {
      return a.isOwned ? -1 : 1;
    }
    if (a.selfBreedOnly !== b.selfBreedOnly) {
      return a.selfBreedOnly ? 1 : -1;
    }
    if (a.directPartnerSum !== b.directPartnerSum) {
      return b.directPartnerSum - a.directPartnerSum;
    }
    const da = fullGraph.speciesById.get(a.palId)?.dexNumber ?? 9999;
    const db = fullGraph.speciesById.get(b.palId)?.dexNumber ?? 9999;
    if (da !== db) return da - db;
    return a.palId.localeCompare(b.palId);
  });

  const candidateById = new Map<PalId, CommonAncestorCandidate>();
  for (const c of candidates) {
    candidateById.set(c.palId, c);
  }

  const evaluateOriginSet = (
    originIds: readonly PalId[],
    label: string,
  ): AncestorOriginSet => {
    const coveredTargetIds: PalId[] = [];
    const assignmentByTarget: Record<PalId, { originId: PalId; depth: number }> =
      {};
    let directTargetCount = 0;
    let totalStepsSum = 0;
    let maxDepthUsed = 0;

    for (const tid of targetIds) {
      let bestOrigin: PalId | null = null;
      let bestDepth = Infinity;
      for (const oid of originIds) {
        const d = candidateById.get(oid)?.depthByTarget[tid];
        if (d !== undefined && d < bestDepth) {
          bestDepth = d;
          bestOrigin = oid;
        }
      }
      if (bestOrigin !== null && Number.isFinite(bestDepth)) {
        coveredTargetIds.push(tid);
        assignmentByTarget[tid] = { originId: bestOrigin, depth: bestDepth };
        totalStepsSum += bestDepth;
        if (bestDepth > maxDepthUsed) maxDepthUsed = bestDepth;
        if (bestDepth <= 1) directTargetCount++;
      }
    }

    let ownedCount = 0;
    for (const oid of originIds) {
      if (ownedSet.has(oid)) ownedCount++;
    }

    return {
      size: originIds.length,
      label,
      originIds: [...originIds],
      coveredTargetIds,
      directTargetCount,
      totalStepsSum,
      maxDepthUsed,
      ownedCount,
      assignmentByTarget,
    };
  };

  const recommendedSets: AncestorOriginSet[] = [];
  if (candidates.length > 0) {
    const best1 = evaluateOriginSet([candidates[0]!.palId], "1종 추천");
    recommendedSets.push(best1);

    // Build a diverse compact pool for exact 2-Pal and refined 3-Pal search
    const poolSet = new Set<PalId>();
    const pool: PalId[] = [];
    const addPool = (id: PalId) => {
      if (pool.length >= 48 || poolSet.has(id) || !candidateById.has(id)) return;
      poolSet.add(id);
      pool.push(id);
    };

    for (const c of candidates.slice(0, 28)) addPool(c.palId);
    for (const tid of targetIds) addPool(tid);
    for (const tid of targetIds) {
      const directParents = candidates
        .filter((c) => c.depthByTarget[tid] === 1)
        .slice(0, 2);
      for (const p of directParents) addPool(p.palId);
    }

    let best2: AncestorOriginSet | null = null;
    if (targetIds.length >= 2 && pool.length >= 2) {
      for (let i = 0; i < pool.length; i++) {
        for (let j = i + 1; j < pool.length; j++) {
          const eval2 = evaluateOriginSet([pool[i]!, pool[j]!], "2종 추천");
          if (!best2 || isBetterSet(eval2, best2)) {
            best2 = eval2;
          }
        }
      }
      if (best2 && strictlyImprovesSet(best2, best1)) {
        recommendedSets.push(best2);
      } else {
        best2 = null;
      }
    }

    if (targetIds.length >= 3 && pool.length >= 3 && best2) {
      let best3: AncestorOriginSet | null = null;
      const basePair = best2.originIds;
      for (const id of pool) {
        if (basePair.includes(id)) continue;
        const eval3 = evaluateOriginSet([...basePair, id], "3종 추천");
        if (!best3 || isBetterSet(eval3, best3)) {
          best3 = eval3;
        }
      }

      // Single-pass 1-swap refinement over pool
      if (best3) {
        let refined = best3;
        for (let slot = 0; slot < 3; slot++) {
          for (const id of pool) {
            if (refined.originIds.includes(id)) continue;
            const swapped = [...refined.originIds];
            swapped[slot] = id;
            const evalSwapped = evaluateOriginSet(swapped, "3종 추천");
            if (isBetterSet(evalSwapped, refined)) {
              refined = evalSwapped;
            }
          }
        }
        if (strictlyImprovesSet(refined, best2)) {
          recommendedSets.push(refined);
        }
      }
    }
  }

  const unreachableTargets: UnreachableTarget[] = [];
  for (const tid of targetIds) {
    if (!coveredAnyTarget.has(tid)) {
      const sp = fullGraph.speciesById.get(tid);
      unreachableTargets.push({
        targetId: tid,
        reason: sp?.selfBreedOnly ? "SELF_BREED_ONLY" : "FILTERED_OUT",
      });
    }
  }

  const maxCandidates = request.maxCandidates ?? 40;
  return {
    targetIds,
    candidates: candidates.slice(0, maxCandidates),
    recommendedSets,
    selfBreedOnlyTargets,
    unreachableTargets,
    elapsedMs: Math.max(0, Math.round(nowMs() - t0)),
  };
}
