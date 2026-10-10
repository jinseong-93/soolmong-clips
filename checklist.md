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

완료 기준: fixture 글의 제품명·데이터시트·한줄평·꿀팁·해시태그가 수동 대조와 100% 일치

- [x] 작업 브랜치 `feat/ingest-parser`
- [x] fixture HTML 구조 분석 (컴포넌트·가로줄 구간·포맷 편차)
- [x] `packages/ingest` — `parsePost(html)` 순수 함수
- [x] `fetchPostHtml(postId, postsDir)` — 모바일 UA, 2초 간격, `posts/<글번호>/raw.html` 캐시
- [x] 쇼핑커넥트 판매처 이미지 — oglink 썸네일에서 추출 (네트워크 요청 없음)
- [x] 기댓값 `fixtures/expected/*.json` 7개 (HTML 을 읽고 손으로 작성)
- [x] 회귀 테스트 + 이상 입력 테스트 (★·☆, 5칸 아님, 서술형, 미지원 머리말)
- [x] fixture 밖 글(춘희 40)로 실제 요청·캐시·파싱 확인
- [ ] **사용자 확인**: 기댓값의 제품명 규칙 (`안동 진맥소주 40도`, `블랙서클 위스키`)
- [ ] (보류) 원고 텍스트 `manuscript.txt` 우선 읽기 — 아직 원고 파일이 없음. 첫 원고가 생기면 추가

