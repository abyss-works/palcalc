"use client";

import { useSyncExternalStore } from "react";

export type DepthSlack = "0" | "1" | "2";
export type MaxDepthOption = "2" | "3" | "4" | "5";

export interface PersistedWorkspaceState {
  originIds: readonly string[];
  targetIds: readonly string[];
  excludedPalIds: readonly string[];
  maxDepth: MaxDepthOption;
  depthSlack: DepthSlack;
}

export interface RecentCombinationEntry {
  id: string;
  originIds: readonly string[];
  targetIds: readonly string[];
  excludedPalIds: readonly string[];
  maxDepth: MaxDepthOption;
  depthSlack: DepthSlack;
  bestSteps: number | null;
  savedSteps: number;
  savedAt: number;
}

export const WORKSPACE_STORAGE_KEY = "palcalc.workspace.v1";
export const HISTORY_STORAGE_KEY = "palcalc.history.v1";
export const MAX_RECENT_HISTORY = 8;

const VALID_DEPTH_SLACKS = new Set<DepthSlack>(["0", "1", "2"]);
const VALID_MAX_DEPTHS = new Set<MaxDepthOption>(["2", "3", "4", "5"]);

export const EMPTY_WORKSPACE_STATE: PersistedWorkspaceState = Object.freeze({
  originIds: Object.freeze([]),
  targetIds: Object.freeze([]),
  excludedPalIds: Object.freeze([]),
  maxDepth: "4",
  depthSlack: "1",
});

export const EMPTY_HISTORY: readonly RecentCombinationEntry[] = Object.freeze([]);

function sanitizeIdList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

export function sanitizeWorkspaceState(input: unknown): PersistedWorkspaceState {
  if (!input || typeof input !== "object") {
    return EMPTY_WORKSPACE_STATE;
  }
  const obj = input as Record<string, unknown>;
  const maxDepth =
    typeof obj.maxDepth === "string" &&
    VALID_MAX_DEPTHS.has(obj.maxDepth as MaxDepthOption)
      ? (obj.maxDepth as MaxDepthOption)
      : "4";
  const depthSlack =
    typeof obj.depthSlack === "string" &&
    VALID_DEPTH_SLACKS.has(obj.depthSlack as DepthSlack)
      ? (obj.depthSlack as DepthSlack)
      : "1";

  return {
    originIds: sanitizeIdList(obj.originIds),
    targetIds: sanitizeIdList(obj.targetIds),
    excludedPalIds: sanitizeIdList(obj.excludedPalIds),
    maxDepth,
    depthSlack,
  };
}

export function buildCombinationKey(
  state: Pick<
    PersistedWorkspaceState,
    "originIds" | "targetIds" | "excludedPalIds" | "maxDepth" | "depthSlack"
  >,
): string {
  const o = [...state.originIds].sort().join(",");
  const t = [...state.targetIds].sort().join(",");
  const e = [...state.excludedPalIds].sort().join(",");
  return `${o}|${t}|${e}|${state.maxDepth}|${state.depthSlack}`;
}

export function sanitizeHistory(input: unknown): RecentCombinationEntry[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: RecentCombinationEntry[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const originIds = sanitizeIdList(obj.originIds);
    const targetIds = sanitizeIdList(obj.targetIds);
    if (originIds.length === 0 || targetIds.length === 0) continue;
    const excludedPalIds = sanitizeIdList(obj.excludedPalIds);
    const maxDepth =
      typeof obj.maxDepth === "string" &&
      VALID_MAX_DEPTHS.has(obj.maxDepth as MaxDepthOption)
        ? (obj.maxDepth as MaxDepthOption)
        : "4";
    const depthSlack =
      typeof obj.depthSlack === "string" &&
      VALID_DEPTH_SLACKS.has(obj.depthSlack as DepthSlack)
        ? (obj.depthSlack as DepthSlack)
        : "1";
    const id = buildCombinationKey({
      originIds,
      targetIds,
      excludedPalIds,
      maxDepth,
      depthSlack,
    });
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      originIds,
      targetIds,
      excludedPalIds,
      maxDepth,
      depthSlack,
      bestSteps:
        typeof obj.bestSteps === "number" && Number.isFinite(obj.bestSteps)
          ? obj.bestSteps
          : null,
      savedSteps:
        typeof obj.savedSteps === "number" && Number.isFinite(obj.savedSteps)
          ? Math.max(0, obj.savedSteps)
          : 0,
      savedAt:
        typeof obj.savedAt === "number" && Number.isFinite(obj.savedAt)
          ? obj.savedAt
          : 0,
    });
    if (out.length >= MAX_RECENT_HISTORY) break;
  }
  return out;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

let lastWorkspaceRaw: string | null = null;
let lastWorkspaceSnapshot: PersistedWorkspaceState = EMPTY_WORKSPACE_STATE;

let lastHistoryRaw: string | null = null;
let lastHistorySnapshot: readonly RecentCombinationEntry[] = EMPTY_HISTORY;

const workspaceListeners = new Set<() => void>();
const historyListeners = new Set<() => void>();

function notifyWorkspaceListeners() {
  for (const listener of workspaceListeners) listener();
}

function notifyHistoryListeners() {
  for (const listener of historyListeners) listener();
}

