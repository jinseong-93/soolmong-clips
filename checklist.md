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


## 3단계 — 이미지 라이브러리

완료 기준: 테스트 글에 쓸 이미지가 모두 라이브러리에 있고 금지 이미지가 등록됨

- [x] 작업 브랜치 `feat/image-library`
- [x] `scripts/collect-images.ts` — 글 이미지(원본 해상도)·전통주 판매처 이미지를 `library/_inbox/<글번호>/` 로
- [x] fixture 7개 글 15장 수집, 직접 보고 분류 (실사 6 / 무드컷 7 / 판매처 2)
- [x] `library/index.json` (schema `LibraryIndex`), 파일을 photos·mood·shopping 으로 이동
- [x] 금지 이미지 — 아이리쉬 위스키 글(224213604122) 4장 `library/blocked.json` 등록
- [x] 라이브러리 검증 테스트
- [x] **사용자 확인**: `status: review` 4장 (커클랜드 무드컷 2, 음 리슬링 병 사진, 진맥소주 식탁 사진) → 4장 모두 ok
- [ ] (MVP 이후) 블로그 113개 전체 이미지 일괄 분류
- [x] **사용자**: 판매처에 상품 이미지 사용 허락 문의 (진도홍주, 진맥소주) → 허락 받음 (2026-10-12)

## 4단계 — Remotion 템플릿 1종

완료 기준: Studio 미리보기, 1080×1920 30초 렌더, "이 정도면 올린다" 수준

- [x] 작업 브랜치 `feat/render-template`
- [x] Remotion 공식 스킬 설치, 라이선스 확인 (개인 무료·상업 가능)
- [x] `packages/render` 뼈대 — Remotion 4 + Studio, `card-v1` 컴포지션이 `RenderProps` 를 입력으로 받음
- [x] Pretendard 로컬 폰트
- [x] 샘플 2개 — 진맥소주(store_pick), 수이진(review). 손으로 쓴 `ClipScript` 장면 + 맥 `say` 임시 오디오 → `props.json`
- [x] 장면 5종 (훅·제품·데이터시트·한줄평·CTA), 카드 전환
- [x] 데이터시트 게이지 — `cue` 프레임에 하나씩 채움
- [x] 단어 하이라이트 자막, 하단 진행 바
- [x] 사진 줌·패닝 (`motion`), 3:4 원본은 흐린 배경 + 카드
- [x] 팔레트 3안(밤술·한지·보틀그린) Studio 비교 → **사용자 선택: 밤술** → CLAUDE.md 에 기록
- [x] 1080×1920 렌더 (`jobs/<글번호>/sample.mp4`, 20.1초·21.2초), 사용자 확인 완료
- [x] typecheck·test, DEV_LOG, 커밋

## 5단계 — TTS + 정렬 ✅ (2026-10-11)

- [x] 작업 브랜치 `feat/tts`
- [x] Azure Speech 리소스, `.env` 키 확인 (음성 목록 API 200). 2026-10-11 확인 결과 F0 가 아니라 Foundry `AIServices` S0
- [x] 음성 비교 → **사용자 선택: `ko-KR-InJoonNeural`, 속도 +20%**
- [x] 스키마 `Timing` (`timing.json`) — 단어 `{ text, startMs, endMs, segment }`, `durationMs`
- [x] `packages/tts` Azure 어댑터 — SSML 한 번 합성, 구간마다 bookmark, 구간·장면 사이 break
- [x] 실제 이벤트로 단위 확인 (audioOffset·duration 틱/ms) → `docs/troubleshooting/azure-word-boundary.md`
- [x] 순수 함수 테스트 (SSML 이스케이프, 틱→ms, 단어→구간 배정)
- [x] `timing.json` → `RenderProps` 변환 (say 단어 → show 자막 매핑, cue 프레임)
- [x] 샘플 생성 스크립트를 Azure TTS + `buildRenderProps` 로 교체
- [x] 샘플 2개 InJoon 으로 재생성, 하이라이트 ±100ms 사용자 확인
- [x] 길이: 128음절이 28.0초 → 사용자 결정: 대본 110~130음절 (아래 항목에서 100~120 으로 다시 바뀜)
- [x] 음절 상한 재확인: 실측 117음절=28.0초 → **사용자 결정: 최대한 짧게.** 100~120음절 + 쉼 축소(50/200/500ms) → 117음절 27.2초
- [x] 사용자 요청으로 80~100음절로 더 줄임. 샘플 대본 축약 → 진맥소주 94음절 23.7초, 수이진 82음절 22.8초
- [x] 사용자 확인: 자막 하이라이트·쉼·축약 대본 "괜찮아 보인다"
- [x] 장면 순서 변경 (한줄평 → 데이터시트 → CTA). 샘플 확인 후 CLAUDE.md·스킬 반영
- [x] (8단계) 상업적 사용 여부 → 리소스가 처음부터 S0(유료)로 확인되어 해결. 다시 만들 음성 없음

