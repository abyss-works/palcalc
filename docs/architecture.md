# 아키텍처 및 알고리즘 설계 (`palcalc`)

`docs/requirements.md`를 충족하기 위한 계층 구조, 데이터 스키마, 교배 탐색 알고리즘, Web Worker 진단 프로토콜 정본입니다.

## 1. 3개 실행 경계와 단방향 의존 방향

본 저장소는 오프라인 수집 유틸리티, Next.js 서버 계층, 브라우저 계산·UI 계층을 명확히 분리합니다.

```text
[1. 오프라인 수집 CLI: scripts/data-pipeline/]  (Next.js 번들 밖 독립 실행)
  ├─ source:pak (로컬 UE5 DataTable 추출본)
  ├─ source:upstream (검증된 오픈소스 스냅샷 + 한국어 매핑)
  └─ Zod 스키마 검증 -> 골든 교배 회귀 테스트 -> 버전 diff
       │
       ▼
[정본 SQLite DB: data/palcalc.db (Drizzle ORM)]
       │
       ├─► [2. Next.js 서버 계층: src/server/, src/app/api/] (server-only, v2 확장)
       │
       └─► [정적 스냅샷 발행: public/data/breeding-latest.json + manifest.json]
                │
                ▼
[3. 브라우저 실행 계층]
  src/app/ (Next.js App Router UI, 디자인 시스템 컴포넌트)
     │
     ▼
  src/workers/ (Web Worker 브리지, 요청 취소·진행 이벤트 스트림)
     │
     ▼
  src/engine/ (순수 TypeScript 교배 규칙, DAG 탐색, 1:N Steiner/파레토 엔진)
     │
     ▼
  src/data/ (발행 스냅샷 로더, 런타임 스키마 검증)
```

- 단방향 의존 원칙: 하위 계층은 상위 계층을 참조하지 않습니다.
- 번들 격리: `scripts/data-pipeline/`과 SQLite·Drizzle 드라이버(`src/server/`)는 브라우저 번들에 절대 포함되지 않습니다.
- 런타임 중립성: `src/engine/`과 `src/data/`는 `window`, `document`, React, Next.js API에 의존하지 않으며, 브라우저 Web Worker와 향후 Next.js Route Handler 양쪽에서 동일하게 실행할 수 있습니다.
- 디자인 시스템 계층: `src/components/ui/`와 `src/design-system/`은 `DESIGN.md`와 CSS 변수 토큰(`src/app/tokens.css`)을 정본으로 삼아 상태(default, hover, focus, active, disabled, loading, error)가 완비된 UI 프리미티브를 제공합니다.

## 2. 정본 SQLite 스키마 및 발행 데이터 계약

### 2.1 정본 SQLite 테이블 (`data/palcalc.db`)

| 테이블 | 핵심 컬럼 | 역할 |
|---|---|---|
| `game_versions` | `id`, `patch_tag`, `source_adapter`, `source_ref`, `imported_at`, `is_active`, `sha256` | 패치별 스냅샷 버전 및 활성 버전 전환·롤백 정본 |
| `pal_species` | `version_id`, `pal_id`, `dex_no`, `dex_suffix`, `elements_json`, `combi_rank`, `combi_rank_order`, `self_breed_only`, `icon_path`, `food_amount`, `nocturnal`, `work_suitabilities_json`, `innate_passives_json`, `partner_skill_name_ko` | 종별 교배 계산 핵심 파라미터, 작업 적성 12종, 식사량, 야행성, 고유 패시브, 포트레이트 아이콘 경로 |
| `passive_skills` | `version_id`, `passive_id`, `name_ko`, `name_en`, `desc_ko`, `rank` | 공식 패시브 스킬 목록 및 등급(무지개·골드·일반·부정) |
| `pal_localizations` | `version_id`, `pal_id`, `locale`, `display_name` | 한국어(`ko`)·영어(`en`) 표시명 분리 저장 |
| `special_combinations` | `version_id`, `parent_a_id`, `parent_b_id`, `child_id`, `gender_rule` | 일반 공식을 덮어쓰는 고유 교배 예외 |
| `sync_runs` | `id`, `started_at`, `finished_at`, `source_adapter`, `status`, `diff_summary_json`, `error_message` | 수집·검증 실행 이력과 직전 버전 대비 diff 감사 로그 |

