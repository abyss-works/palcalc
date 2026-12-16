import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getTargetSummary,
  isAncestorResultMatchingInputs,
  isResultMatchingInputs,
} from "@/components/workspace/workspace-state";
import {
  clearRecentCombinations,
  decodeWorkspaceShareQuery,
  deleteCustomPreset,
  EMPTY_WORKSPACE_STATE,
  encodeWorkspaceShareQuery,
  getHistorySnapshot,
  getPresetsSnapshot,
  getWorkspaceSnapshot,
  HISTORY_STORAGE_KEY,
  MAX_RECENT_HISTORY,
  recordRecentCombination,
  removeRecentCombination,
  resetStorageCacheForTest,
  saveCustomPreset,
  saveWorkspaceState,
  WORKSPACE_STORAGE_KEY,
} from "@/components/workspace/workspace-storage";
import type { MultiTargetResult } from "@/engine/types";

const WORKSPACE_DIR = path.resolve(
  process.cwd(),
  "src",
  "components",
  "workspace",
);
const SITE_DIR = path.resolve(process.cwd(), "src", "components", "site");
const APP_DIR = path.resolve(process.cwd(), "src", "app");

function collectTsxFiles(dir: string, skipDirs: ReadonlySet<string> = new Set()): Array<{ name: string; content: string }> {
  if (!fs.existsSync(dir)) return [];
  const results: Array<{ name: string; content: string }> = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      results.push(...collectTsxFiles(path.join(dir, entry.name), skipDirs));
    } else if (entry.name.endsWith(".tsx")) {
      const fullPath = path.join(dir, entry.name);
      results.push({
        name: path.relative(process.cwd(), fullPath),
        content: fs.readFileSync(fullPath, "utf8"),
      });
    }
  }
  return results;
}

function makeMockResult(
  originIds: string[],
  targetIds: string[],
  reachableTargetIds: string[],
): MultiTargetResult {
  return {
    originId: originIds[0] ?? "",
    originIds,
    targetIds,
    reachableTargetIds,
    bestOriginByTarget: {},
    chainedTargets: {},
    unreachable: [],
    individualShortestDepths: {},
    baselineIndividualSum: 0,
    solverMode: "exact",
    minStepsPlans: [],
    preserveShortestPlan: null,
    bridgeHubs: [],
    targetDags: {},
    exploredNodes: 0,
    exploredEdges: 0,
    elapsedMs: 1,
  };
}

describe("workspace target count and stale-result invariants", () => {
  it("never produces impossible counts like 1/0 when all targets or origins are removed", () => {
    const staleResult = makeMockResult(["SheepBall"], ["Anubis"], ["Anubis"]);
    expect(isResultMatchingInputs(staleResult, ["SheepBall"], [])).toBe(false);
    expect(isResultMatchingInputs(staleResult, [], ["Anubis"])).toBe(false);

    const summary = getTargetSummary([], null);
    expect(summary).toEqual({ total: 0, reachable: 0, countText: "0종" });

    // Even if stale result were accidentally passed directly, reachable must stay <= total
    const directGuard = getTargetSummary([], staleResult);
    expect(directGuard.reachable).toBeLessThanOrEqual(directGuard.total);
    expect(directGuard.countText).toBe("0종");
  });

  it("invalidates stale results when targets or origins change", () => {
    const prev = makeMockResult(
      ["SheepBall"],
      ["Anubis", "Umihebi"],
      ["Anubis", "Umihebi"],
    );
    expect(isResultMatchingInputs(prev, ["SheepBall"], ["Anubis"])).toBe(false);
    expect(
      isResultMatchingInputs(prev, ["JetDragon"], ["Anubis", "Umihebi"]),
    ).toBe(false);
    expect(
      isResultMatchingInputs(
        prev,
        ["SheepBall", "JetDragon"],
        ["Anubis", "Umihebi"],
      ),
    ).toBe(false);

    const pending = getTargetSummary(["Anubis"], null);
    expect(pending).toEqual({ total: 1, reachable: 0, countText: "1종" });

    const fresh = makeMockResult(
      ["SheepBall"],
      ["Anubis", "IceHorse"],
      ["Anubis"],
    );
    expect(
      isResultMatchingInputs(fresh, ["SheepBall"], ["Anubis", "IceHorse"]),
    ).toBe(true);
    expect(getTargetSummary(["Anubis", "IceHorse"], fresh)).toEqual({
      total: 2,
      reachable: 1,
      countText: "1/2",
    });
  });
});

