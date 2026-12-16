import type { Metadata } from "next";
import {
  PaldexDirectory,
  type PaldexItem,
} from "@/components/site/paldex-directory";
import type { WorkSuitabilityId } from "@/data/schema";
import { getPublishedDataset } from "@/server/published-dataset";

export const metadata: Metadata = {
  title: "팰 도감",
  description:
    "팰월드 전체 팰의 속성, 작업 적성, 교배력, 포획 서식지와 교배 조합을 검색하고 확인할 수 있는 팰 도감입니다.",
};

export default function PalsPage() {
  const dataset = getPublishedDataset();
  const items: PaldexItem[] = dataset.species.map((sp) => {
    const works: [WorkSuitabilityId, number][] = [];
    for (const [k, v] of Object.entries(sp.workSuitabilities)) {
      if (v > 0) works.push([k as WorkSuitabilityId, v]);
    }
    const defaultIcon = `/assets/pals/${sp.id}.webp`;
    const item: PaldexItem = {
      id: sp.id,
      dexNo: sp.dexNo,
      dexNumber: sp.dexNumber,
      nameKo: sp.nameKo,
      nameEn: sp.nameEn,
      elements: sp.elements,
      combiRank: sp.combiRank,
      foodAmount: sp.foodAmount,
      nocturnal: sp.nocturnal,
      selfBreedOnly: sp.selfBreedOnly,
      works,
    };
    if (sp.iconUrl && sp.iconUrl !== defaultIcon) {
      item.iconUrl = sp.iconUrl;
    }
    return item;
  });
  return <PaldexDirectory items={items} />;
}
