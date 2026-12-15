import type { BreedingDataset } from "../data/schema";
import { createRuleIndex, resolveChild } from "./rules";
import type {
  BreedingConstraints,
  BreedingGraph,
  DirectBreedingPair,
  PalId,
  PalRecipeQuery,
  PalRecipeResult,
  PartnerOption,
  PlanEdge,
  TransitionEdge,
} from "./types";

export function buildBreedingGraph(dataset: BreedingDataset): BreedingGraph {
  const index = createRuleIndex(dataset);
  const species = dataset.species;
  const n = species.length;

  const edgePartners = new Map<string, Map<string, PartnerOption>>();
  const selfPartnerMaps = new Map<PalId, Map<string, PartnerOption>>();
  for (const sp of species) {
    const pMap = new Map<string, PartnerOption>();
    pMap.set(`${sp.id}\0ANY`, {
      partnerId: sp.id,
      isSpecial: false,
      genderRule: "ANY",
    });
    selfPartnerMaps.set(sp.id, pMap);
  }
  let totalPairsEvaluated = 0;

  const addTransition = (
    from: PalId,
    to: PalId,
    partner: PartnerOption,
  ) => {
    if (from === to) {
      const pMap = selfPartnerMaps.get(from);
      if (pMap) {
        const pk = `${partner.partnerId}\0${partner.genderRule}`;
        const prev = pMap.get(pk);
        if (!prev || (partner.isSpecial && !prev.isSpecial)) {
          pMap.set(pk, partner);
        }
      }
      return;
    }
    const ek = `${from}\0${to}`;
    let pMap = edgePartners.get(ek);
    if (!pMap) {
      pMap = new Map();
      edgePartners.set(ek, pMap);
    }
    const pk = `${partner.partnerId}\0${partner.genderRule}`;
    const prev = pMap.get(pk);
    if (!prev || (partner.isSpecial && !prev.isSpecial)) {
      pMap.set(pk, partner);
    }
  };

  for (let i = 0; i < n; i++) {
    const a = species[i].id;
    for (let j = i + 1; j < n; j++) {
      const b = species[j].id;
      totalPairsEvaluated++;
      const outcomes = resolveChild(a, b, index);
      for (const out of outcomes) {
        addTransition(a, out.childId, {
          partnerId: b,
          isSpecial: out.isSpecial,
          genderRule: out.genderRule,
        });
        const flippedGender =
          out.genderRule === "PARENT_A_MALE_PARENT_B_FEMALE"
            ? "PARENT_A_FEMALE_PARENT_B_MALE"
            : out.genderRule === "PARENT_A_FEMALE_PARENT_B_MALE"
              ? "PARENT_A_MALE_PARENT_B_FEMALE"
              : "ANY";
        addTransition(b, out.childId, {
          partnerId: a,
          isSpecial: out.isSpecial,
          genderRule: flippedGender,
        });
      }
    }
  }

  const outEdges = new Map<PalId, TransitionEdge[]>();
  const inEdges = new Map<PalId, TransitionEdge[]>();
  for (const sp of species) {
    outEdges.set(sp.id, []);
    inEdges.set(sp.id, []);
  }

  let totalEdges = 0;
  for (const [ek, pMap] of edgePartners.entries()) {
    const sep = ek.indexOf("\0");
    const from = ek.slice(0, sep);
    const to = ek.slice(sep + 1);
    const partners = Array.from(pMap.values()).sort((x, y) => {
      if (x.isSpecial !== y.isSpecial) return x.isSpecial ? -1 : 1;
      const sx = index.speciesById.get(x.partnerId);
      const sy = index.speciesById.get(y.partnerId);
      if (sx && sy && sx.dexNumber !== sy.dexNumber) {
        return sx.dexNumber - sy.dexNumber;
      }
      return x.partnerId.localeCompare(y.partnerId);
    });
    const edge: TransitionEdge = {
      from,
      to,
      partners,
      hasSpecial: partners.some((p) => p.isSpecial),
    };
    outEdges.get(from)?.push(edge);
    inEdges.get(to)?.push(edge);
    totalEdges++;
  }

  const selfEdges = new Map<PalId, TransitionEdge>();
  for (const [id, pMap] of selfPartnerMaps.entries()) {
    const partners = Array.from(pMap.values()).sort((x, y) => {
      const xSelf = x.partnerId === id;
      const ySelf = y.partnerId === id;
      if (xSelf !== ySelf) return xSelf ? -1 : 1;
      if (x.isSpecial !== y.isSpecial) return x.isSpecial ? -1 : 1;
      const sx = index.speciesById.get(x.partnerId);
      const sy = index.speciesById.get(y.partnerId);
      if (sx && sy && sx.dexNumber !== sy.dexNumber) {
        return sx.dexNumber - sy.dexNumber;
      }
      return x.partnerId.localeCompare(y.partnerId);
    });
    selfEdges.set(id, {
      from: id,
      to: id,
      partners,
      hasSpecial: partners.some((p) => p.isSpecial),
    });
  }

  return {
    dataset,
    speciesById: index.speciesById,
    outEdges,
    inEdges,
    selfEdges,
    totalPairsEvaluated,
    totalEdges,
  };
}

