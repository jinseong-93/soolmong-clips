# 체크리스트

MVP 단계와 완료 기준은 계획서의 "MVP 단계와 완료 기준"을 따릅니다. 결정 이유는 `context-notes.md` 에 있습니다.

## 1단계 — 뼈대와 계약

완료 기준: 타입체크 통과, fixture 확보 (6개 → 7개로 변경, context-notes 참고)

- [x] git 초기화, 작업 브랜치 `feat/scaffold`
- [x] pnpm 설치 (전역 `npm i -g pnpm`)
- [x] fixture 후보 조사 (RSS·글 목록 API·조회수 순위)
- [x] fixture 7개 확정
- [x] `.gitignore`
- [x] 루트 `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`
- [x] `packages/schema` — PostData / ClipScript / RenderProps zod 스키마
- [x] fixture 7개 HTML 을 `fixtures/` 에 저장 + `fixtures/index.json`
- [x] 스키마 테스트 (vitest)
- [x] `pnpm typecheck`, `pnpm test` 통과
- [x] CLAUDE.md 상태·커맨드 갱신
- [x] DEVLOG, gitleaks, 커밋

## 2단계 — ingest 파서

- [ ] (1단계 끝나고 작성)
