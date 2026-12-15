import type {
  BreedingDataset,
  GenderRule,
  PalSpecies,
  SpecialCombination,
} from "../data/schema";
import type { PalId, RuleIndex } from "./types";

export interface ResolvedOffspring {
  childId: PalId;
  isSpecial: boolean;
  genderRule: GenderRule;
}

export function pairKey(a: PalId, b: PalId): string {
  return a <= b ? `${a}\0${b}` : `${b}\0${a}`;
}

export function createRuleIndex(dataset: BreedingDataset): RuleIndex {
  const speciesById = new Map<PalId, PalSpecies>();
  const standardPool: PalSpecies[] = [];

  for (const sp of dataset.species) {
    speciesById.set(sp.id, sp);
    if (!sp.selfBreedOnly && !sp.uniqueOnly) {
      standardPool.push(sp);
    }
  }

  standardPool.sort((a, b) => {
    if (a.combiRank !== b.combiRank) return a.combiRank - b.combiRank;
    return b.combiRankOrder - a.combiRankOrder;
  });

  const specialByPair = new Map<string, SpecialCombination[]>();
  for (const combo of dataset.specialCombinations) {
    const key = pairKey(combo.parentA, combo.parentB);
    const list = specialByPair.get(key) ?? [];
    list.push(combo);
    specialByPair.set(key, list);
  }

  return { speciesById, standardPool, specialByPair };
}

/**
 * Deterministic Palworld offspring resolution for parent pair (parentAId, parentBId).
 * Returns an array because a tiny subset of special combinations depend on parent gender.
 */
export function resolveChild(
  parentAId: PalId,
  parentBId: PalId,
  index: RuleIndex,
): readonly ResolvedOffspring[] {
  const parentA = index.speciesById.get(parentAId);
  const parentB = index.speciesById.get(parentBId);
  if (!parentA || !parentB) return [];

  if (parentAId === parentBId) {
    return [{ childId: parentAId, isSpecial: false, genderRule: "ANY" }];
  }

  const specials = index.specialByPair.get(pairKey(parentAId, parentBId));
  if (specials && specials.length > 0) {
    return specials.map((s) => {
      let genderRule: GenderRule = s.genderRule;
      if (s.parentA !== parentAId && genderRule !== "ANY") {
        genderRule =
          genderRule === "PARENT_A_MALE_PARENT_B_FEMALE"
            ? "PARENT_A_FEMALE_PARENT_B_MALE"
            : "PARENT_A_MALE_PARENT_B_FEMALE";
      }
      return {
        childId: s.child,
        isSpecial: true,
        genderRule,
      };
    });
  }

  const targetRank = Math.floor((parentA.combiRank + parentB.combiRank + 1) / 2);
  let best: PalSpecies | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const candidate of index.standardPool) {
    const dist = Math.abs(candidate.combiRank - targetRank);
    if (
      dist < bestDist ||
      (dist === bestDist &&
        best !== null &&
        candidate.combiRankOrder > best.combiRankOrder)
    ) {
      bestDist = dist;
      best = candidate;
    }
  }

  if (!best) return [];
  return [{ childId: best.id, isSpecial: false, genderRule: "ANY" }];
}
