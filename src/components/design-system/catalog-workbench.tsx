"use client";

import { useState } from "react";
import {
  AccordionSection,
  Button,
  DataTable,
  DiagnosticBar,
  ElementBadge,
  FilterChip,
  LineageEdgeButton,
  LineageNode,
  MetricChip,
  PalAvatar,
  PalToken,
  RefreshIcon,
  SearchInput,
  SegmentedControl,
  StatusLamp,
  Tabs,
  type DataTableColumn,
  type DiagnosticState,
} from "@/components/ui";
import {
  ACCENT_TOKENS,
  PAL_ELEMENTS,
  SURFACE_TOKENS,
} from "@/design-system/tokens";
import { PREVIEW_BRIDGE_HUBS, type PreviewBridgeHub } from "@/data/preview-fixture";

type DiagPreset = "idle" | "running" | "ready" | "degraded" | "error";
type TableDemoMode = "populated" | "loading" | "empty" | "error";

const DIAG_PRESETS: Record<DiagPreset, DiagnosticState> = {
  idle: {
    status: "idle",
    phase: "idle",
    progressPercent: 0,
    elapsedMs: null,
    datasetLabel: "UI 시안 픽스처 (엔진 미연결)",
    datasetIsSynthetic: true,
    solverLabel: "대기 중",
    exploredEdges: 0,
    unreachable: [],
  },
  running: {
    status: "running",
    phase: "steiner-dp",
    progressPercent: 64,
    elapsedMs: 12,
    datasetLabel: "UI 시안 픽스처 (엔진 미연결)",
    datasetIsSynthetic: true,
    solverLabel: "Steiner DP 실행 중",
    exploredEdges: 980,
    unreachable: [],
  },
  ready: {
    status: "ready",
    phase: "ready",
    progressPercent: 100,
    elapsedMs: 18,
    datasetLabel: "도감 데이터 v1.0 (287종)",
    datasetIsSynthetic: false,
    solverLabel: "정확해 (Steiner DP)",
    exploredEdges: 1420,
    unreachable: [],
  },
  degraded: {
    status: "degraded",
    phase: "ready",
    progressPercent: 100,
    elapsedMs: 21,
    datasetLabel: "UI 시안 픽스처 (엔진 미연결)",
    datasetIsSynthetic: true,
    solverLabel: "정확해 (Steiner DP)",
    exploredEdges: 1420,
    unreachable: [
      { dexNo: "#110", nameKo: "빙천마", reason: "SELF_BREED_ONLY" },
      { dexNo: "#095", nameKo: "릴린", reason: "FILTERED_OUT" },
    ],
  },
  error: {
    status: "error",
    phase: "error",
    progressPercent: 40,
    elapsedMs: 3000,
    datasetLabel: "UI 시안 픽스처 (엔진 미연결)",
    datasetIsSynthetic: true,
    solverLabel: "워커 중단",
    exploredEdges: 412,
    unreachable: [],
    error: {
      code: "WORKER_TIMEOUT",
      message: "탐색 시간이 제한(3,000ms)을 초과했습니다.",
      hint: "최대 깊이를 줄이거나 목적지 수를 나눈 뒤 다시 시도하세요.",
    },
  },
};

