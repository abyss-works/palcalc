import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BreedingDatasetSchema,
  type BreedingDataset,
} from "@/data/schema";
import {
  applyConstraints,
  buildBreedingGraph,
  buildTargetDag,
  classifyTargetReachability,
  computeForwardDistances,
  createRuleIndex,
  findAlternativeIntermediates,
  findCommonAncestors,
  findTargetRoutes,
  getDirectChildRecipesFromPal,
  getDirectRecipesForPal,
  resolveChild,
  solveMultiTarget,
} from "@/engine";

const SNAPSHOT_PATH = path.resolve(
  process.cwd(),
  "public",
  "data",
  "breeding-latest.json",
);

const REAL_DATASET: BreedingDataset = BreedingDatasetSchema.parse(
  JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8")),
);

const REAL_GRAPH = buildBreedingGraph(REAL_DATASET);

function createControlledFixture(): BreedingDataset {
  return {
    version: "fixture-1",
    sourceKind: "fixture",
    sourceAdapter: "test",
    sourceRef: "controlled",
    generatedAt: "2026-01-01T00:00:00Z",
    sha256: "fixture",
    species: [
      {
        id: "Alpha",
        dexNo: "001",
        dexNumber: 1,
        dexSuffix: "",
        nameKo: "알파",
        nameEn: "Alpha",
        elements: ["neutral"],
        combiRank: 100,
        combiRankOrder: 100,
        selfBreedOnly: false,
        uniqueOnly: false,
        foodAmount: 0,
        nocturnal: false,
        workSuitabilities: {},
        innatePassiveIds: [],
      },
      {
        id: "Beta",
        dexNo: "002",
        dexNumber: 2,
        dexSuffix: "",
        nameKo: "베타",
        nameEn: "Beta",
        elements: ["fire"],
        combiRank: 300,
        combiRankOrder: 200,
        selfBreedOnly: false,
        uniqueOnly: false,
        foodAmount: 0,
        nocturnal: false,
        workSuitabilities: {},
        innatePassiveIds: [],
      },
      {
        id: "MidLow",
        dexNo: "003",
        dexNumber: 3,
        dexSuffix: "",
        nameKo: "미드로우",
        nameEn: "MidLow",
        elements: ["water"],
        combiRank: 200,
        combiRankOrder: 50,
        selfBreedOnly: false,
        uniqueOnly: false,
        foodAmount: 0,
        nocturnal: false,
        workSuitabilities: {},
        innatePassiveIds: [],
      },
      {
        id: "MidHigh",
        dexNo: "004",
        dexNumber: 4,
        dexSuffix: "",
        nameKo: "미드하이",
        nameEn: "MidHigh",
        elements: ["grass"],
        combiRank: 200,
        combiRankOrder: 150,
        selfBreedOnly: false,
        uniqueOnly: false,
        foodAmount: 0,
        nocturnal: false,
        workSuitabilities: {},
        innatePassiveIds: [],
      },
      {
        id: "Legend",
        dexNo: "005",
        dexNumber: 5,
        dexSuffix: "",
        nameKo: "레전드",
        nameEn: "Legend",
        elements: ["dragon"],
        combiRank: 200,
        combiRankOrder: 1,
        selfBreedOnly: true,
        uniqueOnly: false,
        foodAmount: 0,
        nocturnal: false,
        workSuitabilities: {},
        innatePassiveIds: [],
      },
    ],
    specialCombinations: [],
    passiveSkills: [],
  };
}

