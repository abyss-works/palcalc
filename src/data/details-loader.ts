import { PalDetailsDatasetSchema, type PalDetailsDataset } from "./schema";

let cachedPromise: Promise<PalDetailsDataset> | null = null;

export function fetchPalDetails(baseUrl = ""): Promise<PalDetailsDataset> {
  if (!cachedPromise) {
    cachedPromise = fetch(`${baseUrl}/data/pal-details.json`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((json) => PalDetailsDatasetSchema.parse(json))
      .catch((err) => {
        cachedPromise = null;
        throw err;
      });
  }
  return cachedPromise;
}
