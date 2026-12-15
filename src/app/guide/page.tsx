import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedManifest } from "@/server/published-dataset";

export const metadata: Metadata = {
  title: "사용 안내",
  description:
    "PalCalc 교배 계산기의 다단계 경로 탐색, 공통 중간 팰 최적화, 상대방 팰 선택 방법과 팰월드 교배 기본 규칙을 안내합니다.",
};

export default function GuidePage() {
  const manifest = getPublishedManifest();

  return (
    <main className="max-w-[960px] w-full mx-auto px-4 py-8 space-y-8">
      <header className="space-y-2">
        <h1 className="text-[22px] font-bold tracking-tight text-[var(--ink-primary)]">
          사용 안내
        </h1>
        <p className="text-[14px] text-[var(--ink-secondary)] leading-relaxed">
          원하는 패시브를 가진 출발 팰에서 여러 목표 팰을 가장 적은 단계로 만들어내는 방법과 팰월드 교배 규칙을 정리했습니다.
        </p>
      </header>

      <section className="p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-4">
        <h2 className="text-[16px] font-bold text-[var(--ink-primary)]">
          교배 계산기 기본 흐름
        </h2>
        <ol className="space-y-3 text-[13px] text-[var(--ink-secondary)] leading-relaxed list-decimal list-inside">
          <li>
            <span className="font-semibold text-[var(--ink-primary)]">
              출발 팰과 목표 팰 등록
            </span>
            <p className="mt-1 pl-5">
              이미 보유한 패시브 출발 팰을 한 마리 이상 등록하고, 만들고 싶은 목표 팰을 여러 마리 선택합니다. 작업 적성별 프리셋을 활용하면 목장이나 채굴 거점 조합을 한 번에 불러올 수 있습니다.
            </p>
          </li>
          <li>
            <span className="font-semibold text-[var(--ink-primary)]">
              공통 중간 팰로 교배 횟수 줄이기
            </span>
            <p className="mt-1 pl-5">
              최소 교배안 탭은 여러 목표 팰로 갈라지는 공통 중간 팰을 찾아 전체 교배 단계를 줄여 줍니다. 개별 최단안 탭은 각 목표의 최단 단계를 늘리지 않으면서 공유할 수 있는 경로를 보여 줍니다.
            </p>
          </li>
          <li>
            <span className="font-semibold text-[var(--ink-primary)]">
              구간별 상대방 팰 선택과 재료 조합 펼치기
            </span>
            <p className="mt-1 pl-5">
              그래프의 구간 버튼을 누르면 아래 목록에 해당 단계에서 함께 교배할 상대방 팰 후보가 표시됩니다. 원하는 팰을 선택해 경로에 고정하거나, 보유하지 않은 상대방 팰의 + 버튼을 눌러 그 팰을 만드는 조합을 위 트리에 바로 이어 붙일 수 있습니다.
            </p>
          </li>
          <li>
            <span className="font-semibold text-[var(--ink-primary)]">
              출발 팰 미지정 시 공통 조상 역탐색
            </span>
            <p className="mt-1 pl-5">
              출발 팰을 아직 정하지 않았어도 목표 팰만 먼저 선택하면 가장 많이 겹치는 시작 팰과 1종, 2종, 3종 추천 시작 조합을 역추적해 줍니다.
            </p>
          </li>
          <li>
            <span className="font-semibold text-[var(--ink-primary)]">
              보유 팰 우선 정렬과 교배 순서표
            </span>
            <p className="mt-1 pl-5">
              보유 팰을 등록하면 파트너 후보에서 우선 정렬하거나 보유 팰만으로 경로를 찾을 수 있으며, 교배 순서표 탭에서 단계별 체크리스트와 필요한 케이크 수량, 부정 고유 패시브 주의 대상을 한눈에 점검할 수 있습니다.
            </p>
          </li>
          <li>
            <span className="font-semibold text-[var(--ink-primary)]">
              자동 저장과 상세 정보 확인
            </span>
            <p className="mt-1 pl-5">
              선택한 출발 팰, 목표 팰, 전승 패시브, 제외 팰, 최근 조합 기록은 브라우저에 자동 저장됩니다. 팰을 클릭하면 작업 적성, 식사량, 포획 서식지 지도를 바로 확인할 수 있습니다.
            </p>
          </li>
        </ol>
      </section>

      <section className="p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-4">
        <h2 className="text-[16px] font-bold text-[var(--ink-primary)]">
          팰월드 교배 규칙 요약
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] space-y-1">
            <h3 className="text-[13px] font-bold text-[var(--accent-bridge-hover)]">
              1. 고유 특수 교배 우선
            </h3>
            <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
              특정 부모 쌍에 지정된 특수 조합이 있으면 일반 공식을 건너뛰고 해당 자식이 태어납니다. 일부 조합은 부모 성별 조건이 함께 적용됩니다.
            </p>
          </div>

          <div className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] space-y-1">
            <h3 className="text-[13px] font-bold text-[var(--accent-signal)]">
              2. 동종 교배
            </h3>
            <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
              같은 종의 암수 두 마리를 교배하면 항상 동일한 종이 태어납니다. 원하는 패시브를 모은 뒤 종족을 유지할 때 사용합니다.
            </p>
          </div>

          <div className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] space-y-1">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              3. 일반 교배력 평균 공식
            </h3>
            <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
              두 부모의 교배력을 더한 뒤 1을 더해 반내림한 값에 가장 가까운 교배력을 가진 일반 종이 자식으로 결정됩니다.
            </p>
          </div>

          <div className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--surface-rail)] border border-[var(--border-subtle)] space-y-1">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              4. 동종 교배 전용 팰
            </h3>
            <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
              전설이나 레이드 계열 등 일부 팰은 다른 종의 조합으로 만들 수 없어, 먼저 해당 팰을 확보한 뒤 동종 교배로만 번식할 수 있습니다.
            </p>
          </div>
        </div>
      </section>

      <section className="p-5 rounded-[var(--radius-lg)] bg-[var(--surface-panel)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[15px] font-bold text-[var(--ink-primary)]">
            수록 데이터 기준
          </h2>
          <p className="text-[13px] text-[var(--ink-secondary)]">
            현재 공식 게임 데이터 기준 팰 {manifest.speciesCount}종과 고유 특수 조합 {manifest.specialCount}건이 반영되어 있습니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/"
            className="inline-flex items-center justify-center h-9 px-4 rounded-[var(--radius-sm)] bg-[var(--accent-bridge)] text-[var(--ink-inverse)] text-[13px] font-bold hover:bg-[var(--accent-bridge-hover)] transition-colors"
          >
            교배 계산기 시작하기
          </Link>
          <Link
            href="/pals"
            className="inline-flex items-center justify-center h-9 px-4 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border-default)] text-[var(--ink-primary)] text-[13px] font-semibold hover:border-[var(--border-strong)] transition-colors"
          >
            팰 도감 보기
          </Link>
          <Link
            href="/combinations"
            className="inline-flex items-center justify-center h-9 px-4 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border-default)] text-[var(--ink-primary)] text-[13px] font-semibold hover:border-[var(--border-strong)] transition-colors"
          >
            특수 교배표 보기
          </Link>
        </div>
      </section>
    </main>
  );
}
