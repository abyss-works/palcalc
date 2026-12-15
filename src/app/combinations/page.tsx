import type { Metadata } from "next";
import {
  SpecialCombinationsView,
  type CombinationPalSummary,
} from "@/components/site/special-combinations-view";
import { getPublishedDataset } from "@/server/published-dataset";

export const metadata: Metadata = {
  title: "특수 교배표",
  description:
    "일반 교배력 공식을 덮어쓰는 팰월드 고유 특수 교배 조합과 동종 교배 전용 팰 목록을 한눈에 확인할 수 있습니다.",
};

export default function CombinationsPage() {
  const dataset = getPublishedDataset();

  const selfBreedOnlyIds = dataset.species
    .filter((sp) => sp.selfBreedOnly)
    .sort((a, b) => a.dexNumber - b.dexNumber || a.dexNo.localeCompare(b.dexNo))
    .map((sp) => sp.id);

  const speciesMap: Record<string, CombinationPalSummary> = {};
  for (const sp of dataset.species) {
    speciesMap[sp.id] = {
      id: sp.id,
      dexNo: sp.dexNo,
      dexNumber: sp.dexNumber,
      nameKo: sp.nameKo,
      nameEn: sp.nameEn,
      elements: sp.elements,
      combiRank: sp.combiRank,
      iconUrl: sp.iconUrl,
    };
  }

  return (
    <SpecialCombinationsView
      specialCombinations={dataset.specialCombinations}
      selfBreedOnlyIds={selfBreedOnlyIds}
      speciesMap={speciesMap}
    />
  );
}
