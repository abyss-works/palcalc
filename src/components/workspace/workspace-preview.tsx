"use client";

import { useEffect, useRef, useState } from "react";
import {
  AccordionSection,
  Button,
  ChevronIcon,
  DataTable,
  DiagnosticBar,
  FilterChip,
  GraphSkeleton,
  LineageEdgeButton,
  LineageNode,
  MetricChip,
  PalToken,
  RefreshIcon,
  SearchInput,
  SegmentedControl,
  Tabs,
  type DataTableColumn,
  type DiagnosticState,
  type SegmentedOption,
  type TabItem,
} from "@/components/ui";
import {
  DEFAULT_EXCLUDED_CHIPS,
  PREVIEW_BRIDGE_HUBS,
  PREVIEW_DATASET_META,
  PREVIEW_EDGES,
  PREVIEW_ORIGIN,
  PREVIEW_TARGETS,
  type PreviewBridgeHub,
} from "@/data/preview-fixture";

type DepthSlack = "0" | "1" | "2";
type PlanTab = "min-steps" | "preserve-shortest" | "hub-ranking" | "single-dag";

const DEPTH_OPTIONS: readonly SegmentedOption<DepthSlack>[] = [
  { value: "0", label: "최단 +0" },
  { value: "1", label: "여유 +1" },
  { value: "2", label: "여유 +2" },
];

const PLAN_TABS: readonly TabItem<PlanTab>[] = [
  { id: "min-steps", label: "총 교배 최소안", badge: "4단계" },
  { id: "preserve-shortest", label: "개별 최단 보존안", badge: "5단계" },
  { id: "hub-ranking", label: "공통 다리 허브", badge: "3건" },
  { id: "single-dag", label: "1:1 전체 경로", badge: "DAG" },
];

const READY_DIAGNOSTIC: DiagnosticState = {
  status: "degraded",
  phase: "ready",
  progressPercent: 100,
  elapsedMs: 18,
  datasetLabel: PREVIEW_DATASET_META.label,
  datasetIsSynthetic: true,
  solverLabel: "정확해 (Steiner DP · 시안)",
  exploredEdges: 1420,
  unreachable: [
    {
      dexNo: "#110",
      nameKo: "빙천마",
      reason: "SELF_BREED_ONLY",
    },
  ],
};

const TAB_META: Record<
  PlanTab,
  {
    title: string;
    kpis: readonly { label: string; value: string; tone: "neutral" | "bridge" | "signal" }[];
  }
> = {
  "min-steps": {
    title: "총 교배 최소 통합 트리 (Plan A · 아그니드라 공통 다리)",
    kpis: [
      { label: "개별 최단 합", value: "6단계", tone: "neutral" },
      { label: "통합 최적", value: "4단계 (-2)", tone: "bridge" },
      { label: "공통 다리", value: "1종 공유", tone: "signal" },
    ],
  },
  "preserve-shortest": {
    title: "개별 최단 보존안 (우회 0건 · 릴린 부분 공유 + 레비드라 직행)",
    kpis: [
      { label: "우회 타겟", value: "0건", tone: "neutral" },
      { label: "최단 보존", value: "5단계 (-1)", tone: "bridge" },
      { label: "공통 다리", value: "릴린 2/3", tone: "signal" },
    ],
  },
  "hub-ranking": {
    title: "공통 다리 허브 비교 (아그니드라 3/3 커버 · 최다 절감)",
    kpis: [
      { label: "검토 허브", value: "3종", tone: "neutral" },
      { label: "최대 절감", value: "-2단계", tone: "bridge" },
      { label: "1위 커버", value: "3 / 3 타겟", tone: "signal" },
    ],
  },
  "single-dag": {
    title: "1:1 다단계 전체 종 전이 DAG (제트래곤 → 아누비스)",
    kpis: [
      { label: "최단 깊이", value: "2단계", tone: "neutral" },
      { label: "여유 범위", value: "최대 3단계", tone: "signal" },
      { label: "분기 경로", value: "2갈래 표시", tone: "bridge" },
    ],
  },
};

