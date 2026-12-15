import type { Metadata } from "next";
import { PaldexDirectory } from "@/components/site/paldex-directory";
import { getPublishedDataset } from "@/server/published-dataset";

export const metadata: Metadata = {
  title: "팰 도감",
  description:
    "팰월드 전체 팰의 속성, 작업 적성, 교배력, 포획 서식지와 교배 조합을 검색하고 확인할 수 있는 팰 도감입니다.",
};

export default function PalsPage() {
  const dataset = getPublishedDataset();
  return <PaldexDirectory species={dataset.species} />;
}
