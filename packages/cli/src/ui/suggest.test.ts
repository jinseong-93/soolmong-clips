// 사진 분류 제안 정리 테스트 — 파일 종류·카테고리·제품명 목록에 맞지 않는 제안은 건너뛰기로.
import { describe, expect, it } from "vitest";
import type { InboxManifest } from "./photos.ts";
import { normalizeSuggestions, thumbUrl } from "./suggest.ts";

const m = (category: InboxManifest["category"]): InboxManifest => ({
  postId: "1", title: "t", category, images: ["img-01.png", "img-02.png", "shop-01.png"].map((file) => ({ file, origin: "https://example.com/x", caption: null, sha256: "a".repeat(64) })),
});
const s = (file: string, kind: "photo" | "mood" | "shopping" | "block" | "skip", product = "") => ({ file, kind, product, reason: "r" });

describe("normalizeSuggestions", () => {
  it("허용 값만 남기고, 목록 밖 제품명은 비운다", () => {
    const out = normalizeSuggestions([s("img-01.png", "photo", "가무치 소주 25도"), s("img-02.png", "shopping"), s("shop-01.png", "shopping", "모르는 제품"), s("nope.png", "mood")], m("traditional"), ["가무치 소주 25도"]);
    expect(out.map((x) => [x.file, x.kind, x.product])).toEqual([
      ["img-01.png", "photo", "가무치 소주 25도"],
      ["img-02.png", "skip", ""],
      ["shop-01.png", "shopping", ""],
    ]);
  });

  it("전통주가 아니면 판매처 이미지를 고르지 않는다", () => {
    expect(normalizeSuggestions([s("shop-01.png", "shopping")], m("whisky"), [])[0]!.kind).toBe("skip");
  });
});

describe("thumbUrl", () => {
  it("블로그 사진은 w966, 판매처 사진은 w640", () => {
    expect(thumbUrl("https://mblogthumb-phinf.pstatic.net/a.png")).toBe("https://mblogthumb-phinf.pstatic.net/a.png?type=w966");
    expect(thumbUrl("https://shop-phinf.pstatic.net/a.png")).toBe("https://shop-phinf.pstatic.net/a.png?type=w640");
  });
});