export function CatalogWorkbench() {
  const [diagPreset, setDiagPreset] = useState<DiagPreset>("degraded");
  const [searchValue, setSearchValue] = useState("아누비스");
  const [slack, setSlack] = useState<"0" | "1" | "2">("1");
  const [activeTab, setActiveTab] = useState<"a" | "b" | "c">("a");
  const [tableMode, setTableMode] = useState<TableDemoMode>("populated");
  const [edgeSelected, setEdgeSelected] = useState(true);

  const tableColumns: readonly DataTableColumn<PreviewBridgeHub>[] = [
    {
      key: "pal",
      header: "중간 팰",
      render: (row) => (
        <span className="font-semibold">
          <span className="font-mono text-[11px] text-[var(--ink-muted)] mr-1.5">
            {row.dexNo}
          </span>
          {row.nameKo}
        </span>
      ),
    },
    {
      key: "cover",
      header: "커버",
      mono: true,
      align: "right",
      render: (row) => `${row.coveredCount}/${row.totalReachable}`,
    },
    {
      key: "saved",
      header: "절감",
      mono: true,
      align: "right",
      render: (row) =>
        row.savedSteps > 0 ? `-${row.savedSteps} 단계` : "0 단계",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <DiagnosticBar
        state={DIAG_PRESETS[diagPreset]}
        activeRoute="design-system"
        defaultExpanded
        onRetry={() => setDiagPreset("ready")}
        onCancel={() => setDiagPreset("idle")}
      />

      <main className="max-w-[1280px] w-full mx-auto px-5 py-7 flex flex-col gap-8">
        <section className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
          <div>
            <h1 className="text-[20px] font-bold tracking-[-0.02em] m-0">
              Paldeck Nocturne Atlas 디자인 시스템
            </h1>
            <p className="mt-1.5 text-[13px] text-[var(--ink-secondary)] max-w-[70ch]">
              포켓몬 도감·팰월드 팔덱 감성과 1인 사용자를 위한 무개발자도구 상태 가시성을 통합한
              토큰 및 컴포넌트 정본입니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-[var(--ink-muted)]">상단 진단 바 시뮬레이터:</span>
            <SegmentedControl
              ariaLabel="진단 바 상태 시뮬레이션"
              options={[
                { value: "idle", label: "대기" },
                { value: "running", label: "탐색 64%" },
                { value: "ready", label: "완료" },
                { value: "degraded", label: "부분도달" },
                { value: "error", label: "오류" },
              ]}
              value={diagPreset}
              onChange={setDiagPreset}
            />
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-[16px] font-bold m-0">표면 계층 및 액센트 토큰</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-[13px] font-bold text-[var(--ink-secondary)] m-0 pb-2 border-b border-[var(--border-subtle)]">
                Surface Layers (Midnight-Indigo Paldeck)
              </h3>
              <div className="divide-y divide-[var(--border-subtle)]">
                {SURFACE_TOKENS.map((t) => (
                  <div
                    key={t.cssVar}
                    className="flex items-center justify-between gap-3 py-2.5 px-1"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-[var(--radius-xs)] border border-[var(--border-strong)] shrink-0"
                        style={{ backgroundColor: `var(${t.cssVar})` }}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold">{t.name}</div>
                        <div className="text-[12px] text-[var(--ink-muted)] truncate">
                          {t.roleKo}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-[12px] text-[var(--ink-secondary)]">
                      {t.hex}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="text-[13px] font-bold text-[var(--ink-secondary)] m-0 pb-2 border-b border-[var(--border-subtle)]">
                Accents & Semantic Telemetry
              </h3>
              <div className="divide-y divide-[var(--border-subtle)]">
                {ACCENT_TOKENS.map((t) => (
                  <div
                    key={t.cssVar}
                    className="flex items-center justify-between gap-3 py-2.5 px-1"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-[var(--radius-xs)] border border-[var(--border-strong)] shrink-0"
                        style={{ backgroundColor: `var(${t.cssVar})` }}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold">{t.name}</div>
                        <div className="text-[12px] text-[var(--ink-muted)] truncate">
                          {t.roleKo}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-[12px] text-[var(--ink-secondary)]">
                      {t.hex}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-[16px] font-bold m-0">팰월드 9속성 배지 및 PalAvatar 폴백 시스템</h2>
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] p-4 flex flex-col gap-4">
            <div className="flex flex-wrap gap-2.5">
              {PAL_ELEMENTS.map((el) => (
                <ElementBadge key={el.id} element={el.id} size="md" showEnglish />
              ))}
            </div>
            <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-4">
              <span className="text-[12px] text-[var(--ink-muted)]">PalAvatar 크기 (sm 24 / md 32 / lg 40):</span>
              <PalAvatar nameKo="제트래곤" elements={["dragon"]} size="sm" />
              <PalAvatar nameKo="아그니드라" elements={["fire", "dragon"]} size="md" />
              <PalAvatar nameKo="레비드라" elements={["water", "dragon"]} size="lg" />
              <span className="text-[12px] text-[var(--ink-muted)]">
                실제 포트레이트 iconUrl 로드 시 프레임 없는 스프라이트 표시, 미적재 시 속성 엠블럼 자동 폴백
              </span>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-[16px] font-bold m-0">인터랙티브 컴포넌트 및 전체 상태</h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] p-4 flex flex-col gap-4">
              <h3 className="text-[13px] font-bold text-[var(--ink-secondary)] m-0">
                Buttons & Status Lamps
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" iconLeft={<RefreshIcon size={14} />}>
                  재계산 실행
                </Button>
                <Button variant="secondary">보조 동작</Button>
                <Button variant="ghost">고스트</Button>
                <Button variant="danger">워커 재시도</Button>
                <Button variant="primary" loading>
                  계산 중
                </Button>
                <Button variant="secondary" disabled>
                  비활성
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <StatusLamp status="ok" label="Worker 준비" metric="18ms" />
                <StatusLamp status="running" label="탐색 중" metric="64%" withIcon />
                <StatusLamp status="warn" label="부분 도달" metric="1건" />
                <StatusLamp status="error" label="워커 오류" metric="TIMEOUT" withIcon />
              </div>
            </div>

            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] p-4 flex flex-col gap-4">
              <h3 className="text-[13px] font-bold text-[var(--ink-secondary)] m-0">
                Inputs, Segmented Control & Chips
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SearchInput
                  label="팰 검색 (정상)"
                  value={searchValue}
                  onChange={setSearchValue}
                  hint="한국어·영어·도감번호 지원"
                />
                <SearchInput
                  label="팰 검색 (오류 상태)"
                  value="미존재팰"
                  onChange={() => {}}
                  error="일치하는 종을 찾을 수 없습니다. 도감번호(#100)로 다시 검색하세요."
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="w-60">
                  <SegmentedControl
                    ariaLabel="여유 깊이 데모"
                    options={[
                      { value: "0", label: "최단 +0" },
                      { value: "1", label: "여유 +1" },
                      { value: "2", label: "여유 +2" },
                    ]}
                    value={slack}
                    onChange={setSlack}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <FilterChip label="레이드 제외" active onRemove={() => {}} />
                  <FilterChip label="보유 팰 우선" />
                  <FilterChip label="잠금 필터" disabled />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="flex flex-col gap-3">
              <AccordionSection title="PalToken · 보더 없는 아이콘 우선 행 및 카드" countText="4종">
                <div className="flex flex-col gap-1.5">
                  <PalToken
                    dexNo="#111"
                    nameKo="제트래곤"
                    elements={["dragon"]}
                    combiRank={90}
                    roleVariant="origin"
                    density="card"
                    statusBadge={<MetricChip value="출발 A" tone="signal" />}
                  />
                  <PalToken
                    dexNo="#098"
                    nameKo="아그니드라"
                    elements={["fire", "dragon"]}
                    combiRank={315}
                    roleVariant="bridge"
                    density="card"
                    statusBadge={<MetricChip value="공통 다리 · -2" tone="bridge" />}
                  />
                  <PalToken
                    dexNo="#100"
                    nameKo="아누비스"
                    elements={["ground"]}
                    roleVariant="target"
                    density="row"
                    rightText="2단계"
                  />
                  <PalToken
                    dexNo="#110"
                    nameKo="빙천마"
                    elements={["ice"]}
                    metaText="자기 교배 전용"
                    roleVariant="unreachable"
                    density="row"
                    statusBadge={<MetricChip value="도달불가" tone="error" />}
                  />
                </div>
              </AccordionSection>
            </div>

            <div className="flex flex-col gap-3">
              <h3 className="text-[13px] font-bold text-[var(--ink-secondary)] m-0">
                LineageNode, Edge Tag & Tabs
              </h3>
              <Tabs
                ariaLabel="데모 탭"
                items={[
                  { id: "a", label: "총 교배 최소안", badge: "4" },
                  { id: "b", label: "개별 최단 보존안", badge: "5" },
                  { id: "c", label: "허브 랭킹", badge: "3" },
                ]}
                activeId={activeTab}
                onChange={setActiveTab}
              />
              <div className="dag-grid-bg p-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] flex flex-wrap items-center gap-3">
                <LineageNode
                  dexNo="#098"
                  nameKo="아그니드라"
                  elements={["fire", "dragon"]}
                  role="bridge"
                  depthLabel="D1"
                  savingsBadge="-2 단계"
                  subtitle="화염/용 · 3/3 타겟 공통 분기"
                />
                <LineageEdgeButton
                  label="+ 파트너 12종"
                  selected={edgeSelected}
                  onClick={() => setEdgeSelected((v) => !v)}
                />
                <LineageEdgeButton
                  label="특수 교배 1종"
                  isSpecial
                  onClick={() => {}}
                />
              </div>
            </div>
          </div>

          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-bold text-[var(--ink-primary)] m-0">
                DataTable 상태 검증 (정상 / 스켈레톤 로딩 / 빈 상태 / 오류 복구)
              </h3>
              <SegmentedControl
                ariaLabel="테이블 상태 전환"
                options={[
                  { value: "populated", label: "정상" },
                  { value: "loading", label: "로딩" },
                  { value: "empty", label: "빈 상태" },
                  { value: "error", label: "오류" },
                ]}
                value={tableMode}
                onChange={setTableMode}
              />
            </div>
            <DataTable
              caption="디자인 시스템 테이블 상태 데모"
              columns={tableColumns}
              rows={tableMode === "empty" ? [] : PREVIEW_BRIDGE_HUBS}
              rowKey={(r) => r.id}
              highlightedKey={PREVIEW_BRIDGE_HUBS[0].id}
              loading={tableMode === "loading"}
              errorMessage={
                tableMode === "error"
                  ? "워커 응답 파싱 중 오류가 발생했습니다(ERR_RESULT_SCHEMA)."
                  : undefined
              }
              onRetry={() => setTableMode("populated")}
              emptyAction={
                <Button size="sm" variant="secondary" onClick={() => setTableMode("populated")}>
                  샘플 데이터 복원
                </Button>
              }
            />
          </div>
        </section>
      </main>
    </div>
  );
}
