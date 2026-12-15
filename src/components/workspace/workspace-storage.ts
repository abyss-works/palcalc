"use client";

import { useSyncExternalStore } from "react";

export type DepthSlack = "0" | "1" | "2";
export type MaxDepthOption = "2" | "3" | "4" | "5";

export interface PersistedWorkspaceState {
  originIds: readonly string[];
  targetIds: readonly string[];
  excludedPalIds: readonly string[];
  ownedPalIds: readonly string[];
  ownedPartnersOnly: boolean;
  desiredPassiveIds: readonly string[];
  maxDepth: MaxDepthOption;
  depthSlack: DepthSlack;
}

export interface CustomTargetPreset {
  id: string;
  name: string;
  targetIds: readonly string[];
  desiredPassiveIds: readonly string[];
  createdAt: number;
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
export const PRESETS_STORAGE_KEY = "palcalc.presets.v1";
export const MAX_RECENT_HISTORY = 8;
export const MAX_DESIRED_PASSIVES = 4;
export const MAX_CUSTOM_PRESETS = 20;

const VALID_DEPTH_SLACKS = new Set<DepthSlack>(["0", "1", "2"]);
const VALID_MAX_DEPTHS = new Set<MaxDepthOption>(["2", "3", "4", "5"]);

export const EMPTY_WORKSPACE_STATE: PersistedWorkspaceState = Object.freeze({
  originIds: Object.freeze([]),
  targetIds: Object.freeze([]),
  excludedPalIds: Object.freeze([]),
  ownedPalIds: Object.freeze([]),
  ownedPartnersOnly: false,
  desiredPassiveIds: Object.freeze([]),
  maxDepth: "4",
  depthSlack: "1",
});

export const EMPTY_HISTORY: readonly RecentCombinationEntry[] = Object.freeze([]);
export const EMPTY_PRESETS: readonly CustomTargetPreset[] = Object.freeze([]);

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
    ownedPalIds: sanitizeIdList(obj.ownedPalIds),
    ownedPartnersOnly: obj.ownedPartnersOnly === true,
    desiredPassiveIds: sanitizeIdList(obj.desiredPassiveIds).slice(
      0,
      MAX_DESIRED_PASSIVES,
    ),
    maxDepth,
    depthSlack,
  };
}