## 6단계 — 대본 생성 ✅ (2026-10-11)

완료 기준(계획서, 2026-10-11 조정): fixture 6개 글(다제품 커클랜드 제외) 스키마 통과, 한글 80~100음절, 데이터시트 값 원문 일치, 음주 권유 없음, 훅 비중복.

- [x] 작업 브랜치 `feat/script`
- [x] **사용자 결정**: LLM 은 내레이션만 (훅 문구·내레이션·업로드 제목/설명). 사실 필드·CTA·cue 는 코드가 post.json 에서
- [x] **사용자 결정**: 이미지 슬롯은 규칙대로 자동 선택 (`packages/assets`)
- [x] `packages/assets` — `selectSlots(post, intent, index, blocked)` → 훅 배경·제품 이미지. 테스트(library 밖·blocked·review 거부, 우선순위)
- [x] `packages/script` — LLM 출력 스키마 `ScriptDraft`, `buildClipScript(post, draft, slots)` 조립
- [x] 검증 `validateScript` — 음절 80~100, 데이터시트 값(say·show), 원문에 없는 숫자, 가격, 음주 권유, 체험 표현(experienced), 훅 중복, 장면 순서. 테스트
- [x] 생성 `generateScript` — 스킬 2·3장을 프롬프트로, Claude 구조화 출력, 검증 실패 시 이유를 붙여 최대 2회 재시도, 끝내 실패하면 멈춤
- [x] **사용자**: `.env` 에 `ANTHROPIC_API_KEY`
- [x] 실행 스크립트 `scripts/make-script.ts`
- [x] fixture 6개로 실제 생성 → 6개 모두 첫 시도 통과 (93~99음절)
- [x] 생성 결과를 사람이 읽고 발견한 문제 3개 수정 — 설명의 대가성 문구(LLM 금지, 7단계 코드가 공식 문구), 훅 제품명 검사, 구간 끝 문장부호 보정
- [x] 진맥소주·수이진 생성 대본으로 TTS·props → 장면 프레임 확인 (26.2초, 25.3초)
- [x] 사용자 피드백: 데이터시트 항목 사이 텀이 김 → 항목 사이 쉼표로 (약 2초 단축)
- [x] **사용자**: Studio 에서 생성 대본 2편 확인 → "좋다", 6단계 완료

## 7단계 — CLI 관통 (`clip make`) ✅ (2026-10-11)

완료 기준(계획서): 6개 글을 명령 한 줄로 생성, 사람 개입은 이미지 슬롯 확인 정도.

- [x] `main` 에 4~6단계 fast-forward, 작업 브랜치 `feat/cli`
- [x] render 에 범용 컴포지션 `card-v1` (입력 `{ postId }`) → `--props` 로 아무 글이나 렌더되는지 실제 확인
- [x] `packages/cli` — `clip make <글번호|URL> [--from=<단계>]`. 단계 ingest → script → tts → render → upload
  - `--from` 없으면 산출물이 없는 첫 단계부터, 있으면 그 단계부터 강제로
  - ingest: 다제품 글·서술형 데이터시트는 post.json 만 남기고 멈춤
  - tts: 오디오가 15~30초를 벗어나면 렌더하지 않고 멈춤
  - render: `props.json` → `npx remotion render ... card-v1 out.mp4 --props`
  - upload: `upload.md`, `library/hooks.jsonl` 에 훅 기록, `library/usage.jsonl` 에 이미지 사용 기록
