# DEVLOG

## 2026-10-10 — 파서 회귀 테스트용 fixture 7개 추가

- 무엇을: 술몽 글 7개의 모바일 HTML(2026-10-10 수집)과 선정 이유·조회수를 담은 `fixtures/index.json` 추가
- 왜: 2단계 파서를 네이버에 매번 요청하지 않고 고정된 원문으로 검증하려고
- 트레이드오프: 계획서의 6개에 다제품 글(커클랜드) 1개를 더함. HTML 을 그대로 커밋해 약 650KB 가 저장소에 들어감

## 2026-10-10 — pnpm 모노레포와 schema 패키지 구성

- 무엇을: pnpm workspace, 공통 tsconfig, `@soolmong/schema` 에 PostData·ClipScript·RenderProps zod 스키마와 계약 테스트 8개 추가
- 왜: 모듈 간 계약을 제일 먼저 고정해야 ingest·script·render 를 독립적으로 만들 수 있어서
- 트레이드오프: PostData 를 처음부터 `products[]` 로 만들어 단독 리뷰에도 배열을 씀. 데이터시트 항목명은 글마다 달라 enum 대신 문자열로 받으므로 오타를 타입으로 잡지 못함

## 2026-10-10 — 프로젝트 문서와 작업 규칙 정리

- 무엇을: 다른 프로젝트에서 쓰던 CLAUDE.md 를 술몽쇼츠에 맞게 다시 쓰고, 계획서·soolmong-rules 스킬·checklist·context-notes 를 저장소에 넣음
- 왜: 다음 세션이 결정(다제품 글 처리, 수익 분기 규칙, fixture 선정)을 다시 추론하지 않게 하려고
- 트레이드오프: 계획서와 달라진 규칙(fixture 7개, 링크 없는 전통주는 review)은 계획서를 고치지 않고 context-notes 에만 기록함. 계획서는 원본으로 남김
