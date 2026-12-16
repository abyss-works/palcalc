import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  PalDetailPageClient,
  type CompactPalTuple,
  type CompactRecipeTuple,
} from "@/components/site/pal-detail-page-client";
import type { GenderRule, PassiveSkill } from "@/data/schema";
import { getDirectChildRecipesFromPal, getDirectRecipesForPal } from "@/engine";
import {
  getPublishedDataset,
  getPublishedDetails,
  getPublishedGraph,
} from "@/server/published-dataset";

export const dynamicParams = false;

export function generateStaticParams() {
  const dataset = getPublishedDataset();
  return dataset.species.map((sp) => ({ id: sp.id }));
}

function encodeRecipeFlags(isSpecial: boolean, genderRule: GenderRule): number {
  let flags = isSpecial ? 1 : 0;
  if (genderRule === "PARENT_A_MALE_PARENT_B_FEMALE") flags |= 2;
  else if (genderRule === "PARENT_A_FEMALE_PARENT_B_MALE") flags |= 4;
  return flags;
}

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

  const speciesTable: CompactPalTuple[] = [];
  const indexById = new Map<string, number>();
  for (const sp of dataset.species) {
    if (!neededIds.has(sp.id)) continue;
    indexById.set(sp.id, speciesTable.length);
    const defaultIcon = `/assets/pals/${sp.id}.webp`;
    if (sp.iconUrl && sp.iconUrl !== defaultIcon) {
      speciesTable.push([
        sp.id,
        sp.dexNo,
        sp.nameKo,
        sp.nameEn,
        sp.elements,
        sp.iconUrl,
      ]);
    } else {
      speciesTable.push([sp.id, sp.dexNo, sp.nameKo, sp.nameEn, sp.elements]);
    }
  }

  const incomingCompact: CompactRecipeTuple[] = [];
  for (const pair of incoming.pairs) {
    const aIdx = indexById.get(pair.parentA);
    const bIdx = indexById.get(pair.parentB);
    if (aIdx === undefined || bIdx === undefined) continue;
    const flags = encodeRecipeFlags(pair.isSpecial, pair.genderRule);
    incomingCompact.push(flags === 0 ? [aIdx, bIdx] : [aIdx, bIdx, flags]);
  }

  const outgoingCompact: CompactRecipeTuple[] = [];
  for (const rec of outgoing) {
    const pIdx = indexById.get(rec.partnerId);
    const cIdx = indexById.get(rec.childId);
    if (pIdx === undefined || cIdx === undefined) continue;
    const flags = encodeRecipeFlags(rec.isSpecial, rec.genderRule);
    outgoingCompact.push(flags === 0 ? [pIdx, cIdx] : [pIdx, cIdx, flags]);
  }

  return (
    <PalDetailPageClient
      pal={pal}
      detail={detail}
      hasTreeMap={detailsDataset.hasTreeMap}
      innatePassives={innatePassives}
      speciesTable={speciesTable}
      incomingCompact={incomingCompact}
      outgoingCompact={outgoingCompact}
    />
  );
}
