import type { BreedingDataset } from "../../src/data/schema.ts";
import { createRuleIndex, resolveChild } from "../../src/engine/rules.ts";

export interface GoldenCheckResult {
  passed: number;
  failed: string[];
}

export function runGoldenChecks(dataset: BreedingDataset): GoldenCheckResult {
  const index = createRuleIndex(dataset);
  const failed: string[] = [];
  let passed = 0;

  const assertOutcome = (
    name: string,
    parentA: string,
    parentB: string,
    expectedChild: string,
  ) => {
    if (!index.speciesById.has(parentA) || !index.speciesById.has(parentB)) {
      failed.push(`${name}: missing species (${parentA}, ${parentB})`);
      return;
    }
    const results = resolveChild(parentA, parentB, index);
    if (!results.some((r) => r.childId === expectedChild)) {
      failed.push(
        `${name}: expected ${expectedChild}, got [${results.map((r) => r.childId).join(", ")}]`,
      );
      return;
    }
    passed++;
  };

  // 1. Same-species breeding always produces same species
  assertOutcome("same-species Anubis", "Anubis", "Anubis", "Anubis");
  assertOutcome("same-species JetDragon", "JetDragon", "JetDragon", "JetDragon");

  // 2. Known special combinations (DT_PalCombiUnique)
  assertOutcome(
    "special Relaxaurus + Sparkit -> Relaxaurus Lux",
    "LazyDragon",
    "ElecCat",
    "LazyDragon_Electric",
  );
  assertOutcome(
    "special Frostallion + Helzephyr -> Frostallion Noct",
    "IceHorse",
    "HadesBird",
    "IceHorse_Dark",
  );
  assertOutcome(
    "special Lyleen + Menasting -> Lyleen Noct",
    "LilyQueen",
    "DarkScorpion",
    "LilyQueen_Dark",
  );

  // 3. Gender-dependent special combination (Katress + Wixen)
  const katressWixen = resolveChild("CatMage", "FoxMage", index);
  const kwChildren = new Set(katressWixen.map((r) => r.childId));
  if (kwChildren.has("FoxMage_Dark") && kwChildren.has("CatMage_Fire")) {
    passed++;
  } else {
    failed.push(
      `gender-dependent CatMage+FoxMage: expected FoxMage_Dark & CatMage_Fire, got [${Array.from(kwChildren).join(", ")}]`,
    );
  }

  // 3.5. Equidistant CombiRank tie-breaker (higher CombiDuplicatePriority wins)
  assertOutcome(
    "tiebreaker Kelpie_Fire + Mutant -> GhostBlackCat",
    "Kelpie_Fire",
    "Mutant",
    "GhostBlackCat",
  );
  assertOutcome(
    "tiebreaker SheepBall + ChickenPal -> Ganesha",
    "SheepBall",
    "ChickenPal",
    "Ganesha",
  );
  assertOutcome(
    "tiebreaker SheepBall + PinkCat -> DreamDemon",
    "SheepBall",
    "PinkCat",
    "DreamDemon",
  );

  // 4. Legendary self-breed-only flags
  for (const selfOnlyId of ["JetDragon", "IceHorse"]) {
    const sp = index.speciesById.get(selfOnlyId);
    if (sp && sp.selfBreedOnly) {
      passed++;
    } else {
      failed.push(`selfBreedOnly check failed for ${selfOnlyId}`);
    }
  }

  // 5. Minimum dataset sanity
  if (dataset.species.length >= 200) {
    passed++;
  } else {
    failed.push(`species count too low: ${dataset.species.length}`);
  }

  // 6. All species have non-empty Korean and English names
  const missingNames = dataset.species.filter(
    (s) => !s.nameKo.trim() || !s.nameEn.trim(),
  );
  if (missingNames.length === 0) {
    passed++;
  } else {
    failed.push(`species missing ko/en names: ${missingNames.length}`);
  }

  return { passed, failed };
}
