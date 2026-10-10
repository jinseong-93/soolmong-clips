// 스키마 계약 테스트 — 게이지 값, 이미지 경로, 수익 분기 규칙.
import { describe, expect, it } from "vitest";
import { ClipScript, DatasheetItem, GaugeValue, ImageSlot } from "./index.ts";

describe("GaugeValue", () => {
  it("0.5 단위 0~5 만 받는다", () => {
    expect(GaugeValue.safeParse(4.5).success).toBe(true);
    expect(GaugeValue.safeParse(0).success).toBe(true);
    expect(GaugeValue.safeParse(4.3).success).toBe(false);
    expect(GaugeValue.safeParse(5.5).success).toBe(false);
  });
});

describe("DatasheetItem", () => {
  it("value 와 text 중 하나만 허용한다", () => {
    expect(DatasheetItem.safeParse({ label: "당도", value: 3 }).success).toBe(true);
    expect(DatasheetItem.safeParse({ label: "노즈", text: "체리, 바닐라" }).success).toBe(true);
    expect(DatasheetItem.safeParse({ label: "당도", value: 3, text: "x" }).success).toBe(false);
    expect(DatasheetItem.safeParse({ label: "당도" }).success).toBe(false);
  });
});

describe("ImageSlot", () => {
  it("library/ 하위만 허용한다", () => {
    expect(ImageSlot.safeParse({ source: "mood", ref: "library/mood/wine/a.png", motion: "zoom-in" }).success).toBe(true);
    expect(ImageSlot.safeParse({ source: "photo", ref: "/tmp/a.png", motion: "static" }).success).toBe(false);
    expect(ImageSlot.safeParse({ source: "photo", ref: "library/../posts/a.png", motion: "static" }).success).toBe(false);
  });

  it("text_card 는 ref 가 없어야 하고 나머지는 ref 가 필요하다", () => {
    expect(ImageSlot.safeParse({ source: "text_card", motion: "static" }).success).toBe(true);
    expect(ImageSlot.safeParse({ source: "text_card", ref: "library/mood/a.png", motion: "static" }).success).toBe(false);
    expect(ImageSlot.safeParse({ source: "mood", motion: "static" }).success).toBe(false);
  });
});

describe("ClipScript 수익 분기", () => {
  const say = [{ say: "테스트" }];
  const base = (category: "whisky" | "traditional", intent: "review" | "store_pick", shopping: boolean) => ({
    version: 1,
    source: { postId: "224411225043", url: "https://m.blog.naver.com/soolmong/224411225043", category },
    intent,
    template: "card-v1",
    monetization: shopping
      ? { mode: "shopping_tag", productTagHint: "진도홍주 루비콘 40도 700ml" }
      : { mode: "blog_link", blogUrl: "https://blog.naver.com/soolmong/224411225043" },
    scenes: [
      { id: "s1", kind: "hook", narration: say, headline: "훅", bg: { source: "text_card", motion: "static" } },
      {
        id: "s2",
        kind: "product",
        narration: say,
        nickname: "붉은 증류주",
        name: "진도아리랑 홍주",
        positioning: "지초로 빚은 40도",
        image: { source: "text_card", motion: "static" },
      },
      { id: "s3", kind: "datasheet", narration: say, items: [{ label: "부드러움", value: 2.5 }] },
      { id: "s4", kind: "cta", narration: say, variant: shopping ? "shopping" : "blog" },
    ],
    meta: { title: "진도아리랑 홍주", description: "설명", tags: ["술몽"] },
  });

  it("전통주 store_pick + shopping_tag 는 통과한다", () => {
    expect(ClipScript.safeParse(base("traditional", "store_pick", true)).success).toBe(true);
  });

  it("전통주라도 링크가 없으면 review + blog_link 로 통과한다", () => {
    expect(ClipScript.safeParse(base("traditional", "review", false)).success).toBe(true);
  });

  it("위스키에 shopping_tag 를 달면 거부한다", () => {
    expect(ClipScript.safeParse(base("whisky", "store_pick", true)).success).toBe(false);
  });

  it("CTA variant 가 monetization 과 다르면 거부한다", () => {
    const s = base("traditional", "store_pick", true);
    s.scenes[3] = { id: "s4", kind: "cta", narration: say, variant: "blog" };
    expect(ClipScript.safeParse(s).success).toBe(false);
  });
});
