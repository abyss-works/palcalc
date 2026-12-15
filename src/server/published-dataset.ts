import "server-only";
import fs from "node:fs";
import path from "node:path";
import {
  BreedingDatasetSchema,
  DatasetManifestSchema,
  PalDetailsDatasetSchema,
  type BreedingDataset,
  type DatasetManifest,
  type PalDetailsDataset,
} from "@/data/schema";
import { buildBreedingGraph, type BreedingGraph } from "@/engine";

let cachedManifest: DatasetManifest | null = null;
let cachedDataset: BreedingDataset | null = null;
let cachedDetails: PalDetailsDataset | null = null;
let cachedGraph: BreedingGraph | null = null;

function dataFilePath(filename: string): string {
  return path.join(process.cwd(), "public", "data", filename);
}

export function getPublishedManifest(): DatasetManifest {
  if (!cachedManifest) {
    const raw = fs.readFileSync(dataFilePath("manifest.json"), "utf8");
    cachedManifest = DatasetManifestSchema.parse(JSON.parse(raw));
  }
  return cachedManifest;
}

export function getPublishedDataset(): BreedingDataset {
  if (!cachedDataset) {
    const manifest = getPublishedManifest();
    const filename = path.basename(manifest.snapshotPath);
    const raw = fs.readFileSync(dataFilePath(filename), "utf8");
    cachedDataset = BreedingDatasetSchema.parse(JSON.parse(raw));
  }
  return cachedDataset;
}

export function getPublishedDetails(): PalDetailsDataset {
  if (!cachedDetails) {
    const raw = fs.readFileSync(dataFilePath("pal-details.json"), "utf8");
    cachedDetails = PalDetailsDatasetSchema.parse(JSON.parse(raw));
  }
  return cachedDetails;
}

export function getPublishedGraph(): BreedingGraph {
  if (!cachedGraph) {
    cachedGraph = buildBreedingGraph(getPublishedDataset());
  }
  return cachedGraph;
}
