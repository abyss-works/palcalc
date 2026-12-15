import type { BreedingDataset } from "../data/schema";
import { createRuleIndex, resolveChild } from "./rules";
import type {
  BreedingConstraints,
  BreedingGraph,
  PalId,
  PartnerOption,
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
