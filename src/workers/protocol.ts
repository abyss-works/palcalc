import type { DatasetManifest, PalSpecies, PassiveSkill } from "@/data/schema";
import type {
  EngineProgress,
  MultiTargetRequest,
  MultiTargetResult,
} from "@/engine";

export type WorkerRequest =
  | { type: "INIT"; baseUrl?: string }
  | { type: "SOLVE"; requestId: number; payload: MultiTargetRequest }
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
      type: "ERROR";
      requestId?: number;
      error: WorkerErrorPayload;
    };