export function getWorkspaceSnapshot(): PersistedWorkspaceState {
  const storage = getSafeStorage();
  if (!storage) return EMPTY_WORKSPACE_STATE;
  let raw: string | null = null;
  try {
    raw = storage.getItem(WORKSPACE_STORAGE_KEY);
  } catch {
    return EMPTY_WORKSPACE_STATE;
  }
  if (raw === lastWorkspaceRaw) {
    return lastWorkspaceSnapshot;
  }
  lastWorkspaceRaw = raw;
  if (!raw) {
    lastWorkspaceSnapshot = EMPTY_WORKSPACE_STATE;
    return lastWorkspaceSnapshot;
  }
  try {
    lastWorkspaceSnapshot = sanitizeWorkspaceState(JSON.parse(raw));
  } catch {
    lastWorkspaceSnapshot = EMPTY_WORKSPACE_STATE;
  }
  return lastWorkspaceSnapshot;
}

export function getServerWorkspaceSnapshot(): PersistedWorkspaceState {
  return EMPTY_WORKSPACE_STATE;
}

export function getHistorySnapshot(): readonly RecentCombinationEntry[] {
  const storage = getSafeStorage();
  if (!storage) return EMPTY_HISTORY;
  let raw: string | null = null;
  try {
    raw = storage.getItem(HISTORY_STORAGE_KEY);
  } catch {
    return EMPTY_HISTORY;
  }
  if (raw === lastHistoryRaw) {
    return lastHistorySnapshot;
  }
  lastHistoryRaw = raw;
  if (!raw) {
    lastHistorySnapshot = EMPTY_HISTORY;
    return lastHistorySnapshot;
  }
  try {
    lastHistorySnapshot = sanitizeHistory(JSON.parse(raw));
  } catch {
    lastHistorySnapshot = EMPTY_HISTORY;
  }
  return lastHistorySnapshot;
}

export function getServerHistorySnapshot(): readonly RecentCombinationEntry[] {
  return EMPTY_HISTORY;
}

export function saveWorkspaceState(next: PersistedWorkspaceState): void {
  const clean = sanitizeWorkspaceState(next);
  const raw = JSON.stringify(clean);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(WORKSPACE_STORAGE_KEY, raw);
    } catch {
      // Ignore quota / private-mode storage errors
    }
  }
  lastWorkspaceRaw = raw;
  lastWorkspaceSnapshot = clean;
  notifyWorkspaceListeners();
}

export function updateWorkspaceState(
  updater: (prev: PersistedWorkspaceState) => PersistedWorkspaceState,
): void {
  const current = getWorkspaceSnapshot();
  saveWorkspaceState(updater(current));
}

export function recordRecentCombination(
  entry: Omit<RecentCombinationEntry, "id" | "savedAt">,
): void {
  if (entry.originIds.length === 0 || entry.targetIds.length === 0) return;
  const id = buildCombinationKey(entry);
  const current = getHistorySnapshot();
  const existing = current[0];
  if (
    existing &&
    existing.id === id &&
    existing.bestSteps === entry.bestSteps &&
    existing.savedSteps === entry.savedSteps
  ) {
    return;
  }

  const nextEntry: RecentCombinationEntry = {
    ...entry,
    id,
    savedAt: Date.now(),
  };
  const nextList = [
    nextEntry,
    ...current.filter((item) => item.id !== id),
  ].slice(0, MAX_RECENT_HISTORY);
  const raw = JSON.stringify(nextList);

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(HISTORY_STORAGE_KEY, raw);
    } catch {
      // Ignore storage errors
    }
  }
  lastHistoryRaw = raw;
  lastHistorySnapshot = nextList;
  notifyHistoryListeners();
}

export function removeRecentCombination(id: string): void {
  const current = getHistorySnapshot();
  const nextList = current.filter((item) => item.id !== id);
  const raw = JSON.stringify(nextList);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(HISTORY_STORAGE_KEY, raw);
    } catch {
      // Ignore storage errors
    }
  }
  lastHistoryRaw = raw;
  lastHistorySnapshot = nextList;
  notifyHistoryListeners();
}

export function clearRecentCombinations(): void {
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  lastHistoryRaw = null;
  lastHistorySnapshot = EMPTY_HISTORY;
  notifyHistoryListeners();
}

export function resetStorageCacheForTest(): void {
  lastWorkspaceRaw = null;
  lastWorkspaceSnapshot = EMPTY_WORKSPACE_STATE;
  lastHistoryRaw = null;
  lastHistorySnapshot = EMPTY_HISTORY;
}

function subscribeWorkspace(listener: () => void): () => void {
  workspaceListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === WORKSPACE_STORAGE_KEY || e.key === null) {
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    workspaceListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function subscribeHistory(listener: () => void): () => void {
  historyListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === HISTORY_STORAGE_KEY || e.key === null) {
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    historyListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export function usePersistedWorkspace(): PersistedWorkspaceState {
  return useSyncExternalStore(
    subscribeWorkspace,
    getWorkspaceSnapshot,
    getServerWorkspaceSnapshot,
  );
}

export function useRecentCombinations(): readonly RecentCombinationEntry[] {
  return useSyncExternalStore(
    subscribeHistory,
    getHistorySnapshot,
    getServerHistorySnapshot,
  );
}
