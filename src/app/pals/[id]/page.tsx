import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  PalDetailPageClient,
  type PalSummary,
} from "@/components/site/pal-detail-page-client";
import type { PassiveSkill } from "@/data/schema";
import { getDirectChildRecipesFromPal, getDirectRecipesForPal } from "@/engine";
import {
  getPublishedDataset,
  getPublishedDetails,
  getPublishedGraph,
} from "@/server/published-dataset";

interface PalDetailRouteProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: PalDetailRouteProps): Promise<Metadata> {
  const { id } = await params;
  const dataset = getPublishedDataset();
  const pal = dataset.species.find((sp) => sp.id === id);
  if (!pal) {
    return {
      title: "팰을 찾을 수 없습니다",
    };
  }
  return {
    title: `${pal.nameKo} (${pal.dexNo})`,
    description: `${pal.nameKo}의 작업 적성, 식사량, 기본 능력치, 포획 서식지 지도와 교배 조합을 확인하세요.`,
  };
}

export default async function PalDetailPage({ params }: PalDetailRouteProps) {
  const { id } = await params;
  const dataset = getPublishedDataset();
  const pal = dataset.species.find((sp) => sp.id === id);
  if (!pal) {
    notFound();
  }

  const graph = getPublishedGraph();
  const detailsDataset = getPublishedDetails();
  const detail = detailsDataset.details[pal.id] ?? null;

  const passiveById = new Map(dataset.passiveSkills.map((p) => [p.id, p]));
  const innatePassives = pal.innatePassiveIds
    .map((pid) => passiveById.get(pid))
    .filter((p): p is PassiveSkill => Boolean(p));

  const incoming = getDirectRecipesForPal(graph, pal.id);
  const outgoing = getDirectChildRecipesFromPal(graph, pal.id);

  const neededIds = new Set<string>([pal.id]);
  for (const pair of incoming.pairs) {
    neededIds.add(pair.parentA);
    neededIds.add(pair.parentB);
  }
  for (const rec of outgoing) {
    neededIds.add(rec.partnerId);
    neededIds.add(rec.childId);
  }

  const speciesMap: Record<string, PalSummary> = {};
  for (const sp of dataset.species) {
    if (neededIds.has(sp.id)) {
      speciesMap[sp.id] = {
        id: sp.id,
        dexNo: sp.dexNo,
        nameKo: sp.nameKo,
        nameEn: sp.nameEn,
        elements: sp.elements,
        iconUrl: sp.iconUrl,
      };
    }
  }

  return (
    <PalDetailPageClient
      pal={pal}
      detail={detail}
      hasTreeMap={detailsDataset.hasTreeMap}
      innatePassives={innatePassives}
      incomingPairs={incoming.pairs}
      outgoingRecipes={outgoing}
      speciesMap={speciesMap}
    />
  );
}