- 수집 CLI 명령 계약:
  - `pnpm data:extract`: 로컬 Steam 게임 `.pak`에서 컨테이너화된 CUE4Parse 추출기(`scripts/data-pipeline/pak-extractor/`)로 `DT_PalMonsterParameter`, `DT_PalCombiUnique`, 한/영 `DT_PalNameText_Common`, 96×96 WebP 포트레이트 아이콘을 `data/extracted/`에 추출.
  - `pnpm data:sync --source pak`: 원본 정규화 -> Zod 검증 -> 골든 조합 회귀 테스트(10/10) -> `sync_runs` 기록 및 신규 버전 트랜잭션 적재.
  - `pnpm data:verify`: 활성 버전 스냅샷의 스키마 무결성·SHA-256·아이콘 매핑·골든 테스트 재검증.
  - `pnpm data:publish`: 활성 버전을 `public/data/breeding-latest.json`, `public/data/manifest.json`(`version`, `sha256`, `speciesCount`, `specialCount`, `iconCount`), 지연 로드용 상세·서식지 스냅샷 `public/data/pal-details.json`, 월드맵(`public/assets/map/world-map.webp`, `tree-map.webp`), `public/assets/pals/*.webp`로 결정론적 발행(현행 기준 290종·특수 89건·아이콘 290종).

### 2.2 브라우저 발행 스냅샷 스키마 (`src/data/`)

| 타입 | 핵심 필드 | 설명 |
|---|---|---|
| `PalSpecies` | `id`, `dexNo`, `nameKo`, `nameEn`, `elements`, `combiRank`, `combiRankOrder`, `selfBreedOnly`, `iconUrl`, `foodAmount`, `nocturnal`, `workSuitabilities`, `innatePassiveIds`, `partnerSkillNameKo` | 팰 1종의 정적 메타데이터, 교배 순위, 작업 적성 12종, 식사량, 고유 패시브, 파트너 스킬, 포트레이트 아이콘 URL(`public/assets/pals/<id>.webp`, 미존재 시 `PalAvatar` 속성 엠블럼 폴백) |
| `PassiveSkill` | `id`, `nameKo`, `nameEn`, `descKo`, `rank` | 공식 패시브 스킬(한/영 명칭 및 등급) |
| `SpecialCombination` | `parentA`, `parentB`, `child`, `genderRule` | 일반 공식보다 우선하는 고유 교배 예외(`ANY`, `PARENT_A_MALE` 등) |
| `BreedingDataset` | `version`, `sourceKind`, `generatedAt`, `sha256`, `species`, `specialCombinations`, `passiveSkills` | `sourceKind`로 `fixture`(부트스트랩 시안)와 `published`(DB 발행 실데이터)를 명시 구분 |
| `TransitionEdge` | `from`, `to`, `partners`, `hasSpecial`, `minPartnerDifficulty` | 종 `from`에서 파트너 목록 중 하나와 교배해 `to`를 만드는 압축 방향 간선 |

- 사전 계산 그래프(`BreedingGraph`): 데이터 로드 시 `N`개 종의 모든 쌍을 1회 평가해 정방향 인접 리스트 `outEdges[u]`와 역방향 인접 리스트 `inEdges[v]`를 구축합니다. 약 287종 기준 약 41,000쌍 평가이므로 수 밀리초 내 구축이 완료됩니다.

## 3. 핵심 알고리즘 설계 (`src/engine/`)

### 3.1 결정론적 자식 판정 (`resolveChild`)

1. `parentA === parentB`이면 `parentA`를 반환합니다.
2. 특수 교배 맵에서 `(parentA, parentB)`(성별 조건 포함)를 조회해 일치 시 해당 자식을 반환합니다.
3. 일반 공식 `target = Math.floor((rankA + rankB + 1) / 2)`를 계산합니다.
4. `selfBreedOnly === false`인 일반 교배 풀에서 `|combiRank - target|` 최소 종을 찾고, 동점 시 `CombiDuplicatePriority`(`combiRankOrder`)가 높은 종을 반환합니다.

### 3.2 필터 적용과 도달 불가 분류

- 사용자 제약(`excludedPalIds`, `allowedPartnerIds`)을 적용해 유효한 `TransitionEdge` 부분 그래프를 생성합니다.
- 각 목적지 `Bi`에 대해:
  - `Bi === A`: 깊이 `0`으로 즉시 도달 처리.
  - `Bi.selfBreedOnly === true`이고 `Bi !== A`: `SELF_BREED_ONLY`로 분류.
  - 전체 그래프에서는 도달 가능하나 필터 그래프에서 단절: `FILTERED_OUT`으로 분류.
  - 필터 그래프에서 최단 거리가 `maxDepth` 초과: `DEPTH_EXCEEDED`로 분류.

