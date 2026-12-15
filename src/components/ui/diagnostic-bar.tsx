"use client";

import Link from "next/link";
import { useState } from "react";
import {
  UNREACHABLE_REASONS,
  type EnginePhaseId,
  type UnreachableReasonCode,
} from "@/design-system/tokens";
import { StatusLamp, type LampTone } from "./badge";
import { Button } from "./button";
import { ChevronIcon, PalSphereMark, RefreshIcon, StatusIcon } from "./icons";

export interface DiagnosticUnreachableItem {
  dexNo: string;
  nameKo: string;
  reason: UnreachableReasonCode;
}

export interface DiagnosticErrorInfo {
  code: string;
  message: string;
  hint: string;
}

export interface DiagnosticState {
  status: "idle" | "running" | "ready" | "degraded" | "error";
  phase: EnginePhaseId;
  progressPercent: number;
  elapsedMs: number | null;
  datasetLabel: string;
  datasetIsSynthetic: boolean;
  solverLabel: string;
  exploredEdges: number;
  unreachable: readonly DiagnosticUnreachableItem[];
  error?: DiagnosticErrorInfo;
}

const PHASE_STEPS: readonly { id: EnginePhaseId; label: string }[] = [
  { id: "filtering", label: "그래프 필터링" },
  { id: "shortest-path", label: "최단 거리" },
  { id: "steiner-dp", label: "공통 다리 탐색" },
  { id: "ready", label: "결과 완료" },
];

function mapLampTone(status: DiagnosticState["status"]): LampTone {
  if (status === "running") return "running";
  if (status === "error") return "error";
  if (status === "degraded") return "warn";
  return "ok";
}

function statusHeadline(state: DiagnosticState): string {
  switch (state.status) {
    case "idle":
      return "Worker 대기";
    case "running":
      return `탐색 중 ${state.progressPercent}%`;
    case "ready":
      return "Worker 완료";
    case "degraded":
      return "부분 도달";
    case "error":
      return "엔진 오류";
  }
}

export function DiagnosticBar({
  state,
  activeRoute = "workspace",
  onRetry,
  onCancel,
  defaultExpanded = false,
}: {
  state: DiagnosticState;
  activeRoute?: "workspace" | "design-system";
  onRetry?: () => void;
  onCancel?: () => void;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const currentPhaseIdx = PHASE_STEPS.findIndex((s) => s.id === state.phase);

  return (
    <header className="relative z-20 bg-[var(--surface-rail)] border-b border-[var(--border-subtle)]">
      <div className="min-h-[52px] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[16px] font-bold tracking-[-0.02em] text-[var(--ink-primary)] no-underline"
          >
            <PalSphereMark size={22} />
            <span>palcalc</span>
          </Link>

          <nav aria-label="주 화면 이동" className="flex items-center gap-1">
            <Link
              href="/"
              className={[
                "px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-semibold no-underline transition-colors duration-150",
                activeRoute === "workspace"
                  ? "bg-[var(--surface-raised)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-panel)]",
              ].join(" ")}
            >
              교배 워크스페이스
            </Link>
            <Link
              href="/design-system"
              className={[
                "px-2.5 py-1 rounded-[var(--radius-xs)] text-[12px] font-semibold no-underline transition-colors duration-150",
                activeRoute === "design-system"
                  ? "bg-[var(--surface-raised)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-panel)]",
              ].join(" ")}
            >
              디자인 시스템
            </Link>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusLamp
            status={mapLampTone(state.status)}
            label={statusHeadline(state)}
            metric={state.elapsedMs !== null ? `${state.elapsedMs}ms` : undefined}
            withIcon={state.status === "running" || state.status === "error"}
          />

          <StatusLamp
            status={state.datasetIsSynthetic ? "warn" : "ok"}
            label={state.datasetLabel}
          />

          {state.unreachable.length > 0 ? (
            <StatusLamp
              status="error"
              label={`도달불가 ${state.unreachable.length}건`}
            />
          ) : null}

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--surface-panel)] text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink-primary)] cursor-pointer transition-colors duration-150"
          >
            <span>진단 상세</span>
            <ChevronIcon size={13} direction={expanded ? "up" : "down"} />
          </button>
        </div>
      </div>

      {state.status === "running" ? (
        <div
          role="progressbar"
          aria-valuenow={state.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="교배 탐색 진행률"
          className="h-1 w-full bg-[var(--surface-canvas)] overflow-hidden"
        >
          <div
            className="h-full bg-[var(--accent-signal)] transition-[width] duration-150"
            style={{ width: `${Math.min(100, Math.max(4, state.progressPercent))}%` }}
          />
        </div>
      ) : null}

      {expanded ? (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-panel)] px-4 py-3.5">
          <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4 text-[12px]">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--ink-primary)]">엔진 실행 단계</span>
                <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                  {state.solverLabel} · 간선 {state.exploredEdges.toLocaleString("ko-KR")}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PHASE_STEPS.map((step, idx) => {
                  const isCurrent = step.id === state.phase;
                  const isDone =
                    state.status === "ready" ||
                    state.status === "degraded" ||
                    (currentPhaseIdx > idx && state.status !== "error");
                  return (
                    <div
                      key={step.id}
                      className={[
                        "px-2 py-1.5 rounded-[var(--radius-xs)] border text-center font-medium",
                        isCurrent
                          ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)] font-semibold"
                          : isDone
                            ? "bg-[var(--status-ok-bg)] border-[var(--status-ok-border)] text-[var(--status-ok-ink)]"
                            : "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-muted)]",
                      ].join(" ")}
                    >
                      {step.label}
                    </div>
                  );
                })}
              </div>
              {state.status === "running" && onCancel ? (
                <div>
                  <Button variant="secondary" size="sm" onClick={onCancel}>
                    현재 탐색 취소
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--ink-primary)]">
                도달 불가 타겟 진단 ({state.unreachable.length}건)
              </span>
              {state.unreachable.length === 0 ? (
                <p className="text-[var(--ink-secondary)]">
                  선택한 모든 목적지 팰이 현재 제약 조건에서 도달 가능합니다.
                </p>
              ) : (
                <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                  {state.unreachable.map((item) => {
                    const meta = UNREACHABLE_REASONS[item.reason];
                    return (
                      <li
                        key={item.dexNo}
                        className="p-2 rounded-[var(--radius-xs)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink-primary)]">
                            <span className="font-mono tabular-nums text-[var(--status-error-ink)] mr-1.5">
                              {item.dexNo}
                            </span>
                            {item.nameKo}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--status-error-ink)]">
                            {meta.code}
                          </span>
                        </div>
                        <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                          {meta.recoveryHintKo}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--ink-primary)]">오류 및 복구 상태</span>
              {state.error ? (
                <div
                  role="alert"
                  className="p-2.5 rounded-[var(--radius-xs)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] flex flex-col gap-2"
                >
                  <div className="flex items-center gap-1.5 font-bold text-[var(--status-error-ink)]">
                    <StatusIcon status="error" size={14} />
                    <span className="font-mono">{state.error.code}</span>
                    <span>· {state.error.message}</span>
                  </div>
                  <p className="text-[var(--ink-secondary)]">{state.error.hint}</p>
                  {onRetry ? (
                    <div>
                      <Button
                        variant="danger"
                        size="sm"
                        iconLeft={<RefreshIcon size={13} />}
                        onClick={onRetry}
                      >
                        워커 다시 시도
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="p-2.5 rounded-[var(--radius-xs)] border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]">
                  런타임 오류 없음. 데이터 출처와 탐색 지표가 정상 동기화되었습니다.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
