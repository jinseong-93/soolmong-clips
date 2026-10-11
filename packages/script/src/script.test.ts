// 대본 조립·검증 테스트 — 데이터시트 값 대조, 음절 수, 원문에 없는 숫자, 가격, 음주 권유, 체험 표현, 훅 중복, 태그.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type ImageSlot, PostData } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { buildClipScript, CTA_SNS, intentOf, toSnsVariant } from "./build.ts";
import type { ScriptDraft } from "./draft.ts";
import { gaugeSay, similarity, validateScript } from "./validate.ts";

const expected = JSON.parse(readFileSync(join(import.meta.dirname, "../../../fixtures/expected/224423759599.json"), "utf8"));
// fixtures/expected 의 진맥소주 값 + 파서가 주는 나머지 필드
const post = PostData.parse({
  version: 1, postId: "224423759599", url: "https://m.blog.naver.com/soolmong/224423759599", title: "안동 진맥소주 40도 후기",
  category: "traditional", products: expected.products, tips: [], hashtags: expected.hashtags, images: [],
  shoppingLinks: expected.shoppingLinks.map((url: string) => ({ url })), experienced: true, hasDisclosure: true,
});
const slot: ImageSlot = { source: "text_card", motion: "static" };
const slots = { hook: slot, product: slot };

// 4단계 샘플 대본(94음절)과 같은 내용
const good: ScriptDraft = {
  hook: { headline: "안동 진맥소주\n40도인데 순한 소주?", narration: [{ say: "사십 도인데 목넘김이 순한 소주, 아세요?", show: "40도인데 목넘김이 순한 소주, 아세요?" }] },
  product: {
    nickname: "밀로 빚은 증류식 소주", positioning: "통밀의 고소함을 담은 우리 증류주",
    narration: [{ say: "안동 진맥소주 사십 도.", show: "안동 진맥소주 40도." }, { say: "통밀로 빚은 증류식 소주예요.", show: "통밀로 빚은 증류식 소주예요." }],
  },
  verdict: { text: "밀로 만든 우리 위스키", narration: [{ say: "밀로 만든 우리 위스키 같은 술이에요.", show: "밀로 만든 우리 위스키 같은 술이에요." }] },
  datasheet: [
    { say: "마셔보니 부드러움 사 점,", show: "마셔보니 부드러움 4점," },
    { say: "통밀 고소함 사 점,", show: "통밀 고소함 4점," },
    { say: "도수 오 점,", show: "도수 5점," },
    { say: "가성비 삼 점.", show: "가성비 3점." },
  ],
  meta: { title: "40도인데 순한 소주, 안동 진맥소주", description: "통밀로 빚은 증류식 소주 데이터시트", tags: ["안동진맥소주", "진맥소주", "전통주", "증류식소주", "술몽"] },
};
const edit = (f: (d: ScriptDraft) => void): ScriptDraft => { const d = structuredClone(good); f(d); return d; };
const issues = (d: ScriptDraft, p = post, hooks: string[] = []) => validateScript(p, buildClipScript(p, d, slots), hooks);

