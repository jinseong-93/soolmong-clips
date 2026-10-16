// list 클립(제품 2~3개) 조립·검증 테스트 — 장면 순서, 원문 값 채우기, 제품별 게이지 인용 대조, 훅 제품명.
import { type ImageSlot, PostData } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { buildListScript, CTA_SNS, toSnsVariant } from "./build.ts";
import type { ListDraft } from "./draft.ts";
import { syllables, validateListScript } from "./validate.ts";

const gauge = (v: number[]) => ({
  title: "술몽 데이터시트", kind: "gauge" as const,
  items: ["부드러움", "스모키함", "가성비", "추천점수"].map((label, i) => ({ label, value: v[i]! })),
});
// 50 가쿠빈 vs 짐빔 (224309605436) 파싱 결과에서 필요한 부분
const post = PostData.parse({
  version: 1, postId: "224309605436", url: "https://m.blog.naver.com/soolmong/224309605436",
  title: "[위스키] 편의점 가성비 하이볼 위스키 추천 산토리 가쿠빈 짐빔 전격 비교", category: "whisky",
  products: [
    { name: "산토리 가쿠빈", nickname: "일본 하이볼의 오리지널 신화", verdict: "깔끔한 드라이함", datasheet: gauge([4, 1, 4, 4.5]) },
    { name: "짐빔 화이트", nickname: "미국 버번의 강렬한 달콤함", verdict: "달콤 쌉싸름", datasheet: gauge([3, 3, 5, 5]) },
  ],
  tips: [], hashtags: ["술몽", "산토리가쿠빈", "짐빔", "하이볼위스키추천", "편의점위스키", "가성비위스키"], images: [],
  shoppingLinks: [], experienced: false, hasDisclosure: false,
});
const text: ImageSlot = { source: "text_card", motion: "static" };
const slots = { hook: text, picks: [text, text] };

const good: ListDraft = {
  hook: { headline: "가쿠빈 vs 짐빔\n하이볼엔 뭘 살까?", narration: [{ say: "편의점 하이볼, 가쿠빈이냐 짐빔이냐 고민되죠?", show: "편의점 하이볼, 가쿠빈이냐 짐빔이냐 고민되죠?" }] },
  picks: [
    { nickname: "드라이한 하이볼 정석", narration: [
      { say: "산토리 가쿠빈은 드라이해서 부드러움 사 점,", show: "산토리 가쿠빈은 드라이해서 부드러움 4점," },
      { say: "야식 안주와 찰떡이에요.", show: "야식 안주와 찰떡이에요." },
    ] },
    { nickname: "달콤한 미국맛 버번", narration: [
      { say: "짐빔 화이트는 달콤한 버번,", show: "짐빔 화이트는 달콤한 버번," },
      { say: "가성비 오 점이에요.", show: "가성비 5점이에요." },
    ] },
  ],
  choice: { text: "깔끔하면 가쿠빈, 달콤하면 짐빔", narration: [{ say: "깔끔하면 가쿠빈, 달콤하면 짐빔이에요.", show: "깔끔하면 가쿠빈, 달콤하면 짐빔이에요." }] },
  meta: { title: "가쿠빈 vs 짐빔, 하이볼 위스키 고르기", description: "편의점 하이볼 위스키 두 병을 데이터시트로 비교했어요", tags: ["산토리가쿠빈", "짐빔", "하이볼위스키추천", "편의점위스키", "술몽"] },
};
const edit = (f: (d: ListDraft) => void): ListDraft => { const d = structuredClone(good); f(d); return d; };
const issues = (d: ListDraft) => validateListScript(post, buildListScript(post, d, slots), []);