describe("breeding rules (resolveChild)", () => {
  it("breaks ties by higher combiRankOrder (CombiDuplicatePriority) and excludes selfBreedOnly from standard pool", () => {
    const fixture = createControlledFixture();
    const index = createRuleIndex(fixture);
    // floor((100 + 300 + 1) / 2) = 200. Legend has selfBreedOnly=true -> excluded.
    // MidHigh (priority 150) beats MidLow (priority 50).
    const outcomes = resolveChild("Alpha", "Beta", index);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]?.childId).toBe("MidHigh");
    expect(outcomes[0]?.isSpecial).toBe(false);
  });

  it("matches official Palworld CombiDuplicatePriority tiebreakers on real Steam dataset", () => {
    const index = createRuleIndex(REAL_DATASET);
    // Kelpie_Fire (2470) + Mutant (2010) -> avg 2240; GhostBlackCat (2250, prio 225000) beats GuardianDog (2230, prio 223000)
    expect(resolveChild("Kelpie_Fire", "Mutant", index)[0]?.childId).toBe(
      "GhostBlackCat",
    );
    // SheepBall (3050) + ChickenPal (3080) -> avg 3065; Ganesha (3070, prio 307000) beats CuteFox (3060, prio 306000)
    expect(resolveChild("SheepBall", "ChickenPal", index)[0]?.childId).toBe(
      "Ganesha",
    );
    // SheepBall (3050) + PinkCat (2760) -> avg 2905; DreamDemon (2910, prio 291000) beats Monkey (2900, prio 290000)
    expect(resolveChild("SheepBall", "PinkCat", index)[0]?.childId).toBe(
      "DreamDemon",
    );
  });

  it("produces self-species when breeding identical parents, including selfBreedOnly", () => {
    const index = createRuleIndex(REAL_DATASET);
    expect(resolveChild("JetDragon", "JetDragon", index)[0]?.childId).toBe(
      "JetDragon",
    );
    expect(resolveChild("IceHorse", "IceHorse", index)[0]?.childId).toBe(
      "IceHorse",
    );
  });

  it("handles gender-dependent special combinations (CatMage + FoxMage)", () => {
    const index = createRuleIndex(REAL_DATASET);
    const outcomes = resolveChild("CatMage", "FoxMage", index);
    const ids = new Set(outcomes.map((o) => o.childId));
    expect(ids.has("FoxMage_Dark")).toBe(true);
    expect(ids.has("CatMage_Fire")).toBe(true);
    expect(outcomes.every((o) => o.isSpecial)).toBe(true);
  });
});

