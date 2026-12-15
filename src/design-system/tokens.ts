export type PalElementId =
  | "neutral"
  | "fire"
  | "water"
  | "grass"
  | "electric"
  | "ice"
  | "ground"
  | "dark"
  | "dragon";

export interface PalElementMeta {
  id: PalElementId;
  labelKo: string;
  labelEn: string;
  fgVar: string;
  bgVar: string;
  borderVar: string;
  fgHex: string;
}

export const PAL_ELEMENTS: readonly PalElementMeta[] = [
  {
    id: "neutral",
    labelKo: "무속성",
    labelEn: "Neutral",
    fgVar: "--el-neutral-fg",
    bgVar: "--el-neutral-bg",
    borderVar: "--el-neutral-border",
    fgHex: "#CBD5E1",
  },
  {
    id: "fire",
    labelKo: "화염",
    labelEn: "Fire",
    fgVar: "--el-fire-fg",
    bgVar: "--el-fire-bg",
    borderVar: "--el-fire-border",
    fgHex: "#FB923C",
  },
  {
    id: "water",
    labelKo: "물",
    labelEn: "Water",
    fgVar: "--el-water-fg",
    bgVar: "--el-water-bg",
    borderVar: "--el-water-border",
    fgHex: "#38BDF8",
  },
  {
    id: "grass",
    labelKo: "풀",
    labelEn: "Grass",
    fgVar: "--el-grass-fg",
    bgVar: "--el-grass-bg",
    borderVar: "--el-grass-border",
    fgHex: "#4ADE80",
  },
  {
    id: "electric",
    labelKo: "번개",
    labelEn: "Electric",
    fgVar: "--el-electric-fg",
    bgVar: "--el-electric-bg",
    borderVar: "--el-electric-border",
    fgHex: "#FACC15",
  },
  {
    id: "ice",
    labelKo: "얼음",
    labelEn: "Ice",
    fgVar: "--el-ice-fg",
    bgVar: "--el-ice-bg",
    borderVar: "--el-ice-border",
    fgHex: "#67E8F9",
  },
  {
    id: "ground",
    labelKo: "땅",
    labelEn: "Ground",
    fgVar: "--el-ground-fg",
    bgVar: "--el-ground-bg",
    borderVar: "--el-ground-border",
    fgHex: "#D99B52",
  },
  {
    id: "dark",
    labelKo: "어둠",
    labelEn: "Dark",
    fgVar: "--el-dark-fg",
    bgVar: "--el-dark-bg",
    borderVar: "--el-dark-border",
    fgHex: "#C084FC",
  },
  {
    id: "dragon",
    labelKo: "용",
    labelEn: "Dragon",
    fgVar: "--el-dragon-fg",
    bgVar: "--el-dragon-bg",
    borderVar: "--el-dragon-border",
    fgHex: "#A78BFA",
  },
] as const;

export const PAL_ELEMENT_MAP: Record<PalElementId, PalElementMeta> =
  PAL_ELEMENTS.reduce(
    (acc, el) => {
      acc[el.id] = el;
      return acc;
    },
    {} as Record<PalElementId, PalElementMeta>,
  );

export type DiagnosticStatusId = "idle" | "running" | "ready" | "degraded" | "error";

export type EnginePhaseId =
  | "idle"
  | "filtering"
  | "shortest-path"
  | "steiner-dp"
  | "ready"
  | "error";

export interface DiagnosticStatusMeta {
  id: DiagnosticStatusId;
  labelKo: string;
  lampTone: "ok" | "running" | "warn" | "error";
  cssVars: {
    solid: string;
    bg: string;
    ink: string;
    border: string;
  };
}

export const DIAGNOSTIC_STATUSES: readonly DiagnosticStatusMeta[] = [
  {
    id: "idle",
    labelKo: "대기",
    lampTone: "ok",
    cssVars: {
      solid: "--status-ok",
      bg: "--status-ok-bg",
      ink: "--status-ok-ink",
      border: "--status-ok-border",
    },
  },
  {
    id: "running",
    labelKo: "탐색 중",
    lampTone: "running",
    cssVars: {
      solid: "--status-running",
      bg: "--status-running-bg",
      ink: "--status-running-ink",
      border: "--status-running-border",
    },
  },
  {
    id: "ready",
    labelKo: "완료",
    lampTone: "ok",
    cssVars: {
      solid: "--status-ok",
      bg: "--status-ok-bg",
      ink: "--status-ok-ink",
      border: "--status-ok-border",
    },
  },
  {
    id: "degraded",
    labelKo: "부분 도달",
    lampTone: "warn",
    cssVars: {
      solid: "--status-warn",
      bg: "--status-warn-bg",
      ink: "--status-warn-ink",
      border: "--status-warn-border",
    },
  },
  {
    id: "error",
    labelKo: "오류",
    lampTone: "error",
    cssVars: {
      solid: "--status-error",
      bg: "--status-error-bg",
      ink: "--status-error-ink",
      border: "--status-error-border",
    },
  },
] as const;

