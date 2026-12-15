import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getTargetSummary,
  isResultMatchingInputs,
} from "@/components/workspace/workspace-state";
import type { MultiTargetResult } from "@/engine/types";

const WORKSPACE_DIR = path.resolve(
  process.cwd(),
  "src",
  "components",
  "workspace",
);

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
  const workspaceFiles = fs
    .readdirSync(WORKSPACE_DIR)
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => ({
      name: f,
      content: fs.readFileSync(path.join(WORKSPACE_DIR, f), "utf8"),
    }));

  it("forbids planner, math, developer jargon, and unrequested logo ornaments in public workspace", () => {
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
    ];

    for (const file of workspaceFiles) {
      for (const term of bannedTerms) {
        expect(
          file.content.includes(term),
          `${file.name} must not expose "${term}"`,
        ).toBe(false);
      }
    }
  });

  it("forbids middle dots, em/en dashes, native dialogs, and raw title tooltips in public workspace", () => {
    const bannedPatterns: Array<{ label: string; regex: RegExp }> = [
      { label: "middle dot (·)", regex: /·/ },
      { label: "em/en dash (—/–)", regex: /[—–]/ },
      {
        label: "native dialog",
        regex: /\bwindow\.(alert|confirm|prompt)\s*\(/,
      },
      { label: "raw HTML title tooltip", regex: /<[a-z][a-z0-9]*\b[^>]*\stitle=/ },
    ];

    for (const file of workspaceFiles) {
      for (const rule of bannedPatterns) {
        expect(
          rule.regex.test(file.content),
          `${file.name} violated UI-UX guard: ${rule.label}`,
        ).toBe(false);
      }
    }
  });
});
