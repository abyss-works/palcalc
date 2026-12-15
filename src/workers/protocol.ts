import type { DatasetManifest, PalSpecies, PassiveSkill } from "@/data/schema";
import type {
  AlternativeIntermediatesRequest,
  AlternativeIntermediatesResult,
  CommonAncestorRequest,
  CommonAncestorResult,
  DirectRecipeResult,
  EngineProgress,
  MultiTargetRequest,
  MultiTargetResult,
  TargetRoutesRequest,
  TargetRoutesResult,
} from "@/engine";

export type WorkerRequest =
  | { type: "INIT"; baseUrl?: string }
  | { type: "SOLVE"; requestId: number; payload: MultiTargetRequest }
  | {
      type: "FIND_ANCESTORS";
      requestId: number;
      payload: CommonAncestorRequest;
    }
  | {
      type: "GET_TARGET_ROUTES";
      requestId: number;
      payload: TargetRoutesRequest;
    }
  | {
      type: "GET_ALT_INTERMEDIATES";
      requestId: number;
      payload: AlternativeIntermediatesRequest;
    }
  | { type: "GET_DIRECT_RECIPES"; requestId: number; childId: string }
  | { type: "CANCEL"; requestId: number };

export interface WorkerErrorPayload {
  code: string;
  message: string;
  hint: string;
}

export type WorkerResponse =
  | {
      type: "INIT_READY";
      manifest: DatasetManifest;
      species: readonly PalSpecies[];
      passiveSkills: readonly PassiveSkill[];
      graphBuildMs: number;
      totalEdges: number;
    }
  | {
      type: "PROGRESS";
      requestId: number;
      progress: EngineProgress;
    }
  | {
      type: "RESULT";
      requestId: number;
      result: MultiTargetResult;
    }
  | {
      type: "ANCESTOR_RESULT";
      requestId: number;
      result: CommonAncestorResult;
    }
  | {
      type: "TARGET_ROUTES";
      requestId: number;
      result: TargetRoutesResult;
    }
  | {
      type: "ALT_INTERMEDIATES";
      requestId: number;
      result: AlternativeIntermediatesResult;
    }
  | {
      type: "DIRECT_RECIPES";
      requestId: number;
      result: DirectRecipeResult;
    }
  | {
      type: "ERROR";
      requestId?: number;
      error: WorkerErrorPayload;
    };