- [x] 무드컷 최근 사용분 재선택 금지 (다른 글에서 최근 10편 안에 쓴 무드컷 제외)
- [x] `upload.md` — 제목, 설명(대가성 문구 → 요약 → 블로그 URL → 이미지 출처), 태그, 상품 태그 정보. 테스트
- [x] 루트 `pnpm clip make <글번호>`
- [x] fixture 6개를 `clip make` 한 줄로 끝까지 → 6편 모두 out.mp4·upload.md (22.3~23.9초, 대본 모두 1회 통과). 커클랜드(다제품)는 post.json 만 남기고 멈춤
- [x] **사용자**: out.mp4 6편 확인 → 7단계 완료
- [x] 영상 안 대가성 표시: 상품 태그 클립 네이버 버전의 첫 장면·CTA 장면 상단에 "광고 · 쇼핑 커넥트 판매 수수료를 받습니다" (2026-10-12, 진맥소주·진도홍주 재렌더)
- [ ] (8단계로 넘김) **사용자**: 클립 대가성 문구 확정 (지금은 블로그 문구에서 "포스팅"→"영상", `packages/cli/src/upload.ts`)

## 8단계 준비 — 다중 플랫폼 (네이버 클립 + 유튜브 쇼츠 + 인스타 릴스 + 틱톡)

- [x] **사용자 결정**: 플랫폼은 가능한 전부(쇼츠·릴스·틱톡), SNS CTA 는 "프로필 링크", 2버전은 상품 태그 클립만
- [x] `script` — `toSnsVariant(script, slots)`: CTA·수익 분기를 블로그형으로, 판매처 이미지 슬롯을 다른 이미지로. 테스트
- [x] `render` — 컴포지션 입력 `{ postId, variant? }` → `jobs/<글번호>/sns/props.json`
- [x] `cli` — store_pick 이면 tts·render 단계에서 `jobs/<글번호>/sns/` 도 함께 생성
- [x] `upload.md` — 플랫폼별 섹션(네이버·쇼츠·릴스·틱톡), 어느 영상 파일을 올리는지 표시. 테스트
- [x] 진맥소주·진도홍주 `--from=tts` 로 두 버전 생성, review 4편은 `--from=upload` 로 upload.md 갱신
- [x] 발견·수정: SNS 버전 CTA 카드가 "블로그에서 ↓" 로 음성과 어긋남 → CTA 변형 `profile` 추가. 판매처 대신 넣은 이미지가 훅과 같으면 텍스트 카드
- [x] **사용자 결정**: review 클립도 SNS 버전 (CTA 만 프로필 링크)
- [x] review 4편 `--from=tts` 로 SNS 버전 생성 → 6편 모두 두 버전 (SNS 22.7~24.2초)
- [ ] **사용자**: 두 버전 영상 확인

## 8단계 — 실전 업로드

완료 기준(계획서): 2~3편 업로드 후 블로그 유입·상품 태그 클릭 확인.

- [x] Azure 상업 사용: 리소스가 처음부터 S0 로 확인 (해결)
- [x] AI 활용 표시: 끈다 (사용자 결정)
- [x] 다중 플랫폼: 모든 클립 네이버용·SNS용 두 버전, 플랫폼별 upload.md, `main` 푸시
- [x] 업로드 절차와 기록표 `docs/uploads.md`
- [x] **사용자**: 첫 업로드 목록 확정 — 블랙서클 → 수이진 → 일품진로 → 진맥소주, 하루 한 편 (`docs/uploads.md`)
- [x] **사용자**: 네 플랫폼 계정 준비 (2026-10-12). 틱톡은 프로필 링크 없이 소개글 검색 안내
- [ ] **사용자**: 플랫폼별 주류 정책 확인 (업로드 화면에서)
- [ ] **사용자**: 업로드, `docs/uploads.md` 에 링크 기록
- [ ] D+7, D+14 숫자 기록 → 판단(원고 방향, 플랫폼 우선순위)

