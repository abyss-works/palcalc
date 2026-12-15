# AGENTS

팰월드 교배 계산기(`palcalc`) 저장소의 자기완결 개발·검증 가이드입니다.

## 개요

- 본 저장소는 단일 출발 팰 `A`에서 복수 목적지 팰 `B1..Bn`까지의 다단계 전체 교배 트리와 공통 중간 다리(브릿지 팰) 최적화를 핵심 기능으로 하는 Next.js 웹 애플리케이션입니다.
- 동작, 계산 계약, 데이터 스키마, UI 흐름 변경 시 코드와 함께 `docs/` 명세와 단위 테스트를 갱신합니다.
- 비밀값, 호스트 절대경로, 외부 트래커 이슈 키, 타 프로젝트 맥락을 저장소 파일이나 커밋 메시지에 남기지 않습니다.

## 검증 명령

변경 후 아래 검증 명령을 실행하고 실제 결과를 확인합니다.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

- 검증을 실행하지 않고 완료나 통과를 보고하지 않습니다.
- 계산 엔진(`src/engine/`) 변경 시 결정론적 교배 규칙, 도달 불가 판정, 공통 다리 파레토 탐색 회귀 테스트를 반드시 통과해야 합니다.

## 아키텍처와 계층 경계

- 3개 실행 경계와 단방향 의존성을 유지합니다.
  - 오프라인 수집 유틸리티(`scripts/data-pipeline/`) -> 정본 SQLite DB(`data/palcalc.db`, Drizzle ORM) -> 정적 스냅샷 발행(`public/data/`) 및 서버 전용 계층(`src/server/`, `src/app/api/`).
  - 브라우저 실행 경로: `src/app/`(페이지·UI) -> `src/workers/`(브라우저 계산 워커) -> `src/engine/`(순수 교배 그래프·탐색 알고리즘) -> `src/data/`(발행 스냅샷 로더·스키마).
- `src/engine/`은 React, DOM, Next.js 런타임에 의존하지 않는 순수 TypeScript 모듈로 유지하고, SQLite·Drizzle 드라이버는 브라우저 번들에 포함하지 않습니다.
- 교배 데이터는 1회성 하드코딩을 금지하고, 오프라인 수집 파이프라인과 정본 SQLite DB에서 검증·발행한 스냅샷을 단일 정본으로 사용합니다.
- 규칙·계약·디자인·UX 정본은 `docs/requirements.md`, `docs/architecture.md`, `DESIGN.md`, `UI-UX.md`를 유지합니다.

## 디렉터리 경계

- 쓰기 가능: `src/`, `tests/`, `docs/`, `scripts/`, `DESIGN.md`, 설정 파일(`package.json`, `tsconfig.json`, `next.config.ts` 등).
- 보호 대상: `pnpm-lock.yaml`(의존성 변경 목적이 있을 때만 수정), 생성 산출물(`.next/`, `out/`).
- 민감 파일: `.env`, `.env.*`, `*.secret.env`, 인증 키 파일은 출력·인용·커밋을 금지합니다.

## 브랜치와 커밋 규칙

- 초기 커밋 이후에는 `main`, `master`, `dev`에 직접 커밋하지 않고 작업 브랜치(`feat/`, `fix/`, `docs/`, `refactor/`, `chore/`)를 분기합니다.
- 프리뷰 및 개발 통합 브랜치는 `dev`입니다. `main` 릴리즈 브랜치 생성·병합·푸시는 사용자 명시 릴리즈 지시 시에만 수행하며, `.githooks/pre-push`가 무단 `main`/`master`/`release/*` 푸시를 차단합니다.
- 커밋 메시지는 Conventional Commits(`type(scope): summary`)를 따르고 자동 `Co-authored-by:` 서명을 금지합니다.
- 로컬 Git 훅 활성화: `git config core.hooksPath .githooks`.