describe("buildClipScript", () => {
  const s = buildClipScript(post, good, slots);
  it("사실 필드는 원문에서 채운다", () => {
    expect(s.intent).toBe("store_pick");
    expect(s.monetization).toEqual({ mode: "shopping_tag", productTagHint: "안동 진맥소주 40도" });
    const ds = s.scenes.find((x) => x.kind === "datasheet")!;
    expect(ds.kind === "datasheet" && ds.items.map((i) => i.value)).toEqual([4, 4, 5, 3]);
    expect(ds.narration.map((n) => n.cue)).toEqual(["gauge:0", "gauge:1", "gauge:2", "gauge:3"]);
    expect(s.scenes.at(-1)!.narration).toEqual([{ say: "구매 링크는 상품 태그에서 확인하세요." }]);
  });
  it("끝에 문장부호가 없으면 장면 안은 쉼표, 장면 끝은 마침표를 붙인다", () => {
    const d = structuredClone(good);
    d.datasheet = d.datasheet.map((x) => ({ say: x.say.replace(/[,.]$/, ""), show: x.show.replace(/[,.]$/, "") }));
    const ds = buildClipScript(post, d, slots).scenes.find((x) => x.kind === "datasheet")!;
    expect(ds.narration.map((n) => n.show)).toEqual(["마셔보니 부드러움 4점,", "통밀 고소함 4점,", "도수 5점,", "가성비 3점."]);
    expect(ds.narration[3]!.say).toBe("가성비 삼 점.");
  });

  it("데이터시트는 마지막 항목만 빼고 쉼표로 잇는다", () => {
    const d = structuredClone(good);
    d.datasheet = d.datasheet.map((x) => ({ say: x.say.replace(/,$/, "."), show: x.show.replace(/,$/, ".") }));
    const ds = buildClipScript(post, d, slots).scenes.find((x) => x.kind === "datasheet")!;
    expect(ds.narration.map((n) => n.say)).toEqual(["마셔보니 부드러움 사 점,", "통밀 고소함 사 점,", "도수 오 점,", "가성비 삼 점."]);
  });

  it("show 가 say 와 같으면 생략한다", () => {
    expect(s.scenes[1]!.narration[1]).toEqual({ say: "통밀로 빚은 증류식 소주예요." });
  });
  it("쇼핑 링크 없는 전통주는 review", () => {
    expect(intentOf({ ...post, shoppingLinks: [] })).toBe("review");
  });
});

describe("validateScript", () => {
  it("샘플 대본은 통과한다", () => expect(issues(good)).toEqual([]));

  it("데이터시트 값이 원문과 다르면 잡는다 (자막·읽기 각각)", () => {
    const r = issues(edit((d) => { d.datasheet[3] = { say: "가성비 사 점.", show: "가성비 3점." }; }));
    expect(r.join()).toContain("4번(가성비) 읽기");
    const r2 = issues(edit((d) => { d.datasheet[0] = { say: "마셔보니 부드러움 사 점,", show: "마셔보니 부드러움 4.5점," }; }));
    expect(r2.join()).toContain("1번(부드러움) 자막");
  });

  it("4점인데 '사 점 오' 로 읽으면 잡는다", () => {
    expect(issues(edit((d) => { d.datasheet[1] = { say: "통밀 고소함 사 점 오,", show: "통밀 고소함 4점," }; })).join()).toContain("2번");
    expect(gaugeSay(4.5)).toBe("사점오");
  });

  it("음절 수가 범위를 벗어나면 잡는다", () => {
    expect(issues(edit((d) => { d.verdict.narration[0]!.say = "밀로 만든 우리 위스키 같은 술이고 향도 정말 좋고 목넘김도 부드럽고 선물하기에도 좋은 그런 술이에요."; })).join()).toContain("음절");
  });

  it("원문에 없는 숫자를 잡는다", () => {
    expect(issues(edit((d) => { d.product.narration[1] = { say: "삼 년 숙성한 증류식 소주예요.", show: "3년 숙성한 증류식 소주예요." }; })).join()).toContain('"3"');
  });

  it("정확한 가격은 잡고 '만원대' 는 허용한다", () => {
    expect(issues(edit((d) => { d.verdict.text = "29,000원 위스키"; })).join()).toContain("가격");
    expect(issues(edit((d) => { d.verdict.narration[0]!.say = "삼만 원에 이 맛이라니 우리 위스키 같아요."; })).join()).toContain("가격");
    expect(issues(edit((d) => { d.verdict.text = "만원대 우리 위스키"; })).join()).not.toContain("가격");
  });

  it("음주 권유를 잡는다", () => {
    expect(issues(edit((d) => { d.verdict.narration[0]!.say = "밀로 만든 위스키 같아요, 한 잔 하세요."; })).join()).toContain("음주");
  });

  it("체험형이 아닌 글에서 '마셔보니' 를 잡는다", () => {
    expect(issues(good, { ...post, experienced: false }).join()).toContain("체험형");
  });

  it("과거 훅과 비슷하면 잡는다", () => {
    expect(issues(good, post, ["사십 도인데 목넘김이 순한 소주, 들어보셨어요?"]).join()).toContain("과거 훅");
    expect(similarity("편의점에서 이거 집으면 실패 없어요", "사십 도인데 순한 소주")).toBeLessThan(0.5);
  });

  it("원문 해시태그에 없는 태그와 술몽 누락을 잡는다", () => {
    const r = issues(edit((d) => { d.meta.tags = ["안동진맥소주", "진맥소주", "전통주", "증류식소주", "고량주"]; }));
    expect(r.join()).toContain('"술몽"');
    expect(r.join()).toContain('"고량주"');
  });

  it("훅에 제품명이 없으면 잡는다 (끝의 도수 표기는 빼고 본다)", () => {
    expect(issues(edit((d) => { d.hook = { headline: "40도인데\n순한 소주?", narration: [{ say: "사십 도인데 목넘김이 순한 소주, 아세요?", show: "40도인데 목넘김이 순한 소주, 아세요?" }] }; })).join()).toContain("훅");
    expect(issues(edit((d) => { d.hook.headline = "안동 진맥소주\n아세요?"; }))).toEqual([]);
  });

  it("설명에 대가성 문구를 쓰면 잡는다", () => {
    expect(issues(edit((d) => { d.meta.description = "이 클립은 쇼핑커넥트 활동으로 수수료를 받습니다. 통밀 소주"; })).join()).toContain("대가성");
  });

  it("제품 소개에 제품명이 없으면 잡는다", () => {
    expect(issues(edit((d) => { d.product.narration[0] = { say: "안동 진맥소주.", show: "안동 진맥소주." }; })).join()).toContain("제품명");
  });
});

