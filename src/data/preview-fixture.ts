import type { PalElementId, UnreachableReasonCode } from "@/design-system/tokens";

export interface PreviewPal {
  id: string;
  dexNo: string;
  nameKo: string;
  nameEn: string;
  elements: readonly PalElementId[];
  combiRank: number;
  shortestDepth?: number;
  unreachableReason?: UnreachableReasonCode;
}

export interface PreviewBridgeHub {
  id: string;
  dexNo: string;
  nameKo: string;
  elements: readonly PalElementId[];
  coveredCount: number;
  totalReachable: number;
  depthFromOrigin: number;
  depthSumToTargets: number;
  savedSteps: number;
}

export interface PreviewEdge {
  id: string;
  fromName: string;
  toName: string;
  label: string;
  isSpecial: boolean;
  partners: readonly PreviewPal[];
}

export const PREVIEW_DATASET_META = {
  version: "시안 픽스처 v0.1",
  sourceKind: "ui-preview-fixture" as const,
  label: "UI 시안 픽스처 (엔진 미연결)",
  speciesCount: 287,
  specialCount: 34,
};

export const PREVIEW_ORIGIN: PreviewPal = {
  id: "jetragon",
  dexNo: "#111",
  nameKo: "제트래곤",
  nameEn: "Jetragon",
  elements: ["dragon"],
  combiRank: 90,
};

export const PREVIEW_TARGETS: readonly PreviewPal[] = [
  {
    id: "anubis",
    dexNo: "#100",
    nameKo: "아누비스",
    nameEn: "Anubis",
    elements: ["ground"],
    combiRank: 570,
    shortestDepth: 2,
  },
  {
    id: "blazamut",
    dexNo: "#096",
    nameKo: "마그마 카이저",
    nameEn: "Blazamut",
    elements: ["fire"],
    combiRank: 10,
    shortestDepth: 2,
  },
  {
    id: "jormuntide",
    dexNo: "#101",
    nameKo: "레비드라",
    nameEn: "Jormuntide",
    elements: ["water", "dragon"],
    combiRank: 310,
    shortestDepth: 2,
  },
  {
    id: "frostallion",
    dexNo: "#110",
    nameKo: "빙천마",
    nameEn: "Frostallion",
    elements: ["ice"],
    combiRank: 120,
    unreachableReason: "SELF_BREED_ONLY",
  },
];

export const PREVIEW_BRIDGE_HUBS: readonly PreviewBridgeHub[] = [
  {
    id: "jormuntide-ignis",
    dexNo: "#098",
    nameKo: "아그니드라",
    elements: ["fire", "dragon"],
    coveredCount: 3,
    totalReachable: 3,
    depthFromOrigin: 1,
    depthSumToTargets: 3,
    savedSteps: 2,
  },
  {
    id: "lyleen",
    dexNo: "#095",
    nameKo: "릴린",
    elements: ["grass"],
    coveredCount: 2,
    totalReachable: 3,
    depthFromOrigin: 1,
    depthSumToTargets: 2,
    savedSteps: 1,
  },
  {
    id: "relaxaurus",
    dexNo: "#085",
    nameKo: "릴렉사우루스",
    elements: ["water", "dragon"],
    coveredCount: 2,
    totalReachable: 3,
    depthFromOrigin: 1,
    depthSumToTargets: 3,
    savedSteps: 0,
  },
];

export const PREVIEW_EDGES: readonly PreviewEdge[] = [
  {
    id: "origin-to-bridge",
    fromName: "제트래곤",
    toName: "아그니드라",
    label: "+ 파트너 12종",
    isSpecial: false,
    partners: [
      { id: "dinossom", dexNo: "#064", nameKo: "다이노썸", nameEn: "Dinossom", elements: ["grass", "dragon"], combiRank: 820 },
      { id: "elphidran", dexNo: "#080", nameKo: "실피아", nameEn: "Elphidran", elements: ["dragon"], combiRank: 540 },
      { id: "pyrin", dexNo: "#058", nameKo: "파이린", nameEn: "Pyrin", elements: ["fire"], combiRank: 360 },
      { id: "penking", dexNo: "#071", nameKo: "펭킹", nameEn: "Penking", elements: ["water", "ice"], combiRank: 520 },
    ],
  },
  {
    id: "bridge-to-b1",
    fromName: "아그니드라",
    toName: "아누비스",
    label: "+ 파트너 9종",
    isSpecial: false,
    partners: [
      { id: "celaray", dexNo: "#025", nameKo: "질풍수리", nameEn: "Celaray", elements: ["water"], combiRank: 870 },
      { id: "chillet", dexNo: "#055", nameKo: "베비뇽", nameEn: "Chillet", elements: ["ice", "dragon"], combiRank: 800 },
      { id: "melpaca", dexNo: "#036", nameKo: "멜파카", nameEn: "Melpaca", elements: ["neutral"], combiRank: 890 },
      { id: "caprity", dexNo: "#035", nameKo: "베리고트", nameEn: "Caprity", elements: ["grass"], combiRank: 930 },
    ],
  },
  {
    id: "bridge-to-b2",
    fromName: "아그니드라",
    toName: "마그마 카이저",
    label: "+ 파트너 6종",
    isSpecial: false,
    partners: [
      { id: "suzaku", dexNo: "#102", nameKo: "주작", nameEn: "Suzaku", elements: ["fire"], combiRank: 50 },
      { id: "shadowbeak", dexNo: "#107", nameKo: "제노그리프", nameEn: "Shadowbeak", elements: ["dark"], combiRank: 60 },
      { id: "orserk", dexNo: "#106", nameKo: "전룡맨", nameEn: "Orserk", elements: ["electric", "dragon"], combiRank: 140 },
      { id: "astegon", dexNo: "#098B", nameKo: "마그피스", nameEn: "Astegon", elements: ["dragon", "dark"], combiRank: 150 },
    ],
  },
  {
    id: "bridge-to-b3",
    fromName: "아그니드라",
    toName: "레비드라",
    label: "특수 교배 1종",
    isSpecial: true,
    partners: [
      { id: "jormuntide-ref", dexNo: "#101", nameKo: "레비드라 (동종 조합)", nameEn: "Jormuntide", elements: ["water", "dragon"], combiRank: 310 },
    ],
  },
];

export const DEFAULT_EXCLUDED_CHIPS = [
  "레이드 보스 제외",
  "전설 파트너 제외",
] as const;