## 대시보드 (`pnpm clip ui`, 로컬 전용)

원고 목록 → 영상 만들기 → 미리보기 → 플랫폼별 반자동 업로드와 기록을 한 화면에서 합니다.

- [x] **사용자 결정**: 로컬 전용 웹 서버 허용, 업로드는 반자동 먼저, 원고 목록은 post-list md → `posts/index.json`
- [x] `scripts/import-post-list.ts` — post-list md → `posts/index.json`. 테스트
- [x] `cli/src/ui/data.ts` — 글 목록 + 제작 상태(jobs/) + 업로드 기록(`docs/uploads.json`) 합치기, `upload.md` 섹션 파싱. 테스트
- [x] `cli/src/ui/server.ts` — 127.0.0.1 전용. 목록 API, `clip make` 자식 프로세스 실행과 로그, 영상(Range), Finder 에서 보기, 업로드 기록 저장
- [x] `cli/src/ui/index.html` — 목록(필터·상태), 상세(영상 두 버전, 생성 로그), 플랫폼 버튼(복사·업로드 페이지·완료 기록)
- [x] `clip ui` 명령, CLAUDE.md 에 로컬 웹 서버 예외와 커맨드 기록
- [x] 브라우저로 확인: 목록·필터, 기존 영상 재생, 업로드 기록 저장·삭제, 생성 실행·실패 로그(술 입문 가이드, ingest 에서 멈춤)
- [x] 업로드용 사본 `jobs/_업로드/<제품명>/` (파일 이름으로 네이버·SNS 구분), Finder 버튼이 사본을 열도록
- [ ] 새 단독 리뷰 글 1편을 화면에서 끝까지 생성 (API 비용이 들어 사용자가 고른 글로)
- [ ] **사용자**: 네이버 클립 PC 업로드 페이지 주소 (모르면 앱 업로드)

## 다음 작업 (첫 업로드 이후)

- [ ] 1제품 전통주 글 클립: 103 가무치, 112 춘희40, 66 마깨주 막걸리 (대시보드에서 생성)
- [ ] 첫 업로드 D+7 반응 확인 → 다음 후보 다시 고르기
- [ ] (12월) 다제품 글을 제품마다 클립 1편으로: 파서 제품별 분리, 설 선물 시즌 대상. 시작 전 계획·체크리스트 작성

## 인스타 자동 업로드 (대시보드 버튼, 페이스북 로그인 방식)

목표: 대시보드 인스타 카드의 버튼 하나로 SNS 버전 영상 + 캡션을 릴스로 게시하고, 링크를 `docs/uploads.json` 에 자동 기록합니다.

**사용자 준비 (로그인·가입·승인은 사용자가 직접)**
- [ ] 페이스북 가입
- [ ] 페이스북 페이지 "술몽" 만들기
- [ ] 인스타 프로페셔널 계정을 페이지에 연결
- [ ] Meta for Developers 가입, 앱 만들기 (Facebook Login for Business, 인스타 콘텐츠 게시 권한)
- [ ] 액세스 토큰 발급 → `.env` 에 직접 넣기 (`META_ACCESS_TOKEN`, `IG_USER_ID`). 채팅에 붙여 넣지 않음

**구현**
- [ ] 문서 재확인: 토큰 종류·만료, 릴스 커버(`thumb_offset`), AI 레이블을 API 로 붙일 수 있는지
- [ ] `cli/src/publish/instagram.ts` — 컨테이너 생성(resumable, REELS) → rupload 업로드 → 상태 확인(FINISHED) → media_publish → permalink. 순수 부분 테스트
- [ ] 서버 API + 인스타 카드 "자동 업로드" 버튼 (두 번 눌러 확인, 진행 표시, 성공 시 링크 자동 기록)
- [ ] 실제 게시로 확인 (계획된 업로드 한 편으로. 테스트용 게시물은 만들지 않음)

## 대시보드 사진 확인 화면 (2026-10-14)

목표: 다른 PC 에서도 Claude 없이 글 사진을 받아 검수·등록하고 영상까지 만듭니다. 검수(사람 확인)는 남깁니다.