export type UnreachableReasonCode =
  | "SELF_BREED_ONLY"
  | "FILTERED_OUT"
  | "DEPTH_EXCEEDED";

export interface UnreachableReasonMeta {
  code: UnreachableReasonCode;
  labelKo: string;
  summaryKo: string;
  recoveryHintKo: string;
}

export const UNREACHABLE_REASONS: Record<UnreachableReasonCode, UnreachableReasonMeta> = {
  SELF_BREED_ONLY: {
    code: "SELF_BREED_ONLY",
    labelKo: "자기 교배 전용",
    summaryKo: "동일 종 교배(X + X)로만 부화하는 종이라 다른 출발 팰에서 패시브를 전달할 수 없습니다.",
    recoveryHintKo: "목적지 목록에서 제외하거나 해당 종을 직접 출발 팰로 지정하세요.",
  },
  FILTERED_OUT: {
    code: "FILTERED_OUT",
    labelKo: "필터로 경로 단절",
    summaryKo: "전체 도감에서는 도달 가능하지만 현재 제외 팰 또는 보유 파트너 제한으로 경로가 끊겼습니다.",
    recoveryHintKo: "좌측 제외 필터를 일부 해제하거나 파트너 풀을 전체 도감으로 넓혀 보세요.",
  },
  DEPTH_EXCEEDED: {
    code: "DEPTH_EXCEEDED",
    labelKo: "최대 깊이 초과",
    summaryKo: "현재 설정한 최대 깊이 상한 안에서는 유효한 교배 경로를 찾지 못했습니다.",
    recoveryHintKo: "탐색 깊이 여유를 +1 이상으로 늘리거나 최대 깊이를 확장하세요.",
  },
};

export interface SurfaceTokenMeta {
  name: string;
  cssVar: string;
  hex: string;
  roleKo: string;
}

export const SURFACE_TOKENS: readonly SurfaceTokenMeta[] = [
  { name: "Canvas", cssVar: "--surface-canvas", hex: "#0B101C", roleKo: "최하단 배경 및 DAG 캔버스 바탕" },
  { name: "Rail", cssVar: "--surface-rail", hex: "#111829", roleKo: "상단 진단 바 및 좌측 입력 레일" },
  { name: "Panel", cssVar: "--surface-panel", hex: "#162033", roleKo: "표·세부 정보·컨트롤 영역" },
  { name: "Raised", cssVar: "--surface-raised", hex: "#1D2940", roleKo: "호버 상태·활성 탭·팝오버 표면" },
  { name: "Bridge", cssVar: "--surface-bridge", hex: "#232333", roleKo: "공통 중간 다리(Steiner 허브) 강조 표면" },
  { name: "Input", cssVar: "--surface-input", hex: "#0D1422", roleKo: "검색 입력창 및 팰 슬롯 내부 바탕" },
] as const;

export const ACCENT_TOKENS: readonly SurfaceTokenMeta[] = [
  { name: "Pal-Sphere Amber", cssVar: "--accent-bridge", hex: "#F59E0B", roleKo: "기본 실행 버튼, 공통 다리 허브, 절감 단계 KPI (화면 10% 이하)" },
  { name: "Pal-Cyan Signal", cssVar: "--accent-signal", hex: "#38BDF8", roleKo: "활성 선택 테두리, 포커스 링, 선택 간선·필터" },
  { name: "Status Ready", cssVar: "--status-ok", hex: "#10B981", roleKo: "워커 준비·도달 가능 상태" },
  { name: "Status Warn", cssVar: "--status-warn", hex: "#F59E0B", roleKo: "부분 도달·근사해 전환·잘림 알림" },
  { name: "Status Error", cssVar: "--status-error", hex: "#F43F5E", roleKo: "도달 불가·워커 오류·복구 필요" },
] as const;
