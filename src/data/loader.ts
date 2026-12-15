import {
  BreedingDatasetSchema,
  DatasetManifestSchema,
  type BreedingDataset,
  type DatasetManifest,
} from "./schema";

export function parseBreedingDataset(raw: unknown): BreedingDataset {
  return BreedingDatasetSchema.parse(raw);
}

export function parseDatasetManifest(raw: unknown): DatasetManifest {
  return DatasetManifestSchema.parse(raw);
}

export async function fetchPublishedDataset(
  baseUrl = "",
): Promise<{ dataset: BreedingDataset; manifest: DatasetManifest }> {
  const manifestRes = await fetch(`${baseUrl}/data/manifest.json`, {
    cache: "no-cache",
  });
  if (!manifestRes.ok) {
    throw new Error(
      `DATASET_MANIFEST_FETCH_FAILED: HTTP ${manifestRes.status}`,
    );
  }
  const manifest = parseDatasetManifest(await manifestRes.json());

  const dataRes = await fetch(`${baseUrl}${manifest.snapshotPath}`, {
    cache: "no-cache",
  });
  if (!dataRes.ok) {
    throw new Error(`DATASET_SNAPSHOT_FETCH_FAILED: HTTP ${dataRes.status}`);
  }
  const dataset = parseBreedingDataset(await dataRes.json());
  return { dataset, manifest };
}