export function applyConstraints(
  graph: BreedingGraph,
  constraints: BreedingConstraints,
  protectedIds: ReadonlySet<PalId> = new Set(),
): BreedingGraph {
  const excluded = new Set(constraints.excludedPalIds);
  const allowedPartners =
    constraints.allowedPartnerIds && constraints.allowedPartnerIds.length > 0
      ? new Set(constraints.allowedPartnerIds)
      : null;

  if (excluded.size === 0 && !allowedPartners) {
    return graph;
  }

  const outEdges = new Map<PalId, TransitionEdge[]>();
  const inEdges = new Map<PalId, TransitionEdge[]>();
  for (const id of graph.speciesById.keys()) {
    outEdges.set(id, []);
    inEdges.set(id, []);
  }

  let totalEdges = 0;
  for (const [from, edges] of graph.outEdges.entries()) {
    if (excluded.has(from) && !protectedIds.has(from)) continue;
    for (const edge of edges) {
      if (excluded.has(edge.to) && !protectedIds.has(edge.to)) continue;
      const partners = edge.partners.filter((p) => {
        if (excluded.has(p.partnerId)) return false;
        if (allowedPartners && !allowedPartners.has(p.partnerId)) return false;
        return true;
      });
      if (partners.length === 0) continue;
      const filtered: TransitionEdge = {
        from: edge.from,
        to: edge.to,
        partners,
        hasSpecial: partners.some((p) => p.isSpecial),
      };
      outEdges.get(from)?.push(filtered);
      inEdges.get(edge.to)?.push(filtered);
      totalEdges++;
    }
  }

  const selfEdges = new Map<PalId, TransitionEdge>();
  for (const [id, edge] of graph.selfEdges.entries()) {
    if (excluded.has(id) && !protectedIds.has(id)) continue;
    const partners = edge.partners.filter((p) => {
      if (excluded.has(p.partnerId) && !protectedIds.has(p.partnerId)) return false;
      if (allowedPartners && !allowedPartners.has(p.partnerId) && p.partnerId !== id) {
        return false;
      }
      return true;
    });
    if (partners.length > 0) {
      selfEdges.set(id, {
        from: id,
        to: id,
        partners,
        hasSpecial: partners.some((p) => p.isSpecial),
      });
    }
  }

  return {
    dataset: graph.dataset,
    speciesById: graph.speciesById,
    outEdges,
    inEdges,
    selfEdges,
    totalPairsEvaluated: graph.totalPairsEvaluated,
    totalEdges,
  };
}