export function encodeWorkspaceShareQuery(
  state: Pick<
    PersistedWorkspaceState,
    "originIds" | "targetIds" | "excludedPalIds" | "maxDepth" | "depthSlack"
  >,
): string {
  const params = new URLSearchParams();
  if (state.originIds.length > 0) params.set("o", state.originIds.join(","));
  if (state.targetIds.length > 0) params.set("t", state.targetIds.join(","));
  if (state.excludedPalIds.length > 0) {
    params.set("e", state.excludedPalIds.join(","));
  }
  if (state.maxDepth !== "4") params.set("d", state.maxDepth);
  if (state.depthSlack !== "1") params.set("s", state.depthSlack);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function decodeWorkspaceShareQuery(
  search: string,
  validPalIds: ReadonlySet<string>,
): Partial<PersistedWorkspaceState> | null {
  const params = new URLSearchParams(search);
  const rawO = params.get("o");
  const rawT = params.get("t");
  const rawE = params.get("e");
  const rawD = params.get("d");
  const rawS = params.get("s");
  if (!rawO && !rawT && !rawE && !rawD && !rawS) return null;

  const parseValid = (raw: string | null): string[] => {
    if (!raw) return [];
    return sanitizeIdList(raw.split(",")).filter((id) => validPalIds.has(id));
  };

  const patch: Partial<PersistedWorkspaceState> = {};
  if (rawO !== null) patch.originIds = parseValid(rawO);
  if (rawT !== null) patch.targetIds = parseValid(rawT);
  if (rawE !== null) patch.excludedPalIds = parseValid(rawE);
  if (rawD && VALID_MAX_DEPTHS.has(rawD as MaxDepthOption)) {
    patch.maxDepth = rawD as MaxDepthOption;
  }
  if (rawS && VALID_DEPTH_SLACKS.has(rawS as DepthSlack)) {
    patch.depthSlack = rawS as DepthSlack;
  }

  const hasAny =
    (patch.originIds && patch.originIds.length > 0) ||
    (patch.targetIds && patch.targetIds.length > 0) ||
    (patch.excludedPalIds && patch.excludedPalIds.length > 0) ||
    patch.maxDepth !== undefined ||
    patch.depthSlack !== undefined;

  return hasAny ? patch : null;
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

let lastPresetsRaw: string | null = null;
let lastPresetsSnapshot: readonly CustomTargetPreset[] = EMPTY_PRESETS;

const workspaceListeners = new Set<() => void>();
const historyListeners = new Set<() => void>();
const presetsListeners = new Set<() => void>();

function notifyWorkspaceListeners() {
  for (const listener of workspaceListeners) listener();
}

function notifyHistoryListeners() {
  for (const listener of historyListeners) listener();
}

function notifyPresetsListeners() {
  for (const listener of presetsListeners) listener();
}

export function sanitizeCustomPresets(input: unknown): CustomTargetPreset[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: CustomTargetPreset[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim() : "";
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const targetIds = sanitizeIdList(obj.targetIds);
    if (!id || !name || targetIds.length === 0 || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: name.slice(0, 40),
      targetIds,
      desiredPassiveIds: sanitizeIdList(obj.desiredPassiveIds).slice(
        0,
        MAX_DESIRED_PASSIVES,
      ),
      createdAt:
        typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt)
          ? obj.createdAt
          : 0,
    });
    if (out.length >= MAX_CUSTOM_PRESETS) break;
  }
  return out;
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

export function getPresetsSnapshot(): readonly CustomTargetPreset[] {
  const storage = getSafeStorage();
  if (!storage) return EMPTY_PRESETS;
  let raw: string | null = null;
  try {
    raw = storage.getItem(PRESETS_STORAGE_KEY);
  } catch {
    return EMPTY_PRESETS;
  }
  if (raw === lastPresetsRaw) {
    return lastPresetsSnapshot;
  }
  lastPresetsRaw = raw;
  if (!raw) {
    lastPresetsSnapshot = EMPTY_PRESETS;
    return lastPresetsSnapshot;
  }
  try {
    lastPresetsSnapshot = sanitizeCustomPresets(JSON.parse(raw));
  } catch {
    lastPresetsSnapshot = EMPTY_PRESETS;
  }
  return lastPresetsSnapshot;
}

export function getServerPresetsSnapshot(): readonly CustomTargetPreset[] {
  return EMPTY_PRESETS;
}

export function saveCustomPreset(input: {
  name: string;
  targetIds: readonly string[];
  desiredPassiveIds?: readonly string[];
}): CustomTargetPreset | null {
  const name = input.name.trim().slice(0, 40);
  const targetIds = sanitizeIdList(input.targetIds);
  if (!name || targetIds.length === 0) return null;

  const desiredPassiveIds = sanitizeIdList(input.desiredPassiveIds ?? []).slice(
    0,
    MAX_DESIRED_PASSIVES,
  );
  const current = getPresetsSnapshot();
  const nextPreset: CustomTargetPreset = {
    id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    targetIds,
    desiredPassiveIds,
    createdAt: Date.now(),
  };
  const nextList = [
    nextPreset,
    ...current.filter((item) => item.name !== name),
  ].slice(0, MAX_CUSTOM_PRESETS);
  const raw = JSON.stringify(nextList);

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(PRESETS_STORAGE_KEY, raw);
    } catch {
      // Ignore storage errors
    }
  }
  lastPresetsRaw = raw;
  lastPresetsSnapshot = nextList;
  notifyPresetsListeners();
  return nextPreset;
}

export function deleteCustomPreset(id: string): void {
  const current = getPresetsSnapshot();
  const nextList = current.filter((item) => item.id !== id);
  const raw = JSON.stringify(nextList);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(PRESETS_STORAGE_KEY, raw);
    } catch {
      // Ignore storage errors
    }
  }
  lastPresetsRaw = raw;
  lastPresetsSnapshot = nextList;
  notifyPresetsListeners();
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
  lastPresetsRaw = null;
  lastPresetsSnapshot = EMPTY_PRESETS;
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

function subscribePresets(listener: () => void): () => void {
  presetsListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PRESETS_STORAGE_KEY || e.key === null) {
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    presetsListeners.delete(listener);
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

export function useCustomPresets(): readonly CustomTargetPreset[] {
  return useSyncExternalStore(
    subscribePresets,
    getPresetsSnapshot,
    getServerPresetsSnapshot,
  );
}