export function WorkspacePreview() {
  const [searchQuery, setSearchQuery] = useState("");
  const [depthSlack, setDepthSlack] = useState<DepthSlack>("1");
  const [excludedFilters, setExcludedFilters] = useState<string[]>([
    ...DEFAULT_EXCLUDED_CHIPS,
  ]);
  const [activeTab, setActiveTab] = useState<PlanTab>("min-steps");
  const [selectedEdgeId, setSelectedEdgeId] = useState<string>(PREVIEW_EDGES[0].id);
  const [selectedHubId, setSelectedHubId] = useState<string>(PREVIEW_BRIDGE_HUBS[0].id);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [diagState, setDiagState] = useState<DiagnosticState>(READY_DIAGNOSTIC);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const handleRecalculate = () => {
    clearTimers();
    setDiagState({
      ...READY_DIAGNOSTIC,
      status: "running",
      phase: "filtering",
      progressPercent: 26,
      elapsedMs: 4,
      error: undefined,
    });

    const t1 = window.setTimeout(() => {
      setDiagState((prev) => ({
        ...prev,
        phase: "shortest-path",
        progressPercent: 62,
        elapsedMs: 11,
      }));
    }, 180);

    const t2 = window.setTimeout(() => {
      setDiagState((prev) => ({
        ...prev,
        phase: "steiner-dp",
        progressPercent: 88,
        elapsedMs: 15,
      }));
    }, 360);

    const t3 = window.setTimeout(() => {
      setDiagState({
        ...READY_DIAGNOSTIC,
        elapsedMs: 18,
      });
    }, 540);

    timersRef.current = [t1, t2, t3];
  };

  const handleCancel = () => {
    clearTimers();
    setDiagState({
      ...READY_DIAGNOSTIC,
      status: "idle",
      phase: "idle",
      progressPercent: 0,
      elapsedMs: null,
    });
  };

  const filteredTargets = PREVIEW_TARGETS.filter((pal) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      pal.nameKo.toLowerCase().includes(q) ||
      pal.nameEn.toLowerCase().includes(q) ||
      pal.dexNo.toLowerCase().includes(q)
    );
  });

  const selectedEdge =
    PREVIEW_EDGES.find((e) => e.id === selectedEdgeId) ?? PREVIEW_EDGES[0];

  const hubColumns: readonly DataTableColumn<PreviewBridgeHub>[] = [
    {
      key: "name",
      header: "중간 팰 M",
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
            {row.dexNo}
          </span>
          <span>{row.nameKo}</span>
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
      key: "am",
      header: "A→M",
      mono: true,
      align: "right",
      render: (row) => `${row.depthFromOrigin}`,
    },
    {
      key: "mb",
      header: "M→B",
      mono: true,
      align: "right",
      render: (row) => `${row.depthSumToTargets}`,
    },
    {
      key: "saved",
      header: "절감",
      mono: true,
      align: "right",
      render: (row) =>
        row.savedSteps > 0 ? (
          <span className="font-bold text-[var(--accent-bridge-hover)]">
            -{row.savedSteps}
          </span>
        ) : (
          <span className="text-[var(--ink-muted)]">0</span>
        ),
    },
  ];

  const isRunning = diagState.status === "running";
  const currentTabMeta = TAB_META[activeTab];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <DiagnosticBar
        state={diagState}
        activeRoute="workspace"
        onRetry={handleRecalculate}
        onCancel={handleCancel}
      />

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[336px_minmax(0,1fr)]">
        <aside
          aria-label="교배 입력 및 제약 조건"
          className="bg-[var(--surface-rail)] border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] p-3 lg:p-4 flex flex-col gap-3 lg:gap-5"
        >
          {/* Compact mobile header toggle keeps workspace above fold on 390px */}
          <div className="flex lg:hidden items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={mobileRailOpen}
              onClick={() => setMobileRailOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--ink-primary)] py-1 cursor-pointer"
            >
              <ChevronIcon size={14} direction={mobileRailOpen ? "up" : "down"} />
              <span>제트래곤 → 목적지 4종</span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                여유 +{depthSlack}
              </span>
            </button>
            <span className="text-[11px] font-semibold text-[var(--accent-signal)]">
              {mobileRailOpen ? "접기" : "입력 편집"}
            </span>
          </div>

          <div
            className={`${mobileRailOpen ? "flex" : "hidden"} lg:flex flex-col gap-4 lg:gap-5`}
          >
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-bold text-[var(--ink-primary)] m-0">
                  출발 팰 (패시브 보유)
                </h2>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  1종 고정
                </span>
              </div>
              <PalToken
                dexNo={PREVIEW_ORIGIN.dexNo}
                nameKo={PREVIEW_ORIGIN.nameKo}
                elements={PREVIEW_ORIGIN.elements}
                combiRank={PREVIEW_ORIGIN.combiRank}
                roleVariant="origin"
                density="card"
                statusBadge={<MetricChip value="출발 A" tone="signal" />}
              />
            </section>

            <AccordionSection
              title="목적지 팰 집합"
              countText="3/4"
              actionLabel={searchQuery ? "검색 초기화" : undefined}
              onAction={searchQuery ? () => setSearchQuery("") : undefined}
            >
              <div className="flex flex-col gap-2">
                <SearchInput
                  label="목적지 팰 필터"
                  hideLabel
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="목적지 검색 (#100, 아누비스, Anubis)"
                />

                <div className="flex flex-col gap-0.5">
                  {filteredTargets.length === 0 ? (
                    <p className="text-[12px] text-[var(--ink-muted)] py-3 text-center rounded-[var(--radius-sm)] bg-[var(--surface-input)]">
                      일치하는 목적지 팰이 없습니다.
                    </p>
                  ) : (
                    filteredTargets.map((pal) => {
                      const isUnreachable = Boolean(pal.unreachableReason);
                      return (
                        <PalToken
                          key={pal.id}
                          dexNo={pal.dexNo}
                          nameKo={pal.nameKo}
                          elements={pal.elements}
                          roleVariant={isUnreachable ? "unreachable" : "target"}
                          density="row"
                          metaText={isUnreachable ? "자기 교배 전용" : undefined}
                          rightText={isUnreachable ? undefined : `${pal.shortestDepth}단계`}
                          statusBadge={
                            isUnreachable ? (
                              <MetricChip value="도달불가" tone="error" />
                            ) : undefined
                          }
                        />
                      );
                    })
                  )}
                </div>
              </div>
            </AccordionSection>

            <div className="pt-3 border-t border-[var(--border-subtle)]">
              <AccordionSection
                title="탐색 깊이 및 제약"
                countText={`여유 +${depthSlack}`}
                defaultOpen
                actionLabel={
                  excludedFilters.length < DEFAULT_EXCLUDED_CHIPS.length
                    ? "복원"
                    : undefined
                }
                onAction={
                  excludedFilters.length < DEFAULT_EXCLUDED_CHIPS.length
                    ? () => setExcludedFilters([...DEFAULT_EXCLUDED_CHIPS])
                    : undefined
                }
              >
                <div className="flex flex-col gap-2.5">
                  <SegmentedControl
                    ariaLabel="최단 경로 대비 탐색 여유 깊이"
                    options={DEPTH_OPTIONS}
                    value={depthSlack}
                    onChange={setDepthSlack}
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    {excludedFilters.map((label) => (
                      <FilterChip
                        key={label}
                        label={label}
                        active
                        onRemove={() =>
                          setExcludedFilters((prev) =>
                            prev.filter((item) => item !== label),
                          )
                        }
                      />
                    ))}
                  </div>
                </div>
              </AccordionSection>
            </div>
          </div>

          <div className="lg:mt-auto pt-1 lg:pt-2">
            <Button
              data-testid="recalculate-btn"
              variant="primary"
              size="md"
              fullWidth
              loading={isRunning}
              iconLeft={<RefreshIcon size={14} />}
              onClick={handleRecalculate}
            >
              {isRunning ? "1:N 교배 트리 계산 중" : "1:N 교배 트리 재계산"}
            </Button>
          </div>
        </aside>

        <main
          data-testid="lineage-workspace"
          className="min-w-0 p-3.5 sm:p-4 lg:p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              ariaLabel="파레토 교배 계획 비교 모드"
              items={PLAN_TABS}
              activeId={activeTab}
              onChange={setActiveTab}
            />

            <div className="flex flex-wrap items-center gap-2">
              {currentTabMeta.kpis.map((kpi) => (
                <MetricChip
                  key={kpi.label}
                  label={kpi.label}
                  value={kpi.value}
                  tone={kpi.tone}
                />
              ))}
            </div>
          </div>

          <section
            aria-label="1:N 교배 계보 DAG"
            className="dag-grid-bg border border-[var(--border-subtle)] rounded-[var(--radius-lg)] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-rail)] flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-[18px] leading-snug font-bold tracking-[-0.02em] text-[var(--ink-primary)] m-0">
                {currentTabMeta.title}
              </h1>
              <span className="font-mono text-[12px] text-[var(--ink-muted)]">
                실선 일반 공식 · 점선 특수 교배 · 간선 클릭으로 파트너 확인
              </span>
            </div>

            {isRunning ? (
              <GraphSkeleton />
            ) : (
              <>
                {/* Mobile vertical lineage stepper (< md): zero horizontal clipping */}
                <div className="md:hidden p-3.5 flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      1단계 · 출발 팰
                    </span>
                    <PalToken
                      dexNo={PREVIEW_ORIGIN.dexNo}
                      nameKo={PREVIEW_ORIGIN.nameKo}
                      elements={PREVIEW_ORIGIN.elements}
                      roleVariant="origin"
                      density="card"
                      statusBadge={<MetricChip value="D0" tone="signal" />}
                    />
                  </div>

                  <div className="pl-3 border-l-2 border-[var(--accent-bridge)] flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <LineageEdgeButton
                        label={PREVIEW_EDGES[0].label}
                        selected={selectedEdgeId === PREVIEW_EDGES[0].id}
                        onClick={() => setSelectedEdgeId(PREVIEW_EDGES[0].id)}
                      />
                    </div>
                    <PalToken
                      dexNo={activeTab === "preserve-shortest" ? "#095" : "#098"}
                      nameKo={activeTab === "preserve-shortest" ? "릴린" : "아그니드라"}
                      elements={
                        activeTab === "preserve-shortest" ? ["grass"] : ["fire", "dragon"]
                      }
                      roleVariant="bridge"
                      density="card"
                      metaText={
                        activeTab === "preserve-shortest"
                          ? "2/3 타겟 공통 분기"
                          : "3/3 타겟 공통 분기"
                      }
                      statusBadge={
                        <MetricChip
                          value={activeTab === "preserve-shortest" ? "-1 단계" : "-2 단계"}
                          tone="bridge"
                        />
                      }
                    />
                  </div>

                  <div className="pl-3 border-l-2 border-[var(--accent-signal)] flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      2단계 · 도달 목적지 분기
                    </span>
                    {PREVIEW_EDGES.slice(1).map((edge) => (
                      <div
                        key={edge.id}
                        className="flex items-center justify-between gap-2 py-1"
                      >
                        <span className="text-[13px] font-bold text-[var(--ink-primary)]">
                          {edge.toName}
                        </span>
                        <LineageEdgeButton
                          label={edge.label}
                          isSpecial={edge.isSpecial}
                          selected={selectedEdgeId === edge.id}
                          onClick={() => setSelectedEdgeId(edge.id)}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Desktop/tablet centered 920px interactive SVG DAG */}
                <div className="hidden md:block overflow-x-auto py-2">
                  {activeTab === "single-dag" ? (
                    <div className="relative mx-auto w-[920px] h-[340px]">
                      <svg
                        width="920"
                        height="340"
                        viewBox="0 0 920 340"
                        className="absolute inset-0 pointer-events-none"
                        aria-hidden="true"
                      >
                        <path
                          d="M 224 170 C 282 170, 294 94, 344 94"
                          fill="none"
                          stroke="#F59E0B"
                          strokeWidth="2.5"
                        />
                        <path
                          d="M 224 170 C 282 170, 294 246, 344 246"
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="2"
                        />
                        <path
                          d="M 540 94 C 612 94, 622 170, 694 170"
                          fill="none"
                          stroke="#F59E0B"
                          strokeWidth="2.5"
                        />
                        <path
                          d="M 540 246 C 612 246, 622 170, 694 170"
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="2"
                        />
                      </svg>

                      <div className="absolute left-[28px] top-[122px]">
                        <LineageNode
                          dexNo={PREVIEW_ORIGIN.dexNo}
                          nameKo={PREVIEW_ORIGIN.nameKo}
                          elements={PREVIEW_ORIGIN.elements}
                          role="origin"
                          depthLabel="D0 출발"
                          subtitle="용 · 출발 패시브 보유"
                          onClick={() => setSelectedEdgeId("origin-to-bridge")}
                        />
                      </div>

                      <div className="absolute left-[234px] top-[106px]">
                        <LineageEdgeButton
                          label="+ 파트너 12종"
                          selected={selectedEdgeId === "origin-to-bridge"}
                          onClick={() => setSelectedEdgeId("origin-to-bridge")}
                        />
                      </div>
                      <div className="absolute left-[234px] top-[210px]">
                        <LineageEdgeButton
                          label="+ 파트너 7종"
                          selected={selectedEdgeId === "bridge-to-b2"}
                          onClick={() => setSelectedEdgeId("bridge-to-b2")}
                        />
                      </div>

                      <div className="absolute left-[344px] top-[46px]">
                        <LineageNode
                          dexNo="#098"
                          nameKo="아그니드라"
                          elements={["fire", "dragon"]}
                          role="bridge"
                          depthLabel="D1"
                          savingsBadge="최적 경유"
                          subtitle="화염/용 · 경로 A"
                          onClick={() => setSelectedEdgeId("origin-to-bridge")}
                        />
                      </div>
                      <div className="absolute left-[344px] top-[198px]">
                        <LineageNode
                          dexNo="#095"
                          nameKo="릴린"
                          elements={["grass"]}
                          role="intermediate"
                          depthLabel="D1"
                          subtitle="풀 · 대안 경로 B"
                          onClick={() => setSelectedEdgeId("bridge-to-b1")}
                        />
                      </div>

                      <div className="absolute left-[566px] top-[116px]">
                        <LineageEdgeButton
                          label="+ 파트너 9종"
                          selected={selectedEdgeId === "bridge-to-b1"}
                          onClick={() => setSelectedEdgeId("bridge-to-b1")}
                        />
                      </div>

                      <div className="absolute left-[694px] top-[122px]">
                        <LineageNode
                          dexNo="#100"
                          nameKo="아누비스"
                          elements={["ground"]}
                          role="target"
                          depthLabel="D2 · B1"
                          subtitle="땅 · 2갈래 수렴"
                          selected
                          onClick={() => setSelectedEdgeId("bridge-to-b1")}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="relative mx-auto w-[920px] h-[364px]">
                      <svg
                        width="920"
                        height="364"
                        viewBox="0 0 920 364"
                        className="absolute inset-0 pointer-events-none"
                        aria-hidden="true"
                      >
                        <path
                          d="M 224 182 C 282 182, 294 182, 344 182"
                          fill="none"
                          stroke="#F59E0B"
                          strokeWidth="2.5"
                        />
                        <path
                          d="M 540 166 C 612 166, 622 68, 694 68"
                          fill="none"
                          stroke={
                            selectedEdgeId === "bridge-to-b1" ? "#7DD3FC" : "#38BDF8"
                          }
                          strokeWidth={selectedEdgeId === "bridge-to-b1" ? "2.5" : "1.8"}
                        />
                        <path
                          d="M 540 182 C 612 182, 622 182, 694 182"
                          fill="none"
                          stroke={
                            selectedEdgeId === "bridge-to-b2" ? "#7DD3FC" : "#38BDF8"
                          }
                          strokeWidth={selectedEdgeId === "bridge-to-b2" ? "2.5" : "1.8"}
                        />
                        <path
                          d={
                            activeTab === "preserve-shortest"
                              ? "M 224 202 C 350 310, 560 310, 694 296"
                              : "M 540 198 C 612 198, 622 296, 694 296"
                          }
                          fill="none"
                          stroke={
                            selectedEdgeId === "bridge-to-b3" ? "#FBBF24" : "#F59E0B"
                          }
                          strokeWidth={selectedEdgeId === "bridge-to-b3" ? "2.5" : "1.8"}
                          strokeDasharray="6 4"
                        />
                      </svg>

                      <div className="absolute left-[28px] top-[134px]">
                        <LineageNode
                          dexNo={PREVIEW_ORIGIN.dexNo}
                          nameKo={PREVIEW_ORIGIN.nameKo}
                          elements={PREVIEW_ORIGIN.elements}
                          role="origin"
                          depthLabel="D0 출발"
                          subtitle="용 · 출발 패시브 보유"
                          onClick={() => setSelectedEdgeId("origin-to-bridge")}
                        />
                      </div>

                      <div className="absolute left-[234px] top-[170px]">
                        <LineageEdgeButton
                          label={PREVIEW_EDGES[0].label}
                          selected={selectedEdgeId === PREVIEW_EDGES[0].id}
                          onClick={() => setSelectedEdgeId(PREVIEW_EDGES[0].id)}
                        />
                      </div>

                      <div className="absolute left-[344px] top-[132px]">
                        <LineageNode
                          dexNo={activeTab === "preserve-shortest" ? "#095" : "#098"}
                          nameKo={
                            activeTab === "preserve-shortest" ? "릴린" : "아그니드라"
                          }
                          elements={
                            activeTab === "preserve-shortest"
                              ? ["grass"]
                              : ["fire", "dragon"]
                          }
                          role="bridge"
                          depthLabel="D1"
                          savingsBadge={
                            activeTab === "preserve-shortest" ? "-1 단계" : "-2 단계"
                          }
                          subtitle={
                            activeTab === "preserve-shortest"
                              ? "풀 · 2/3 타겟 최단 공유"
                              : "화염/용 · 3/3 타겟 공통 분기"
                          }
                          onClick={() => setSelectedEdgeId("origin-to-bridge")}
                        />
                      </div>

                      <div className="absolute left-[566px] top-[96px]">
                        <LineageEdgeButton
                          label={PREVIEW_EDGES[1].label}
                          selected={selectedEdgeId === PREVIEW_EDGES[1].id}
                          onClick={() => setSelectedEdgeId(PREVIEW_EDGES[1].id)}
                        />
                      </div>
                      <div className="absolute left-[566px] top-[170px]">
                        <LineageEdgeButton
                          label={PREVIEW_EDGES[2].label}
                          selected={selectedEdgeId === PREVIEW_EDGES[2].id}
                          onClick={() => setSelectedEdgeId(PREVIEW_EDGES[2].id)}
                        />
                      </div>
                      <div
                        className={
                          activeTab === "preserve-shortest"
                            ? "absolute left-[424px] top-[284px]"
                            : "absolute left-[562px] top-[248px]"
                        }
                      >
                        <LineageEdgeButton
                          label={
                            activeTab === "preserve-shortest"
                              ? "직행 경로 2단계"
                              : PREVIEW_EDGES[3].label
                          }
                          isSpecial
                          selected={selectedEdgeId === PREVIEW_EDGES[3].id}
                          onClick={() => setSelectedEdgeId(PREVIEW_EDGES[3].id)}
                        />
                      </div>

                      <div className="absolute left-[694px] top-[24px]">
                        <LineageNode
                          dexNo="#100"
                          nameKo="아누비스"
                          elements={["ground"]}
                          role="target"
                          depthLabel="D2 · B1"
                          subtitle="땅 · 개별 최단 유지"
                          selected={selectedEdgeId === "bridge-to-b1"}
                          onClick={() => setSelectedEdgeId("bridge-to-b1")}
                        />
                      </div>
                      <div className="absolute left-[694px] top-[136px]">
                        <LineageNode
                          dexNo="#096"
                          nameKo="마그마 카이저"
                          elements={["fire"]}
                          role="target"
                          depthLabel="D2 · B2"
                          subtitle="화염 · 개별 최단 유지"
                          selected={selectedEdgeId === "bridge-to-b2"}
                          onClick={() => setSelectedEdgeId("bridge-to-b2")}
                        />
                      </div>
                      <div className="absolute left-[694px] top-[248px]">
                        <LineageNode
                          dexNo="#101"
                          nameKo="레비드라"
                          elements={["water", "dragon"]}
                          role="target"
                          depthLabel="D2 · B3"
                          subtitle={
                            activeTab === "preserve-shortest"
                              ? "물/용 · 개별 최단 직행"
                              : "물/용 · 특수 교배 경로"
                          }
                          selected={selectedEdgeId === "bridge-to-b3"}
                          onClick={() => setSelectedEdgeId("bridge-to-b3")}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-[1.15fr_0.85fr] gap-4">
            <section className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-bold text-[var(--ink-primary)] m-0">
                  공통 다리 허브 후보 순위
                </h2>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  커버 · 절감 순
                </span>
              </div>
              <DataTable
                caption="공통 다리 허브 후보 순위표"
                columns={hubColumns}
                rows={PREVIEW_BRIDGE_HUBS}
                rowKey={(row) => row.id}
                highlightedKey={PREVIEW_BRIDGE_HUBS[0].id}
                selectedKey={selectedHubId}
                onRowClick={(row) => setSelectedHubId(row.id)}
                loading={isRunning}
              />
            </section>

            <section className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-bold text-[var(--ink-primary)] m-0">
                  선택 간선 파트너 후보: {selectedEdge.fromName} → {selectedEdge.toName}
                </h2>
                <MetricChip
                  value={
                    selectedEdge.isSpecial
                      ? "특수 조합"
                      : `${selectedEdge.partners.length}종 표시`
                  }
                  tone={selectedEdge.isSpecial ? "bridge" : "signal"}
                />
              </div>
              <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
                {selectedEdge.partners.map((partner) => (
                  <PalToken
                    key={partner.id}
                    dexNo={partner.dexNo}
                    nameKo={partner.nameKo}
                    elements={partner.elements}
                    roleVariant="partner"
                    density="row"
                    rightText={`R.${partner.combiRank}`}
                  />
                ))}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
