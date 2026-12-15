"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DiagnosticState } from "@/components/ui";
import { fetchPublishedDataset } from "@/data/loader";
import type { DatasetManifest, PalSpecies, PassiveSkill } from "@/data/schema";
import {
  buildBreedingGraph,
  findAlternativeIntermediates,
  findCommonAncestors,
  findTargetRoutes,
  getDirectRecipesForPal,
  solveMultiTarget,
  type AlternativeIntermediatesRequest,
  type AlternativeIntermediatesResult,
  type BreedingGraph,
  type CommonAncestorRequest,
  type CommonAncestorResult,
  type DirectRecipeResult,
  type MultiTargetRequest,
  type MultiTargetResult,
  type TargetRoutesRequest,
  type TargetRoutesResult,
} from "@/engine";
import type { WorkerResponse } from "./protocol";

export interface UseBreedingWorkerReturn {
  ready: boolean;
  species: readonly PalSpecies[];
  passiveSkills: readonly PassiveSkill[];
  manifest: DatasetManifest | null;
  result: MultiTargetResult | null;
  ancestorResult: CommonAncestorResult | null;
  ancestorLoading: boolean;
  targetRoutesResult: TargetRoutesResult | null;
  targetRoutesLoading: boolean;
  diagnostic: DiagnosticState;
  solve: (request: MultiTargetRequest) => void;
  findAncestors: (request: CommonAncestorRequest) => void;
  clearAncestors: () => void;
  getTargetRoutes: (request: TargetRoutesRequest) => void;
  clearTargetRoutes: () => void;
  getAlternativeIntermediates: (
    request: AlternativeIntermediatesRequest,
  ) => Promise<AlternativeIntermediatesResult | null>;
  getDirectRecipes: (childId: string) => Promise<DirectRecipeResult | null>;
  cancel: () => void;
  clearResult: () => void;
  retryInit: () => void;
}

const INITIAL_DIAGNOSTIC: DiagnosticState = {
  status: "running",
  phase: "filtering",
  progressPercent: 12,
  elapsedMs: null,
  datasetLabel: "팰월드 데이터 불러오는 중",
  datasetIsSynthetic: false,
  solverLabel: "초기화 중",
  exploredEdges: 0,
  unreachable: [],
};