export function getRecipesForPal(
  graph: BreedingGraph,
  query: PalRecipeQuery,
): PalRecipeResult {
  const { childId } = query;
  const sp = graph.speciesById.get(childId);
  const originIds = query.originIds ?? [];
  const originSet = new Set(originIds);
  const excludedPalIds = query.excludedPalIds ?? [];
  const maxDepth = Math.max(1, Math.min(6, query.maxDepth ?? 4));

  const pairMap = new Map<string, DirectBreedingPair>();
  const incoming = graph.inEdges.get(childId) ?? [];

  for (const edge of incoming) {
    const a = edge.from;
    for (const p of edge.partners) {
      const b = p.partnerId;
      const [first, second, genderRule] =
        a <= b
          ? [a, b, p.genderRule]
          : [
              b,
              a,
              p.genderRule === "PARENT_A_MALE_PARENT_B_FEMALE"
                ? ("PARENT_A_FEMALE_PARENT_B_MALE" as const)
                : p.genderRule === "PARENT_A_FEMALE_PARENT_B_MALE"
                  ? ("PARENT_A_MALE_PARENT_B_FEMALE" as const)
                  : ("ANY" as const),
            ];
      const key = `${first}\0${second}\0${genderRule}`;
      const prev = pairMap.get(key);
      if (!prev || (p.isSpecial && !prev.isSpecial)) {
        pairMap.set(key, {
          parentA: first,
          parentB: second,
          isSpecial: p.isSpecial,
          genderRule,
          usesOrigin: originSet.has(first) || originSet.has(second),
        });
      }
    }
  }

  const selfBreedOnly = Boolean(sp?.selfBreedOnly);
  if (selfBreedOnly || pairMap.size === 0) {
    const selfEdge = graph.selfEdges.get(childId);
    if (selfEdge) {
      for (const p of selfEdge.partners) {
        const key = `${childId}\0${p.partnerId}\0${p.genderRule}`;
        if (!pairMap.has(key)) {
          pairMap.set(key, {
            parentA: childId,
            parentB: p.partnerId,
            isSpecial: p.isSpecial,
            genderRule: p.genderRule,
            usesOrigin: originSet.has(childId) || originSet.has(p.partnerId),
          });
        }
      }
    }
  }

  const directPairs = Array.from(pairMap.values()).sort((x, y) => {
    if (x.usesOrigin !== y.usesOrigin) return x.usesOrigin ? -1 : 1;
    if (x.isSpecial !== y.isSpecial) return x.isSpecial ? -1 : 1;
    const dx = Math.max(
      graph.speciesById.get(x.parentA)?.dexNumber ?? 9999,
      graph.speciesById.get(x.parentB)?.dexNumber ?? 9999,
    );
    const dy = Math.max(
      graph.speciesById.get(y.parentA)?.dexNumber ?? 9999,
      graph.speciesById.get(y.parentB)?.dexNumber ?? 9999,
    );
    if (dx !== dy) return dx - dy;
    return x.parentA.localeCompare(y.parentA) || x.parentB.localeCompare(y.parentB);
  });

  let shortestFromOrigins: PlanEdge[] | null = null;
  if (originIds.length > 0 && !originSet.has(childId) && !selfBreedOnly) {
    const protectedIds = new Set<PalId>([...originIds, childId]);
    const filtered = applyConstraints(
      graph,
      { maxDepth, depthSlack: 0, excludedPalIds },
      protectedIds,
    );

    const dist = new Map<PalId, number>();
    const prevEdge = new Map<PalId, TransitionEdge>();
    const queue: PalId[] = [];
    for (const oid of originIds) {
      if (!filtered.speciesById.has(oid) || dist.has(oid)) continue;
      dist.set(oid, 0);
      queue.push(oid);
    }

    let head = 0;
    while (head < queue.length) {
      const u = queue[head++]!;
      const d = dist.get(u)!;
      if (u === childId) break;
      if (d >= maxDepth) continue;
      for (const edge of filtered.outEdges.get(u) ?? []) {
        if (!dist.has(edge.to)) {
          dist.set(edge.to, d + 1);
          prevEdge.set(edge.to, edge);
          queue.push(edge.to);
        }
      }
    }

    if (dist.has(childId)) {
      const chain: PlanEdge[] = [];
      let cur = childId;
      while (prevEdge.has(cur)) {
        const edge = prevEdge.get(cur)!;
        const depthTo = dist.get(cur)!;
        const depthFrom = dist.get(edge.from)!;
        chain.push({
          from: edge.from,
          to: edge.to,
          depthFrom,
          depthTo,
          partners: edge.partners,
          hasSpecial: edge.hasSpecial,
        });
        cur = edge.from;
      }
      chain.reverse();
      shortestFromOrigins = chain;
    }
  }

  return {
    childId,
    selfBreedOnly,
    directPairs,
    shortestFromOrigins,
  };
}
