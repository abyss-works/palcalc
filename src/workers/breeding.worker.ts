/// <reference lib="webworker" />

import { fetchPublishedDataset } from "@/data/loader";
import {
  buildBreedingGraph,
  findAlternativeIntermediates,
  findCommonAncestors,
  findTargetRoutes,
  getDirectRecipesForPal,
  solveMultiTarget,
  type BreedingGraph,
} from "@/engine";
import type { WorkerRequest, WorkerResponse } from "./protocol";

let cachedGraph: BreedingGraph | null = null;
let latestRequestId = 0;
let latestAncestorRequestId = 0;
let latestTargetRoutesRequestId = 0;

function post(msg: WorkerResponse) {
  self.postMessage(msg);
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === "CANCEL") {
    if (msg.requestId >= latestRequestId) {
      latestRequestId = msg.requestId + 1;
    }
    return;
  }

  if (msg.type === "INIT") {
    try {
      const t0 = performance.now();
      const { dataset, manifest } = await fetchPublishedDataset(msg.baseUrl ?? "");
      cachedGraph = buildBreedingGraph(dataset);
      const graphBuildMs = Math.max(1, Math.round(performance.now() - t0));
      post({
        type: "INIT_READY",
        manifest,
        species: dataset.species,
        passiveSkills: dataset.passiveSkills,
        graphBuildMs,
        totalEdges: cachedGraph.totalEdges,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      post({
        type: "ERROR",
        error: {
          code: "WORKER_INIT_FAILED",
          message: `교배 데이터 로드 실패: ${detail}`,
          hint: "public/data/manifest.json 및 breeding-latest.json 상태를 확인한 뒤 다시 시도하세요.",
        },
      });
    }
    return;
  }

  if (msg.type === "GET_DIRECT_RECIPES") {
    if (!cachedGraph) return;
    const result = getDirectRecipesForPal(cachedGraph, msg.childId);
    post({ type: "DIRECT_RECIPES", requestId: msg.requestId, result });
    return;
  }

  if (msg.type === "GET_ALT_INTERMEDIATES") {
    if (!cachedGraph) return;
    const result = findAlternativeIntermediates(cachedGraph, msg.payload);
    post({ type: "ALT_INTERMEDIATES", requestId: msg.requestId, result });
    return;
  }

  if (msg.type === "GET_TARGET_ROUTES") {
    const reqId = msg.requestId;
    latestTargetRoutesRequestId = reqId;
    if (!cachedGraph) return;
    try {
      const result = findTargetRoutes(cachedGraph, msg.payload);
      if (latestTargetRoutesRequestId !== reqId) return;
      post({ type: "TARGET_ROUTES", requestId: reqId, result });
    } catch (err) {
      if (latestTargetRoutesRequestId !== reqId) return;
      const detail = err instanceof Error ? err.message : String(err);
      post({
        type: "ERROR",
        requestId: reqId,
        error: {
          code: "TARGET_ROUTES_FAILED",
          message: `개별 경로 탐색 오류: ${detail}`,
          hint: "최대 단계나 검색 조건을 조정한 뒤 다시 시도하세요.",
        },
      });
    }
    return;
  }

  if (msg.type === "FIND_ANCESTORS") {
    const reqId = msg.requestId;
    latestAncestorRequestId = reqId;
    if (!cachedGraph) {
      post({
        type: "ERROR",
        requestId: reqId,
        error: {
          code: "GRAPH_NOT_READY",
          message: "교배 그래프가 아직 초기화되지 않았습니다.",
          hint: "데이터 로딩이 완료된 뒤 다시 시도하세요.",
        },
      });
      return;
    }
    try {
      const result = findCommonAncestors(cachedGraph, msg.payload);
      if (latestAncestorRequestId !== reqId) return;
      post({ type: "ANCESTOR_RESULT", requestId: reqId, result });
    } catch (err) {
      if (latestAncestorRequestId !== reqId) return;
      const detail = err instanceof Error ? err.message : String(err);
      post({
        type: "ERROR",
        requestId: reqId,
        error: {
          code: "ANCESTOR_SOLVE_FAILED",
          message: `공통 조상 역탐색 오류: ${detail}`,
          hint: "목표 팰 수나 최대 단계를 조정한 뒤 다시 시도하세요.",
        },
      });
    }
    return;
  }

  if (msg.type === "SOLVE") {
    const reqId = msg.requestId;
    latestRequestId = reqId;

    if (!cachedGraph) {
      post({
        type: "ERROR",
        requestId: reqId,
        error: {
          code: "GRAPH_NOT_READY",
          message: "교배 그래프가 아직 초기화되지 않았습니다.",
          hint: "데이터 로딩이 완료된 뒤 다시 계산을 실행하세요.",
        },
      });
      return;
    }

    try {
      const result = solveMultiTarget(cachedGraph, msg.payload, (progress) => {
        if (latestRequestId !== reqId) return;
        post({ type: "PROGRESS", requestId: reqId, progress });
      });

      if (latestRequestId !== reqId) return;
      post({ type: "RESULT", requestId: reqId, result });
    } catch (err) {
      if (latestRequestId !== reqId) return;
      const detail = err instanceof Error ? err.message : String(err);
      post({
        type: "ERROR",
        requestId: reqId,
        error: {
          code: "ENGINE_SOLVE_FAILED",
          message: `교배 트리 계산 오류: ${detail}`,
          hint: "목적지 수나 최대 깊이를 줄인 뒤 다시 시도하세요.",
        },
      });
    }
  }
};