describe("toSnsVariant", () => {
  const shop: ImageSlot = { source: "shopping", ref: "library/shopping/p/a.png", motion: "pan-left" };
  const mood: ImageSlot = { source: "mood", ref: "library/mood/traditional/b.png", motion: "zoom-out" };
  const naver = buildClipScript(post, good, { hook: slot, product: shop });
  const sns = toSnsVariant(naver, { hook: slot, product: mood });

  it("CTA·수익 분기를 블로그형으로 바꾸고 대본은 그대로 둔다", () => {
    expect(sns.intent).toBe("review");
    expect(sns.monetization).toEqual({ mode: "blog_link", blogUrl: naver.source.url });
    expect(sns.scenes.at(-1)).toMatchObject({ kind: "cta", variant: "profile", narration: [{ say: CTA_SNS }] });
    expect(sns.scenes.slice(0, 4).map((s) => s.narration)).toEqual(naver.scenes.slice(0, 4).map((s) => s.narration));
  });
  it("판매처 이미지만 SNS 슬롯으로 바꾼다", () => {
    const p = sns.scenes.find((s) => s.kind === "product")!;
    expect(p.kind === "product" && p.image).toEqual(mood);
    const h = sns.scenes.find((s) => s.kind === "hook")!;
    expect(h.kind === "hook" && h.bg).toEqual(slot);
  });
  it("바꿔 넣을 이미지가 훅과 같으면 텍스트 카드로 둔다", () => {
    const n = buildClipScript(post, good, { hook: mood, product: shop });
    const p = toSnsVariant(n, { hook: slot, product: mood }).scenes.find((s) => s.kind === "product")!;
    expect(p.kind === "product" && p.image).toEqual({ source: "text_card", motion: "static" });
  });

  it("review 클립도 CTA 만 프로필 링크로 바꾼다", () => {
    const review = buildClipScript({ ...post, shoppingLinks: [] }, good, slots);
    const v = toSnsVariant(review, { hook: mood, product: mood });
    expect(v.intent).toBe("review");
    expect(v.monetization).toEqual(review.monetization);
    expect(v.scenes.at(-1)).toMatchObject({ variant: "profile", narration: [{ say: CTA_SNS }] });
    expect(v.scenes.slice(0, 4)).toEqual(review.scenes.slice(0, 4));
  });
});