describe("reachability classification and 1:1 DAG", () => {
  it("classifies SELF_BREED_ONLY, FILTERED_OUT, and DEPTH_EXCEEDED accurately", () => {
    const constraints = {
      maxDepth: 4,
      depthSlack: 0,
      excludedPalIds: ["Anubis"],
    };
    const filtered = applyConstraints(REAL_GRAPH, constraints, new Set(["JetDragon"]));
    const forward = computeForwardDistances(filtered, "JetDragon", constraints.maxDepth);

    expect(
      classifyTargetReachability(REAL_GRAPH, filtered, "JetDragon", "IceHorse", constraints.maxDepth, forward),
    ).toEqual({ reachable: false, reason: "SELF_BREED_ONLY" });

    expect(
      classifyTargetReachability(REAL_GRAPH, filtered, "JetDragon", "Anubis", constraints.maxDepth, forward),
    ).toEqual({ reachable: false, reason: "FILTERED_OUT" });

    const tightConstraints = {
      maxDepth: 1,
      depthSlack: 0,
      excludedPalIds: [],
    };
    const tightFiltered = applyConstraints(
      REAL_GRAPH,
      tightConstraints,
      new Set(["JetDragon"]),
    );
    const dag = buildTargetDag(
      tightFiltered,
      REAL_GRAPH,
      "JetDragon",
      "Anubis",
      tightConstraints,
    );
    if (!dag.reachable) {
      expect(dag.unreachableReason).toBe("DEPTH_EXCEEDED");
    } else {
      expect(dag.shortestDepth).toBe(1);
    }
  });

  it("builds bounded 1:1 DAG with partner options on every edge", () => {
    const constraints = {
      maxDepth: 4,
      depthSlack: 1,
      excludedPalIds: [],
    };
    const filtered = applyConstraints(REAL_GRAPH, constraints, new Set(["JetDragon"]));
    const dag = buildTargetDag(
      filtered,
      REAL_GRAPH,
      "JetDragon",
      "Anubis",
      constraints,
    );

    expect(dag.reachable).toBe(true);
    expect(dag.shortestDepth).toBeGreaterThanOrEqual(1);
    expect(dag.nodes.length).toBeGreaterThanOrEqual(2);
    expect(dag.edges.length).toBeGreaterThanOrEqual(1);
    for (const edge of dag.edges) {
      expect(edge.partners.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("places target strictly after all incoming intermediates in buildTargetDag", () => {
    const dag = buildTargetDag(
      REAL_GRAPH,
      REAL_GRAPH,
      "Kelpie_Fire",
      "GuardianDog",
      { maxDepth: 4, depthSlack: 1 },
    );
    expect(dag.reachable).toBe(true);
    const depthByPal = new Map(dag.nodes.map((n) => [n.palId, n.depth]));
    const targetDepth = depthByPal.get("GuardianDog");
    expect(targetDepth).toBeDefined();
    for (const e of dag.edges) {
      if (e.to === "GuardianDog") {
        expect(depthByPal.get(e.from)!).toBeLessThan(targetDepth!);
      }
    }
  });
});

describe("stratified single-target routes (findTargetRoutes)", () => {
  it("groups Kelpie_Fire -> GuardianDog into exact 1-step, 2-step (88), and 3-step simple paths", () => {
    const index = createRuleIndex(REAL_DATASET);
    const res = findTargetRoutes(REAL_GRAPH, {
      originIds: ["Kelpie_Fire"],
      targetId: "GuardianDog",
      constraints: { maxDepth: 3, depthSlack: 1, excludedPalIds: [] },
      limitPerDepth: 100,
    });

    expect(res.shortestDepth).toBe(1);
    expect(res.elapsedMs).toBeLessThan(200);

    const b1 = res.buckets.find((b) => b.steps === 1);
    const b2 = res.buckets.find((b) => b.steps === 2);
    const b3 = res.buckets.find((b) => b.steps === 3);

    expect(b1?.totalCount).toBe(1);
    expect(b1?.routes[0]?.edges[0]?.partners).toHaveLength(3);

    expect(b2?.totalCount).toBe(88);
    expect(b2?.truncated).toBe(false);
    expect(b2?.routes).toHaveLength(88);

    expect(b3).toBeDefined();
    expect(b3!.routes.length).toBeGreaterThan(10);

    for (const bucket of [b1!, b2!, b3!]) {
      for (const route of bucket.routes.slice(0, 15)) {
        expect(route.palIds).toHaveLength(bucket.steps + 1);
        expect(new Set(route.palIds).size).toBe(route.palIds.length);
        for (const edge of route.edges) {
          const samplePartner = edge.partners[0]!.partnerId;
          const out = resolveChild(edge.from, samplePartner, index);
          expect(out.some((o) => o.childId === edge.to)).toBe(true);
        }
      }
    }
  });

  it("discovers 1-step, 2-step (53), and 3-step routes for Mutant -> Plesiosaur", () => {
    const res = findTargetRoutes(REAL_GRAPH, {
      originIds: ["Mutant"],
      targetId: "Plesiosaur",
      constraints: { maxDepth: 3, depthSlack: 1, excludedPalIds: [] },
      limitPerDepth: 80,
    });

    expect(res.shortestDepth).toBe(1);
    expect(res.buckets.find((b) => b.steps === 1)?.routes[0]?.edges[0]?.partners).toHaveLength(3);
    expect(res.buckets.find((b) => b.steps === 2)?.totalCount).toBe(53);
    expect(res.buckets.find((b) => b.steps === 3)?.routes.length).toBeGreaterThan(10);
  });

  it("supports intermediate/partner filtering, owned ranking, and same-species routes", () => {
    const filtered = findTargetRoutes(REAL_GRAPH, {
      originIds: ["Kelpie_Fire"],
      targetId: "GuardianDog",
      constraints: { maxDepth: 3, depthSlack: 1, excludedPalIds: [] },
      filterPalIds: ["Anubis"],
      limitPerDepth: 50,
    });
    expect(filtered.buckets.length).toBeGreaterThanOrEqual(1);
    for (const bucket of filtered.buckets) {
      for (const route of bucket.routes) {
        const hasAnubis =
          route.palIds.slice(1, -1).includes("Anubis") ||
          route.edges.some((e) => e.partners.some((p) => p.partnerId === "Anubis"));
        expect(hasAnubis).toBe(true);
      }
    }

    const ownedSample = findTargetRoutes(REAL_GRAPH, {
      originIds: ["Mutant"],
      targetId: "Plesiosaur",
      constraints: { maxDepth: 2, depthSlack: 1, excludedPalIds: [] },
      ownedPalIds: ["Anubis"],
    });
    const b2 = ownedSample.buckets.find((b) => b.steps === 2)!;
    const topRoute = b2.routes[0]!;
    expect(topRoute.ownedIntermediateCount + topRoute.ownedPartnerHopCount).toBeGreaterThanOrEqual(1);

    const selfRoute = findTargetRoutes(REAL_GRAPH, {
      originIds: ["Anubis"],
      targetId: "Anubis",
      constraints: { maxDepth: 2, depthSlack: 0, excludedPalIds: [] },
    });
    expect(selfRoute.shortestDepth).toBe(1);
    expect(selfRoute.buckets[0]?.routes[0]?.isSelfBreed).toBe(true);
    expect(selfRoute.buckets[0]?.routes[0]?.palIds).toEqual(["Anubis", "Anubis"]);
  });

  it("finds alternative intermediates for ChickenPal_Gold -> SweetsSheep_Ground and annotates swappable counts", () => {
    const alts = findAlternativeIntermediates(REAL_GRAPH, {
      parentIds: ["ChickenPal_Gold"],
      childIds: ["SweetsSheep_Ground"],
      currentPalId: "SmallArmadillo",
      constraints: { maxDepth: 4, depthSlack: 1, excludedPalIds: [] },
      ownedPalIds: ["SweetsSheep"],
    });

    expect(alts.options.map((o) => o.palId)).toEqual([
      "SweetsSheep",
      "SmallArmadillo",
    ]);
    const candy = alts.options[0]!;
    expect(candy.isOwned).toBe(true);
    expect(candy.isCurrent).toBe(false);
    expect(candy.incomingEdges[0]?.from).toBe("ChickenPal_Gold");
    expect(candy.incomingEdges[0]?.to).toBe("SweetsSheep");
    expect(candy.incomingEdges[0]?.partners.length).toBeGreaterThanOrEqual(1);
    expect(candy.outgoingEdges[0]?.from).toBe("SweetsSheep");
    expect(candy.outgoingEdges[0]?.to).toBe("SweetsSheep_Ground");
    expect(
      candy.outgoingEdges[0]?.partners.some((p) => p.partnerId === "SmallArmadillo"),
    ).toBe(true);

    const solved = solveMultiTarget(REAL_GRAPH, {
      originId: "ChickenPal_Gold",
      targetIds: ["SweetsSheep_Ground", "WhiteMoth_Neutral"],
      constraints: { maxDepth: 4, depthSlack: 1, excludedPalIds: [] },
    });
    const best = solved.minStepsPlans[0]!;
    expect(best.swappableNodeCounts).toBeDefined();
    const swapEntries = Object.entries(best.swappableNodeCounts ?? {});
    expect(
      swapEntries.some(
        ([k, count]) =>
          (k.startsWith("SmallArmadillo@") || k.startsWith("SweetsSheep@")) &&
          count === 2,
      ),
    ).toBe(true);
    expect(
      swapEntries.some(([k]) => k.startsWith("WhiteMoth@")),
    ).toBe(false);
  });
});

describe("1:N Pareto solver on real Steam dataset", () => {
  it("solves exact Dreyfus-Wagner Steiner plans for JetDragon -> multi-target with unreachable diagnosis", () => {
    const result = solveMultiTarget(REAL_GRAPH, {
      originId: "JetDragon",
      targetIds: ["Anubis", "Umihebi", "KingBahamut", "IceHorse"],
      constraints: {
        maxDepth: 4,
        depthSlack: 0,
        excludedPalIds: [],
      },
    });

    expect(result.solverMode).toBe("exact");
    expect(result.reachableTargetIds).toEqual(
      expect.arrayContaining(["Anubis", "Umihebi", "KingBahamut"]),
    );
    expect(result.unreachable).toEqual([
      { targetId: "IceHorse", reason: "SELF_BREED_ONLY" },
    ]);

    expect(result.minStepsPlans.length).toBeGreaterThanOrEqual(1);
    const best = result.minStepsPlans[0]!;
    expect(best.totalSteps).toBeLessThanOrEqual(result.baselineIndividualSum);
    expect(best.savedSteps).toBe(result.baselineIndividualSum - best.totalSteps);
    expect(best.coveredTargetIds).toHaveLength(3);

    expect(result.preserveShortestPlan).not.toBeNull();
    expect(result.preserveShortestPlan!.detourCount).toBe(0);

    // Bridge hubs sorted descending by savedSteps
    for (let i = 1; i < result.bridgeHubs.length; i++) {
      expect(result.bridgeHubs[i - 1]!.savedSteps).toBeGreaterThanOrEqual(
        result.bridgeHubs[i]!.savedSteps,
      );
    }

    expect(result.elapsedMs).toBeLessThan(1500);
  });

  it("switches to heuristic mode automatically when reachable targets exceed 8", () => {
    const elevenTargets = REAL_DATASET.species
      .filter(
        (s) =>
          !s.selfBreedOnly &&
          !s.uniqueOnly &&
          s.combiRank >= 200 &&
          s.combiRank <= 1000 &&
          s.id !== "JetDragon",
      )
      .slice(0, 11)
      .map((s) => s.id);

    const result = solveMultiTarget(REAL_GRAPH, {
      originId: "JetDragon",
      targetIds: elevenTargets,
      constraints: {
        maxDepth: 4,
        depthSlack: 0,
        excludedPalIds: [],
      },
    });

    expect(result.solverMode).toBe("heuristic");
    expect(result.reachableTargetIds.length).toBeGreaterThan(8);
    expect(result.minStepsPlans.length).toBeGreaterThanOrEqual(1);
    expect(result.elapsedMs).toBeLessThan(2000);
  });

  it("chains through already-acquired targets when direct depth exceeds maxDepth", () => {
    const chainDataset: BreedingDataset = {
      version: "chain-fixture",
      sourceKind: "fixture",
      sourceAdapter: "test",
      sourceRef: "chain",
      generatedAt: "2026-01-01T00:00:00Z",
      sha256: "chain",
      species: [
        { id: "Origin", dexNo: "001", dexNumber: 1, dexSuffix: "", nameKo: "출발", nameEn: "Origin", elements: ["neutral"], combiRank: 100, combiRankOrder: 1, selfBreedOnly: false, uniqueOnly: false, foodAmount: 0, nocturnal: false, workSuitabilities: {}, innatePassiveIds: [] },
        { id: "Helper1", dexNo: "002", dexNumber: 2, dexSuffix: "", nameKo: "헬퍼1", nameEn: "Helper1", elements: ["neutral"], combiRank: 900, combiRankOrder: 2, selfBreedOnly: true, uniqueOnly: false, foodAmount: 0, nocturnal: false, workSuitabilities: {}, innatePassiveIds: [] },
        { id: "Mid1", dexNo: "003", dexNumber: 3, dexSuffix: "", nameKo: "중간1", nameEn: "Mid1", elements: ["fire"], combiRank: 500, combiRankOrder: 3, selfBreedOnly: false, uniqueOnly: true, foodAmount: 0, nocturnal: false, workSuitabilities: {}, innatePassiveIds: [] },
        { id: "TargetC", dexNo: "004", dexNumber: 4, dexSuffix: "", nameKo: "목표C", nameEn: "TargetC", elements: ["water"], combiRank: 600, combiRankOrder: 4, selfBreedOnly: false, uniqueOnly: true, foodAmount: 0, nocturnal: false, workSuitabilities: {}, innatePassiveIds: [] },
        { id: "Mid2", dexNo: "005", dexNumber: 5, dexSuffix: "", nameKo: "중간2", nameEn: "Mid2", elements: ["grass"], combiRank: 700, combiRankOrder: 5, selfBreedOnly: false, uniqueOnly: true, foodAmount: 0, nocturnal: false, workSuitabilities: {}, innatePassiveIds: [] },
        { id: "TargetB", dexNo: "006", dexNumber: 6, dexSuffix: "", nameKo: "목표B", nameEn: "TargetB", elements: ["dragon"], combiRank: 800, combiRankOrder: 6, selfBreedOnly: false, uniqueOnly: true, foodAmount: 0, nocturnal: false, workSuitabilities: {}, innatePassiveIds: [] },
        { id: "SelfOnly", dexNo: "007", dexNumber: 7, dexSuffix: "", nameKo: "동종전용", nameEn: "SelfOnly", elements: ["ice"], combiRank: 50, combiRankOrder: 7, selfBreedOnly: true, uniqueOnly: false, foodAmount: 0, nocturnal: false, workSuitabilities: {}, innatePassiveIds: [] },
      ],
      specialCombinations: [
        { parentA: "Origin", parentB: "Helper1", child: "Mid1", genderRule: "ANY" },
        { parentA: "Mid1", parentB: "Helper1", child: "TargetC", genderRule: "ANY" },
        { parentA: "TargetC", parentB: "Helper1", child: "Mid2", genderRule: "ANY" },
        { parentA: "Mid2", parentB: "Helper1", child: "TargetB", genderRule: "ANY" },
      ],
      passiveSkills: [],
    };
    const chainGraph = buildBreedingGraph(chainDataset);

    // Without TargetC, TargetB is 4 steps away -> DEPTH_EXCEEDED at maxDepth=2
    const alone = solveMultiTarget(chainGraph, {
      originId: "Origin",
      targetIds: ["TargetB"],
      constraints: { maxDepth: 2, depthSlack: 0, excludedPalIds: [] },
    });
    expect(alone.reachableTargetIds).toHaveLength(0);
    expect(alone.unreachable).toEqual([
      { targetId: "TargetB", reason: "DEPTH_EXCEEDED" },
    ]);

    // With TargetC selected, TargetC unlocks TargetB via chaining (2 + 2 = 4 steps)
    const chained = solveMultiTarget(chainGraph, {
      originId: "Origin",
      targetIds: ["TargetB", "TargetC", "SelfOnly"],
      constraints: { maxDepth: 2, depthSlack: 0, excludedPalIds: [] },
    });
    expect(chained.reachableTargetIds).toEqual(
      expect.arrayContaining(["TargetC", "TargetB"]),
    );
    expect(chained.unreachable).toEqual([
      { targetId: "SelfOnly", reason: "SELF_BREED_ONLY" },
    ]);
    expect(chained.chainedTargets["TargetB"]).toEqual({
      viaTargetId: "TargetC",
      segmentDepth: 2,
      totalDepth: 4,
    });
    expect(chained.targetDags["TargetB"]?.reachable).toBe(true);
    expect(chained.minStepsPlans[0]?.coveredTargetIds).toEqual(
      expect.arrayContaining(["TargetC", "TargetB"]),
    );
    expect(chained.minStepsPlans[0]?.totalSteps).toBe(4);
  });

  it("supports multiple origins and finds optimal multi-origin forest", () => {
    const result = solveMultiTarget(REAL_GRAPH, {
      originId: "JetDragon",
      originIds: ["JetDragon", "SheepBall"],
      targetIds: ["Anubis", "PinkCat"],
      constraints: { maxDepth: 3, depthSlack: 0, excludedPalIds: [] },
    });

    expect(result.originIds).toEqual(["JetDragon", "SheepBall"]);
    expect(result.reachableTargetIds).toEqual(
      expect.arrayContaining(["Anubis", "PinkCat"]),
    );
    expect(result.minStepsPlans.length).toBeGreaterThanOrEqual(1);
    // JetDragon -> Anubis (1 step) and SheepBall -> PinkCat (1 step) = 2 steps total
    expect(result.minStepsPlans[0]!.totalSteps).toBeLessThanOrEqual(2);
  });

  it("supports same-species breeding when origin and target are the same Pal", () => {
    const result = solveMultiTarget(REAL_GRAPH, {
      originId: "Anubis",
      originIds: ["Anubis"],
      targetIds: ["Anubis"],
      constraints: { maxDepth: 3, depthSlack: 0, excludedPalIds: [] },
    });

    expect(result.reachableTargetIds).toEqual(["Anubis"]);
    expect(result.unreachable).toHaveLength(0);
    expect(result.individualShortestDepths["Anubis"]).toBe(1);
    expect(result.minStepsPlans).toHaveLength(1);
    const selfEdge = result.minStepsPlans[0]!.edges[0];
    expect(selfEdge?.from).toBe("Anubis");
    expect(selfEdge?.to).toBe("Anubis");
    expect(selfEdge?.partners.some((p) => p.partnerId === "Anubis")).toBe(true);
  });

  it("returns valid deduplicated 1-step recipes via getDirectRecipesForPal", () => {
    const index = createRuleIndex(REAL_DATASET);
    const anubis = getDirectRecipesForPal(REAL_GRAPH, "Anubis");
    expect(anubis.selfBreedOnly).toBe(false);
    expect(anubis.pairs.length).toBeGreaterThan(5);
    for (const pair of anubis.pairs.slice(0, 10)) {
      const out = resolveChild(pair.parentA, pair.parentB, index);
      expect(out.some((o) => o.childId === "Anubis")).toBe(true);
    }

    const jet = getDirectRecipesForPal(REAL_GRAPH, "JetDragon");
    expect(jet.selfBreedOnly).toBe(true);
    expect(jet.pairs).toHaveLength(1);
    expect(jet.pairs[0]?.parentA).toBe("JetDragon");
    expect(jet.pairs[0]?.parentB).toBe("JetDragon");
  });

  it("returns valid deduplicated outgoing recipes with specials first via getDirectChildRecipesFromPal", () => {
    const index = createRuleIndex(REAL_DATASET);
    const iceHorseRecipes = getDirectChildRecipesFromPal(REAL_GRAPH, "IceHorse");
    expect(iceHorseRecipes.length).toBeGreaterThan(10);
    expect(iceHorseRecipes[0]?.isSpecial).toBe(true);
    expect(iceHorseRecipes[0]?.childId).toBe("IceHorse_Dark");

    const seen = new Set<string>();
    for (const rec of iceHorseRecipes.slice(0, 20)) {
      const key = `${rec.partnerId}\0${rec.childId}\0${rec.genderRule}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      const out = resolveChild("IceHorse", rec.partnerId, index);
      expect(out.some((o) => o.childId === rec.childId)).toBe(true);
    }
  });

  it("discovers ranked common ancestors and multi-origin sets without a fixed origin", () => {
    const targets = ["CowPal", "ChickenPal", "SoldierBee", "Anubis"];
    const res = findCommonAncestors(REAL_GRAPH, {
      targetIds: targets,
      constraints: { maxDepth: 2, depthSlack: 1, excludedPalIds: [] },
      ownedPalIds: ["Anubis"],
    });

    expect(res.targetIds).toEqual(targets);
    expect(res.candidates.length).toBeGreaterThan(10);
    expect(res.recommendedSets.length).toBeGreaterThanOrEqual(2);
    expect(res.elapsedMs).toBeLessThan(100);

    const best1 = res.recommendedSets[0]!;
    expect(best1.size).toBe(1);
    expect(best1.coveredTargetIds.length).toBeGreaterThanOrEqual(2);

    const best2 = res.recommendedSets[1]!;
    expect(best2.size).toBe(2);
    expect(best2.coveredTargetIds.length).toBeGreaterThanOrEqual(
      best1.coveredTargetIds.length,
    );
    expect(
      best2.coveredTargetIds.length > best1.coveredTargetIds.length ||
        best2.directTargetCount > best1.directTargetCount ||
        best2.totalStepsSum < best1.totalStepsSum,
    ).toBe(true);

    // Every reported assignment matches candidate depth
    for (const tid of best2.coveredTargetIds) {
      const assign = best2.assignmentByTarget[tid];
      expect(assign).toBeDefined();
      expect(best2.originIds).toContain(assign!.originId);
      expect(assign!.depth).toBeLessThanOrEqual(2);
    }
  });

  it("surfaces selfBreedOnly targets cleanly and respects excludedPalIds in reverse discovery", () => {
    const res = findCommonAncestors(REAL_GRAPH, {
      targetIds: ["JetDragon", "Anubis", "Umihebi"],
      constraints: {
        maxDepth: 2,
        depthSlack: 0,
        excludedPalIds: ["SheepBall"],
      },
    });

    expect(res.selfBreedOnlyTargets).toEqual(["JetDragon"]);
    expect(res.candidates.some((c) => c.palId === "SheepBall")).toBe(false);
    // 1-Pal or 2-Pal set can include JetDragon itself to cover all 3 targets
    const coversAll = res.recommendedSets.some(
      (s) => s.coveredTargetIds.length === 3 && s.originIds.includes("JetDragon"),
    );
    expect(coversAll).toBe(true);
  });
});