- [x] `collect-images.ts` manifest 에 글의 제품명 목록 추가 (실물·판매처 사진의 product)
- [x] `ui/photos.ts` — 이미지 크기 읽기(png·jpeg·gif·webp), 등록 계획(복사 경로·index·blocked 항목) 순수 함수 + 테스트
- [x] 서버 API: 사진 목록, 사진 가져오기(collect-images 실행), 등록, `_inbox` 이미지 서빙
- [x] 화면: 사진 카드(가져오기 → 장마다 건너뛰기·실물 사진·무드컷·판매처·금지 → 등록 / 등록하고 영상 만들기)
- [x] 브라우저로 확인 (등록 없이 화면·가져오기만. 실제 등록은 사용자가 고른 글로)
- [x] 문서: CLAUDE.md 커맨드, context-notes, DEV_LOG
- [ ] **사용자**: 가무치(103) 사진 2장 확인·등록 → 영상 만들기 (사진은 받아 둠)

## 다제품 클립 `list` (2~3개를 한 편에, 2026-10-16)

목표: 제품마다 📝 게이지 데이터시트가 있는 와인·위스키 다제품 글(5월 말 이후 형식)을 한 편으로 만듭니다. 첫 대상은 50 가쿠빈 vs 짐빔(224309605436). 초기 형식 글(데이터시트 없음)은 2단계입니다.

장면: 훅 → 제품 카드 N개(번호·별명·제품명·게이지 전부, 사진 있으면 사진) → 술몽의 선택(누구에게 어떤 제품) → CTA

- [x] schema: `pick` 장면, verdict 라벨 "술몽의 선택", `list` 의 장면 수 N+3
- [x] assets: list 슬롯 (훅 = 기존 규칙, 제품 카드 = 그 글·그 제품의 실물 사진, 없으면 텍스트)
- [x] script: ListDraft·buildListScript·validateListScript(제품별 게이지 인용 대조, 공통 검사 재사용)·프롬프트 + 테스트
- [x] render: Pick 카드 컴포넌트. Studio 스틸로 눈 확인
- [x] cli: ingest 1~3개 허용(4개 이상은 멈춤), 업로드 이름·이미지 출처·사용 기록에 pick 반영
- [x] 스킬 3장에 list 대본 규칙 추가
- [x] 가쿠빈 vs 짐빔 실제 생성(API 비용 수십 원) → 길이·화면 확인
- [ ] **사용자**: 가쿠빈 vs 짐빔 업로드 (리뷰 설정과 같음, 상품 태그 없음)
- [ ] 2단계: 초기 형식 글(데이터시트 없음) 파서·게이지 없는 카드

## 영상 만들기 전에 그 글 사진 자동 확인 (2026-10-19)

목표: 영상은 그 글 원고의 사진을 먼저 씁니다. 영상 만들기를 누르면 사진을 받고 Claude 가 분류를 제안하고, 사람은 확인 클릭 한 번만 합니다. 다른 글 사진으로 조용히 넘어가지 않습니다.

- [x] 가쿠빈 vs 짐빔 무드컷 2장 등록, 영상 다시 생성 (훅이 그 글 사진으로)
- [x] `ui/suggest.ts` — 썸네일(w966·w640)을 받아 Claude 에 보내 장마다 종류·제품·근거 제안. 제안 정리(파일 종류별 허용 값, 제품명 목록 밖은 비움) 순수 함수 + 테스트
- [x] `_inbox/<글번호>/review.json` — 확인 완료 여부와 제안 저장 (manifest 는 collect 가 다시 씀)
- [x] 서버: 영상 만들기 전에 사진 받기 → 확인 전 사진이 있으면 제안 만들고 409 로 멈춤. 등록 0장(전부 건너뛰기)도 확인 완료로
- [x] 화면: 제안으로 선택 칸 미리 채우기, 근거 표시, "확인 완료" 버튼
- [x] CLI: 그 글 등록 사진이 없으면 공용 무드컷·글자 카드를 쓴다고 출력
- [x] 페이머스 그라우스(61) 글로 확인 (라벨 재현 AI 이미지를 금지로 제안하는지)