describe("buildListScript", () => {
  const s = buildListScript(post, good, slots);

  it("훅 → 제품 카드 2개 → 술몽의 선택 → CTA, 이름·게이지는 원문 값", () => {
    expect(s.intent).toBe("list");
    expect(s.scenes.map((x) => x.kind)).toEqual(["hook", "pick", "pick", "verdict", "cta"]);
    const picks = s.scenes.filter((x) => x.kind === "pick");
    expect(picks.map((p) => [p.rank, p.name, p.items.map((i) => i.value)])).toEqual([
      [1, "산토리 가쿠빈", [4, 1, 4, 4.5]],
      [2, "짐빔 화이트", [3, 3, 5, 5]],
    ]);
    expect(s.scenes[3]).toMatchObject({ label: "술몽의 선택", text: "깔끔하면 가쿠빈, 달콤하면 짐빔" });
  });

  it("게이지형 데이터시트가 없는 제품이 있거나 제품이 4개면 멈춘다", () => {
    const noDs = PostData.parse({ ...post, products: [post.products[0], { name: "X" }] });
    expect(() => buildListScript(noDs, good, slots)).toThrow("게이지형");
    const four = PostData.parse({ ...post, products: [...post.products, ...post.products] });
    expect(() => buildListScript(four, good, slots)).toThrow("2~3개");
  });

  it("SNS 버전은 list 의도를 유지하고 CTA 만 프로필 링크로", () => {
    const sns = toSnsVariant(s, { hook: text, product: text });
    expect(sns.intent).toBe("list");
    expect(sns.scenes.at(-1)).toMatchObject({ variant: "profile", narration: [{ say: CTA_SNS }] });
  });
});

describe("validateListScript", () => {
  it("좋은 대본은 통과한다", () => {
    const says = buildListScript(post, good, slots).scenes.flatMap((x) => x.narration).map((x) => x.say).join("");
    expect(syllables(says)).toBeGreaterThanOrEqual(80);
    expect(issues(good)).toEqual([]);
  });

  it("다른 제품의 게이지 값이나 틀린 읽기를 잡는다", () => {
    expect(issues(edit((d) => { d.picks[0]!.narration[0]!.show = "산토리 가쿠빈은 깔끔하고 드라이해서 부드러움 3점,"; d.picks[0]!.narration[0]!.say = "산토리 가쿠빈은 깔끔하고 드라이해서 부드러움 삼 점,"; })))
      .toContainEqual(expect.stringContaining("1번(산토리 가쿠빈) 데이터시트에 3점"));
    expect(issues(edit((d) => { d.picks[1]!.narration[1]!.say = "가성비 사 점이에요."; })))
      .toContainEqual(expect.stringContaining("오점"));
  });

  it("제품 카드 자막의 제품명, 훅의 제품명을 확인한다", () => {
    expect(issues(edit((d) => { d.picks[1]!.narration[0] = { say: "짐빔은 옥수수의 달콤함이 살아 있고,", show: "짐빔은 옥수수의 달콤함이 살아 있고," }; })))
      .toContainEqual(expect.stringContaining('2번 제품 카드 자막에 제품명 "짐빔 화이트"'));
    expect(issues(edit((d) => { d.hook = { headline: "하이볼 위스키\n뭘 살까?", narration: [{ say: "편의점 하이볼 위스키, 뭘 사야 할지 고민되죠?", show: "편의점 하이볼 위스키, 뭘 사야 할지 고민되죠?" }] }; })))
      .toContainEqual(expect.stringContaining("훅(헤드라인이나 내레이션)에 제품명이 하나 이상"));
  });

  it("공통 검사(원문에 없는 숫자, 체험 표현)도 한다", () => {
    expect(issues(edit((d) => { d.choice.text = "12년 숙성이면 가쿠빈"; }))).toContainEqual(expect.stringContaining('원문에 없는 숫자 "12"'));
    expect(issues(edit((d) => { d.picks[1]!.narration[0] = { say: "짐빔 화이트는 마셔보니 달콤한 버번,", show: "짐빔 화이트는 마셔보니 달콤한 버번," }; })))
      .toContainEqual(expect.stringContaining("체험형이 아니므로"));
  });
});