### 3.3 1:1 다단계 전체 트리 (`buildTargetDag`, `findTargetRoutes`)

- `buildTargetDag`(`src/engine/dag.ts`): 정방향 BFS(`distFromA[v]`)와 역방향 BFS(`distToB[v]`)로 상한 깊이 `L = min(maxDepth, distFromA[B] + depthSlack)` 내 종 전이 DAG를 구성하며, 목표 노드의 열 깊이가 모든 유입 중간 노드보다 엄격히 크도록 보정해 동일 열 역방향 간선을 방지합니다.
- `findTargetRoutes`(`src/engine/routes.ts`): `개별 경로` 탭에서 사용하는 온디맨드 단계별 경로 탐색기입니다. `1단계`부터 `maxDepth`까지 정확한 단계 수 버킷(`TargetRouteDepthBucket`)으로 단순 경로를 분류하고, `1단계`·`2단계`는 전수 수집, `3단계` 이상은 보유 팰·검색 필터·특수 교배·파트너 수 우선 휴리스틱 기반 유계 DFS로 수 밀리초 내 상위 경로를 반환합니다. Web Worker의 `GET_TARGET_ROUTES` / `TARGET_ROUTES` 프로토콜로 호출합니다.
- `findAlternativeIntermediates` / `computePlanSwappableCounts`(`src/engine/routes.ts`): 통합 계획(`최소 교배안`, `개별 최단안`)의 각 중간 노드(`P -> M -> C1..Ck`)에 대해 동일 부모와 자식 집합을 1단계씩 연결하는 모든 대안 중간 팰 `M'` 후보를 산출합니다. 계획 생성 시 교체 가능 노드 수(`swappableNodeCounts`)를 계산해 두고, 사용자가 교체를 요청할 때 Web Worker의 `GET_ALT_INTERMEDIATES` / `ALT_INTERMEDIATES` 프로토콜로 후보와 양쪽 구간 파트너 목록을 반환합니다.

### 3.4 1:N 공통 다리 파레토 탐색 (`solveMultiTarget`)

1. **개별 최단 기준선 및 보유 목표 경유 연쇄 탐색**: 도달 가능한 모든 `Bi`에 대해 `d_min(A, Bi)`를 산출합니다. 출발 팰 `A`에서 직접 `maxDepth`를 초과(`DEPTH_EXCEEDED`)한 목표라도, 이미 도달한 다른 목표 `C`를 보유한 것으로 간주해 `d(C, Bi) <= maxDepth`이면 `A -> ... -> C -> ... -> Bi` 연쇄 도달(`chainedTargets`)로 포함합니다(`SELF_BREED_ONLY`·`FILTERED_OUT` 제외).
2. **공통 다리 허브 랭킹**: `A`에서 `maxDepth` 이내 도달 가능한 모든 중간 종 `M`에 대해, 각 `Bi`까지의 최단 거리 `d(M, Bi)`를 계산합니다.
   - `coveredTargets`: `d(A, M) + d(M, Bi) <= min(maxDepth, d_min(A, Bi) + depthSlack)`인 타겟 집합.
   - `savedSteps`: `sum_{Bi in covered} d_min(A, Bi) - (d(A, M) + sum_{Bi in covered} d(M, Bi))`.
   - `coveredTargets.length >= 2`이고 `savedSteps > 0`인 후보를 우선 정렬하되, 절감 단계가 0이어도 공통 분기가 생기는 후보를 구분 표시합니다.
3. **총 교배 단계 최소 통합 트리 (Steiner Arborescence)**:
   - 타겟 수 `k <= 8`인 경우: 도달 가능 타겟 집합의 비트마스크 `mask`에 대해 Dreyfus-Wagner 기반 동적 계획법(`dp[mask][v]`, 최대 깊이 제한 반영)으로 정확한 최소 간선 수 트리와 상위 K개 대안 트리를 산출합니다.
   - 타겟 수 `k > 8`인 경우: 허브 분기 기반 반복 Steiner 근사 + 최단 경로 트리 병합 휴리스틱으로 전환하며, 결과 메타데이터에 `solverMode: "exact" | "heuristic"`를 투명하게 표기합니다.
4. **개별 최단 보존안**: 각 `Bi`가 반드시 최단 경로 DAG(`distFromA[u] + 1 + distToBi[v] === d_min(A, Bi)`) 간선만 사용하도록 제한한 상태에서 공유 간선 수가 최대(총 간선 수 최소)인 트리를 추출합니다.