describe("public workspace UI-UX static guards", () => {
  const publicUiFiles = [
    ...collectTsxFiles(WORKSPACE_DIR),
    ...collectTsxFiles(SITE_DIR),
    ...collectTsxFiles(APP_DIR, new Set(["design-system", "api"])),
  ];

  it("forbids planner, math, developer jargon, and unrequested logo ornaments in public UI", () => {
    const bannedTerms = [
      "(A)",
      "(B1..Bn)",
      "1:N",
      "DAG",
      "파레토",
      "DiagnosticBar",
      "PalSphereMark",
      "steam-",
      "sha256",
      "Rank ",
      "DEFAULT_ORIGINS",
      "DEFAULT_TARGETS",
    ];

    for (const file of publicUiFiles) {
      for (const term of bannedTerms) {
        expect(
          file.content.includes(term),
          `${file.name} must not expose "${term}"`,
        ).toBe(false);
      }
    }
  });

  it("forbids middle dots, em/en dashes, native dialogs, and raw title tooltips in public UI", () => {
    const bannedPatterns: Array<{ label: string; regex: RegExp }> = [
      { label: "middle dot (·)", regex: /·/ },
      { label: "em/en dash (—/–)", regex: /[—–]/ },
      {
        label: "native dialog",
        regex: /\bwindow\.(alert|confirm|prompt)\s*\(/,
      },
      { label: "raw HTML title tooltip", regex: /<[a-z][a-z0-9]*\b[^>]*\stitle=/ },
    ];

    for (const file of publicUiFiles) {
      for (const rule of bannedPatterns) {
        expect(
          rule.regex.test(file.content),
          `${file.name} violated UI-UX guard: ${rule.label}`,
        ).toBe(false);
      }
    }
  });

  it("keeps the PalCalc header wordmark linked to home (/)", () => {
    const headerPath = path.join(SITE_DIR, "site-header.tsx");
    const headerContent = fs.readFileSync(headerPath, "utf8");
    expect(headerContent).toContain("<Link");
    expect(headerContent).toContain('href="/"');
    expect(headerContent).toContain("PalCalc");
  });
});

describe("workspace localStorage persistence and recent history", () => {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };

  beforeEach(() => {
    store.clear();
    resetStorageCacheForTest();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: mockStorage,
        addEventListener: () => {},
        removeEventListener: () => {},
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    store.clear();
    resetStorageCacheForTest();
  });

  it("starts empty on fresh visit and keeps referential stability across unchanged reads", () => {
    const first = getWorkspaceSnapshot();
    const second = getWorkspaceSnapshot();
    expect(first).toEqual(EMPTY_WORKSPACE_STATE);
    expect(first.originIds).toEqual([]);
    expect(first.targetIds).toEqual([]);
    expect(first).toBe(second);
  });

  it("persists workspace state and safely recovers from corrupted JSON", () => {
    saveWorkspaceState({
      originIds: ["JetDragon", "Anubis"],
      targetIds: ["Umihebi"],
      excludedPalIds: ["SheepBall"],
      ownedPalIds: ["Anubis", "CowPal"],
      ownedPartnersOnly: true,
      desiredPassiveIds: ["CraftSpeed_up3", "CraftSpeed_up2", "Legend", "Vampire", "ExtraIgnored"],
      maxDepth: "3",
      depthSlack: "2",
    });

    resetStorageCacheForTest();
    const restored = getWorkspaceSnapshot();
    expect(restored).toEqual({
      originIds: ["JetDragon", "Anubis"],
      targetIds: ["Umihebi"],
      excludedPalIds: ["SheepBall"],
      ownedPalIds: ["Anubis", "CowPal"],
      ownedPartnersOnly: true,
      desiredPassiveIds: ["CraftSpeed_up3", "CraftSpeed_up2", "Legend", "Vampire"],
      maxDepth: "3",
      depthSlack: "2",
    });

    store.set(WORKSPACE_STORAGE_KEY, "{broken-json");
    resetStorageCacheForTest();
    expect(getWorkspaceSnapshot()).toEqual(EMPTY_WORKSPACE_STATE);
  });

  it("encodes and decodes shareable URL query strings and validates ancestor results", () => {
    const qs = encodeWorkspaceShareQuery({
      originIds: ["JetDragon"],
      targetIds: ["Anubis", "Umihebi"],
      excludedPalIds: ["SheepBall"],
      maxDepth: "3",
      depthSlack: "0",
    });
    expect(qs).toContain("o=JetDragon");
    expect(qs).toContain("t=Anubis%2CUmihebi");

    const decoded = decodeWorkspaceShareQuery(
      qs,
      new Set(["JetDragon", "Anubis", "Umihebi", "SheepBall"]),
    );
    expect(decoded).toEqual({
      originIds: ["JetDragon"],
      targetIds: ["Anubis", "Umihebi"],
      excludedPalIds: ["SheepBall"],
      maxDepth: "3",
      depthSlack: "0",
    });

    expect(
      isAncestorResultMatchingInputs(
        {
          targetIds: ["Anubis", "Umihebi"],
          candidates: [],
          recommendedSets: [],
          selfBreedOnlyTargets: [],
          unreachableTargets: [],
          elapsedMs: 1,
        },
        ["Anubis", "Umihebi"],
      ),
    ).toBe(true);
    expect(isAncestorResultMatchingInputs(null, ["Anubis"])).toBe(false);
  });

  it("records, deduplicates, caps, removes, and clears recent combinations", () => {
    for (let i = 0; i < MAX_RECENT_HISTORY + 2; i++) {
      recordRecentCombination({
        originIds: [`Origin${i}`],
        targetIds: [`Target${i}`],
        excludedPalIds: [],
        maxDepth: "4",
        depthSlack: "1",
        bestSteps: 3,
        savedSteps: 1,
      });
    }

    const list = getHistorySnapshot();
    expect(list).toHaveLength(MAX_RECENT_HISTORY);
    expect(list[0]?.originIds).toEqual([`Origin${MAX_RECENT_HISTORY + 1}`]);

    const olderId = list[2]!.id;
    recordRecentCombination({
      originIds: list[2]!.originIds,
      targetIds: list[2]!.targetIds,
      excludedPalIds: [],
      maxDepth: "4",
      depthSlack: "1",
      bestSteps: 2,
      savedSteps: 2,
    });
    expect(getHistorySnapshot()[0]?.id).toBe(olderId);
    expect(getHistorySnapshot()).toHaveLength(MAX_RECENT_HISTORY);

    removeRecentCombination(olderId);
    expect(getHistorySnapshot().some((x) => x.id === olderId)).toBe(false);

    clearRecentCombinations();
    expect(getHistorySnapshot()).toHaveLength(0);
    expect(store.has(HISTORY_STORAGE_KEY)).toBe(false);

    // Target-only (origin-free reverse discovery) entries are excluded from recent history
    recordRecentCombination({
      originIds: [],
      targetIds: ["Anubis", "CowPal"],
      excludedPalIds: [],
      maxDepth: "4",
      depthSlack: "1",
      bestSteps: null,
      savedSteps: 0,
    });
    expect(getHistorySnapshot()).toHaveLength(0);
  });

  it("saves, deduplicates by name, restores, and deletes custom target presets", () => {
    const saved = saveCustomPreset({
      name: "목장 거점",
      targetIds: ["CowPal", "ChickenPal", "SoldierBee"],
      desiredPassiveIds: ["Vampire", "PAL_FullStomach_Down_3"],
    });
    expect(saved).not.toBeNull();
    expect(getPresetsSnapshot()).toHaveLength(1);

    resetStorageCacheForTest();
    const restored = getPresetsSnapshot();
    expect(restored[0]?.name).toBe("목장 거점");
    expect(restored[0]?.targetIds).toEqual(["CowPal", "ChickenPal", "SoldierBee"]);
    expect(restored[0]?.desiredPassiveIds).toEqual(["Vampire", "PAL_FullStomach_Down_3"]);

    deleteCustomPreset(restored[0]!.id);
    expect(getPresetsSnapshot()).toHaveLength(0);
  });
});

describe("paldex and detail page static prerendering & prefetch guards", () => {
  it("statically prerenders all pal detail pages with dedicated loading skeletons", () => {
    const detailPagePath = path.join(APP_DIR, "pals", "[id]", "page.tsx");
    const detailLoadingPath = path.join(APP_DIR, "pals", "[id]", "loading.tsx");
    const palsLoadingPath = path.join(APP_DIR, "pals", "loading.tsx");

    expect(fs.existsSync(detailPagePath)).toBe(true);
    expect(fs.existsSync(detailLoadingPath)).toBe(true);
    expect(fs.existsSync(palsLoadingPath)).toBe(true);

    const detailPageSource = fs.readFileSync(detailPagePath, "utf8");
    expect(detailPageSource).toContain("generateStaticParams");
    expect(detailPageSource).toContain("dynamicParams = false");
  });

  it("disables bulk viewport prefetching on dense pal link lists", () => {
    for (const filename of [
      "paldex-directory.tsx",
      "pal-detail-page-client.tsx",
      "special-combinations-view.tsx",
    ]) {
      const content = fs.readFileSync(path.join(SITE_DIR, filename), "utf8");
      expect(content, filename).toContain("prefetch={false}");
    }
  });
});