export function useBreedingWorker(): UseBreedingWorkerReturn {
  const workerRef = useRef<Worker | null>(null);
  const fallbackGraphRef = useRef<BreedingGraph | null>(null);
  const usingFallbackRef = useRef(false);
  const reqSeqRef = useRef(0);
  const ancestorSeqRef = useRef(0);
  const targetRoutesSeqRef = useRef(0);
  const recipeSeqRef = useRef(0);
  const pendingRecipesRef = useRef<
    Map<number, (result: DirectRecipeResult | null) => void>
  >(new Map());
  const altSeqRef = useRef(0);
  const pendingAltRef = useRef<
    Map<number, (result: AlternativeIntermediatesResult | null) => void>
  >(new Map());
  const speciesMapRef = useRef<Map<string, PalSpecies>>(new Map());
  const lastRequestRef = useRef<MultiTargetRequest | null>(null);

  const [ready, setReady] = useState(false);
  const [species, setSpecies] = useState<readonly PalSpecies[]>([]);
  const [passiveSkills, setPassiveSkills] = useState<readonly PassiveSkill[]>([]);
  const [manifest, setManifest] = useState<DatasetManifest | null>(null);
  const [result, setResult] = useState<MultiTargetResult | null>(null);
  const [ancestorResult, setAncestorResult] =
    useState<CommonAncestorResult | null>(null);
  const [ancestorLoading, setAncestorLoading] = useState(false);
  const [targetRoutesResult, setTargetRoutesResult] =
    useState<TargetRoutesResult | null>(null);
  const [targetRoutesLoading, setTargetRoutesLoading] = useState(false);
  const [diagnostic, setDiagnostic] = useState<DiagnosticState>(INITIAL_DIAGNOSTIC);
  const [initTick, setInitTick] = useState(0);

  const formatDatasetLabel = (m: DatasetManifest, isFallback: boolean) =>
    `${m.version} (${m.speciesCount}종 · 특수 ${m.specialCount}${isFallback ? " · 메인스레드 폴백" : ""})`;

  const mapUnreachable = (res: MultiTargetResult) =>
    res.unreachable.map((u) => {
      const sp = speciesMapRef.current.get(u.targetId);
      return {
        dexNo: sp?.dexNo ?? "#???",
        nameKo: sp?.nameKo ?? u.targetId,
        reason: u.reason,
      };
    });

  useEffect(() => {
    let cancelled = false;
    const pendingRecipes = pendingRecipesRef.current;
    const pendingAlt = pendingAltRef.current;

    const initFallback = async (reason?: string) => {
      try {
        usingFallbackRef.current = true;
        const t0 = performance.now();
        const { dataset, manifest: m } = await fetchPublishedDataset("");
        if (cancelled) return;
        const graph = buildBreedingGraph(dataset);
        fallbackGraphRef.current = graph;
        const map = new Map<string, PalSpecies>();
        for (const sp of dataset.species) map.set(sp.id, sp);
        speciesMapRef.current = map;
        setSpecies(dataset.species);
        setPassiveSkills(dataset.passiveSkills);
        setManifest(m);
        setReady(true);
        setDiagnostic({
          status: "idle",
          phase: "idle",
          progressPercent: 100,
          elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
          datasetLabel: formatDatasetLabel(m, true),
          datasetIsSynthetic: false,
          solverLabel: reason ? `폴백 준비 (${reason})` : "메인스레드 폴백",
          exploredEdges: graph.totalEdges,
          unreachable: [],
        });
      } catch (err) {
        if (cancelled) return;
        const detail = err instanceof Error ? err.message : String(err);
        setDiagnostic({
          status: "error",
          phase: "error",
          progressPercent: 0,
          elapsedMs: null,
          datasetLabel: "데이터 로드 실패",
          datasetIsSynthetic: false,
          solverLabel: "초기화 중단",
          exploredEdges: 0,
          unreachable: [],
          error: {
            code: "DATA_LOAD_FAILED",
            message: detail,
            hint: "네트워크 상태와 /data/manifest.json 응답을 확인한 뒤 다시 시도하세요.",
          },
        });
      }
    };

    try {
      const worker = new Worker(
        new URL("./breeding.worker.ts", import.meta.url),
        { type: "module" },
      );
      workerRef.current = worker;
      usingFallbackRef.current = false;

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        if (cancelled) return;
        const msg = event.data;

        if (msg.type === "INIT_READY") {
          const map = new Map<string, PalSpecies>();
          for (const sp of msg.species) map.set(sp.id, sp);
          speciesMapRef.current = map;
          setSpecies(msg.species);
          setPassiveSkills(msg.passiveSkills);
          setManifest(msg.manifest);
          setReady(true);
          setDiagnostic({
            status: "idle",
            phase: "idle",
            progressPercent: 100,
            elapsedMs: msg.graphBuildMs,
            datasetLabel: formatDatasetLabel(msg.manifest, false),
            datasetIsSynthetic: false,
            solverLabel: "Worker 준비",
            exploredEdges: msg.totalEdges,
            unreachable: [],
          });
          return;
        }

        if (msg.type === "PROGRESS") {
          if (msg.requestId !== reqSeqRef.current) return;
          setDiagnostic((prev) => ({
            ...prev,
            status: "running",
            phase: msg.progress.phase,
            progressPercent: msg.progress.percent,
            elapsedMs: msg.progress.elapsedMs,
            exploredEdges: msg.progress.evaluatedEdges,
            error: undefined,
          }));
          return;
        }

        if (msg.type === "RESULT") {
          if (msg.requestId !== reqSeqRef.current) return;
          setResult(msg.result);
          const unreach = mapUnreachable(msg.result);
          setDiagnostic((prev) => ({
            ...prev,
            status: unreach.length > 0 ? "degraded" : "ready",
            phase: "ready",
            progressPercent: 100,
            elapsedMs: msg.result.elapsedMs,
            solverLabel:
              msg.result.solverMode === "exact"
                ? "정확해 (Steiner DP)"
                : "근사해 (Hub Heuristic)",
            exploredEdges: msg.result.exploredEdges,
            unreachable: unreach,
            error: undefined,
          }));
          return;
        }

        if (msg.type === "ANCESTOR_RESULT") {
          if (msg.requestId !== ancestorSeqRef.current) return;
          setAncestorResult(msg.result);
          setAncestorLoading(false);
          return;
        }

        if (msg.type === "TARGET_ROUTES") {
          if (msg.requestId !== targetRoutesSeqRef.current) return;
          setTargetRoutesResult(msg.result);
          setTargetRoutesLoading(false);
          return;
        }

        if (msg.type === "DIRECT_RECIPES") {
          const resolve = pendingRecipes.get(msg.requestId);
          if (resolve) {
            pendingRecipes.delete(msg.requestId);
            resolve(msg.result);
          }
          return;
        }

        if (msg.type === "ALT_INTERMEDIATES") {
          const resolve = pendingAlt.get(msg.requestId);
          if (resolve) {
            pendingAlt.delete(msg.requestId);
            resolve(msg.result);
          }
          return;
        }

        if (msg.type === "ERROR") {
          if (msg.requestId !== undefined && msg.requestId !== reqSeqRef.current) {
            return;
          }
          setDiagnostic((prev) => ({
            ...prev,
            status: "error",
            phase: "error",
            error: msg.error,
          }));
        }
      };

      worker.onerror = () => {
        if (cancelled) return;
        worker.terminate();
        workerRef.current = null;
        void initFallback("Worker 오류");
      };

      worker.postMessage({ type: "INIT", baseUrl: "" });
    } catch {
      void initFallback("Worker 미지원");
    }

    return () => {
      cancelled = true;
      for (const resolve of pendingRecipes.values()) {
        resolve(null);
      }
      pendingRecipes.clear();
      for (const resolve of pendingAlt.values()) {
        resolve(null);
      }
      pendingAlt.clear();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [initTick]);

  const solve = useCallback((request: MultiTargetRequest) => {
    lastRequestRef.current = request;
    const reqId = ++reqSeqRef.current;

    if (usingFallbackRef.current && fallbackGraphRef.current) {
      try {
        const res = solveMultiTarget(fallbackGraphRef.current, request);
        setResult(res);
        const unreach = mapUnreachable(res);
        setDiagnostic((prev) => ({
          ...prev,
          status: unreach.length > 0 ? "degraded" : "ready",
          phase: "ready",
          progressPercent: 100,
          elapsedMs: res.elapsedMs,
          solverLabel:
            res.solverMode === "exact"
              ? "정확해 (Steiner DP · 폴백)"
              : "근사해 (폴백)",
          exploredEdges: res.exploredEdges,
          unreachable: unreach,
          error: undefined,
        }));
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setDiagnostic((prev) => ({
          ...prev,
          status: "error",
          phase: "error",
          error: {
            code: "FALLBACK_SOLVE_FAILED",
            message: detail,
            hint: "목적지 수나 최대 깊이를 조정한 뒤 다시 시도하세요.",
          },
        }));
      }
      return;
    }

    if (!workerRef.current) return;

    setDiagnostic((prev) => ({
      ...prev,
      status: "running",
      phase: "filtering",
      progressPercent: 14,
      error: undefined,
    }));

    workerRef.current.postMessage({
      type: "SOLVE",
      requestId: reqId,
      payload: request,
    });
  }, []);

  const findAncestors = useCallback((request: CommonAncestorRequest) => {
    const reqId = ++ancestorSeqRef.current;

    if (usingFallbackRef.current && fallbackGraphRef.current) {
      const res = findCommonAncestors(fallbackGraphRef.current, request);
      setAncestorResult(res);
      setAncestorLoading(false);
      return;
    }

    if (!workerRef.current) return;
    setAncestorLoading(true);
    workerRef.current.postMessage({
      type: "FIND_ANCESTORS",
      requestId: reqId,
      payload: request,
    });
  }, []);

  const clearAncestors = useCallback(() => {
    ancestorSeqRef.current += 1;
    setAncestorResult(null);
    setAncestorLoading(false);
  }, []);

  const getTargetRoutes = useCallback((request: TargetRoutesRequest) => {
    const reqId = ++targetRoutesSeqRef.current;

    if (usingFallbackRef.current && fallbackGraphRef.current) {
      const res = findTargetRoutes(fallbackGraphRef.current, request);
      setTargetRoutesResult(res);
      setTargetRoutesLoading(false);
      return;
    }

    if (!workerRef.current) return;
    setTargetRoutesLoading(true);
    workerRef.current.postMessage({
      type: "GET_TARGET_ROUTES",
      requestId: reqId,
      payload: request,
    });
  }, []);

  const clearTargetRoutes = useCallback(() => {
    targetRoutesSeqRef.current += 1;
    setTargetRoutesResult(null);
    setTargetRoutesLoading(false);
  }, []);

  const getDirectRecipes = useCallback(
    (childId: string): Promise<DirectRecipeResult | null> => {
      if (usingFallbackRef.current && fallbackGraphRef.current) {
        return Promise.resolve(
          getDirectRecipesForPal(fallbackGraphRef.current, childId),
        );
      }
      const worker = workerRef.current;
      if (!worker) return Promise.resolve(null);
      const reqId = ++recipeSeqRef.current;
      return new Promise<DirectRecipeResult | null>((resolve) => {
        pendingRecipesRef.current.set(reqId, resolve);
        worker.postMessage({
          type: "GET_DIRECT_RECIPES",
          requestId: reqId,
          childId,
        });
      });
    },
    [],
  );

  const getAlternativeIntermediates = useCallback(
    (
      request: AlternativeIntermediatesRequest,
    ): Promise<AlternativeIntermediatesResult | null> => {
      if (usingFallbackRef.current && fallbackGraphRef.current) {
        return Promise.resolve(
          findAlternativeIntermediates(fallbackGraphRef.current, request),
        );
      }
      const worker = workerRef.current;
      if (!worker) return Promise.resolve(null);
      const reqId = ++altSeqRef.current;
      return new Promise<AlternativeIntermediatesResult | null>((resolve) => {
        pendingAltRef.current.set(reqId, resolve);
        worker.postMessage({
          type: "GET_ALT_INTERMEDIATES",
          requestId: reqId,
          payload: request,
        });
      });
    },
    [],
  );

  const cancel = useCallback(() => {
    const curr = reqSeqRef.current;
    reqSeqRef.current = curr + 1;
    workerRef.current?.postMessage({ type: "CANCEL", requestId: curr });
    setDiagnostic((prev) => ({
      ...prev,
      status: "idle",
      phase: "idle",
      progressPercent: 0,
    }));
  }, []);

  const clearResult = useCallback(() => {
    const curr = reqSeqRef.current;
    reqSeqRef.current = curr + 1;
    lastRequestRef.current = null;
    workerRef.current?.postMessage({ type: "CANCEL", requestId: curr });
    setResult(null);
    setDiagnostic((prev) => ({
      ...prev,
      status: "idle",
      phase: "idle",
      progressPercent: 0,
      unreachable: [],
      error: undefined,
    }));
  }, []);

  const retryInit = useCallback(() => {
    if (ready && lastRequestRef.current) {
      solve(lastRequestRef.current);
      return;
    }
    setInitTick((n) => n + 1);
  }, [ready, solve]);

  return {
    ready,
    species,
    passiveSkills,
    manifest,
    result,
    ancestorResult,
    ancestorLoading,
    targetRoutesResult,
    targetRoutesLoading,
    diagnostic,
    solve,
    findAncestors,
    clearAncestors,
    getTargetRoutes,
    clearTargetRoutes,
    getAlternativeIntermediates,
    getDirectRecipes,
    cancel,
    clearResult,
    retryInit,
  };
}