### 3.5 출발 미지정 공통 조상 역탐색 (`findCommonAncestors`)

- 출발 팰이 비어 있고 목표 팰이 1종 이상일 때 각 목표에서 역방향 BFS(`computeReverseDistances`)를 수행해 목표와 가장 많이 겹치는 단일 시작 후보와 1종·2종·3종 최적 다중 시작 조합(`recommendedSets`)을 산출합니다.
- 보유 팰(`ownedPalIds`), 제외 팰(`excludedPalIds`), 보유 팰 전용 파트너(`allowedPartnerIds`), 동종 교배 전용 목표(`selfBreedOnlyTargets`)를 동일 제약 모델로 반영합니다.

## 4. 무개발자도구 진단 및 워커 프로토콜 (`src/workers/`)

모든 계산 요청은 `requestId`를 부여받고, 워커는 아래 상태 전이를 UI로 스트리밍합니다.

| 이벤트 종류 | 페이로드 핵심 필드 | UI 가시성 용도 |
|---|---|---|
| `PROGRESS` | `requestId`, `phase`, `percent`, `elapsedMs`, `visitedNodes`, `evaluatedEdges` | 로딩 중 정체감 제거 및 현재 탐색 단계 실시간 표시 |
| `RESULT` | `requestId`, `elapsedMs`, `solverMode`, `truncated`, `plans`, `bridges`, `unreachable` | 결과 요약, 정확해/근사해 여부, 잘림 경고 표시 |
| `ERROR` | `requestId`, `code`, `message`, `recoverable`, `hint` | 개발자도구 없이 실패 원인과 즉시 복구 행동 안내 |

- 워커 장애 대비: Web Worker 초기화 실패 시 오류 코드를 진단 바에 노출하고, 순수 엔진 폴백 실행 여부 또는 재시도 버튼을 제공합니다.
- 최신 요청 우선: 사용자가 입력을 연속 변경하면 이전 `requestId` 계산은 즉시 무시·취소 처리합니다.

## 5. 검증 및 회귀 전략

- 단위 테스트(`tests/engine/`):
  - `resolveChild`의 특수 교배, 성별 의존 조합, 일반 공식 반내림, 동점 인덱스 우선순위, 자기 교배 전용 판정 검증.
  - `buildTargetDag`의 사이클 제거, 여유 깊이 확장, 잘림 플래그 검증.
  - `solveMultiTarget`의 정확해(Steiner DP) vs 개별 최단 보존안 vs 허브 랭킹 및 도달 불가 부분 성공 검증.
- 정적 검증: `pnpm typecheck`, `pnpm lint`, `pnpm build`.
- 화면·디자인 검증: Impeccable 기계 감지기(`detect`) 및 실제 브라우저 렌더링 상태(빈 상태, 로딩 진행, 결과 비교, 도달 불가·오류 상태) 확인.

## 6. 공개 사이트 라우팅, 컨테이너 패키징 및 헬스체크

- 공개 App Router 구조(`src/app/`):
  - 공통 셸(`src/components/site/site-shell.tsx`, `site-header.tsx`, `site-footer.tsx`)이 `src/app/layout.tsx`에 결합되어 모든 공개 경로에 홈 링크 워드마크(`PalCalc`)와 4개 주 메뉴(`/` 교배 계산기, `/pals` 팰 도감, `/combinations` 특수 교배표, `/guide` 사용 안내)를 제공합니다.
  - 서버 전용 스냅샷 로더(`src/server/published-dataset.ts`, `server-only`)가 `public/data/` 발행 JSON과 `BreedingGraph`를 메모리 캐시로 읽어 `/pals`, `/pals/[id]`, `/combinations`, `/guide`를 서버에서 렌더링합니다.
  - `src/app/icon.svg`, `src/app/not-found.tsx`, `src/app/error.tsx`로 파비콘, 404, 런타임 오류 복구 경계를 제공합니다.
- `next.config.ts`는 `output: "standalone"`과 `images: { unoptimized: true }`를 사용하여 발행 스냅샷(`public/data/`)과 포트레이트 아이콘(`public/assets/pals/`)을 포함한 자기완결 런타임 이미지를 구성합니다.
- `Dockerfile`은 `node:22-alpine` 멀티스테이지 빌드로 비루트(`nextjs`) 사용자 환경에서 포트 `3000`으로 서버를 구동합니다.
- `GET /api/health`(`src/app/api/health/route.ts`)는 `public/data/manifest.json`의 버전·종 수·특수 조합 수·아이콘 수·SHA-256을 포함한 상태 JSON을 반환합니다.
