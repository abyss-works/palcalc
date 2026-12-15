import type { CommonAncestorResult, MultiTargetResult } from "@/engine/types";

export interface TargetCountSummary {
  total: number;
  reachable: number;
  countText: string;
}

export function isResultMatchingInputs(
  result: MultiTargetResult | null,
  originIds: readonly string[],
  targetIds: readonly string[],
): result is MultiTargetResult {
  if (!result || originIds.length === 0 || targetIds.length === 0) return false;

  const uniqueOrigins = new Set(originIds);
  if (result.originIds.length !== uniqueOrigins.size) return false;
  for (const oid of result.originIds) {
    if (!uniqueOrigins.has(oid)) return false;
  }

  const uniqueTargets = new Set(targetIds);
  if (result.targetIds.length !== uniqueTargets.size) return false;
  for (const tid of result.targetIds) {
    if (!uniqueTargets.has(tid)) return false;
  }
  return true;
}

export function isAncestorResultMatchingInputs(
  result: CommonAncestorResult | null,
  targetIds: readonly string[],
): result is CommonAncestorResult {
  if (!result || targetIds.length === 0) return false;
  const uniqueTargets = new Set(targetIds);
  if (result.targetIds.length !== uniqueTargets.size) return false;
  for (const tid of result.targetIds) {
    if (!uniqueTargets.has(tid)) return false;
  }
  return true;
}

export function getTargetSummary(
  targetIds: readonly string[],
  activeResult: MultiTargetResult | null,
): TargetCountSummary {
  const uniqueInputs = new Set(targetIds);
  const total = uniqueInputs.size;

  if (total === 0) {
    return { total: 0, reachable: 0, countText: "0종" };
  }

  if (!activeResult) {
    return { total, reachable: 0, countText: `${total}종` };
  }

  const reachableSet = new Set(activeResult.reachableTargetIds);
  let reachable = 0;
  for (const tid of uniqueInputs) {
    if (reachableSet.has(tid)) reachable++;
  }

  return {
    total,
    reachable,
    countText: `${reachable}/${total}`,
  };
}
