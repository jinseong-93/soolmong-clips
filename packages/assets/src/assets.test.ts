// 이미지 슬롯 선택 테스트 — 우선순위, review·blocked 거부, store_pick 판매처 조건, 텍스트 카드 대체.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BlockedList, type LibraryImage, LibraryIndex } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { selectListSlots, selectSlots } from "./index.ts";

const root = join(import.meta.dirname, "../../..");
const index = LibraryIndex.parse(JSON.parse(readFileSync(join(root, "library/index.json"), "utf8")));
const blocked = BlockedList.parse(JSON.parse(readFileSync(join(root, "library/blocked.json"), "utf8")));
const none = BlockedList.parse({ version: 1, images: [] });

const img = (over: Partial<LibraryImage>): LibraryImage => ({
  file: "library/mood/whisky/x.jpg", kind: "mood", postId: "1", category: "whisky", width: 765, height: 1024,
  tags: [], status: "ok", origin: "https://example.com/x.jpg", sha256: "a".repeat(64), ...over,
});

describe("selectSlots — 실제 library", () => {
  it("진맥소주(store_pick): 실물 사진 두 장을 제품·훅에 쓴다 (4단계 샘플과 같음)", () => {
    const s = selectSlots({ postId: "224423759599", category: "traditional", storePick: true }, index, blocked);
    expect(s.product).toEqual({ source: "photo", ref: "library/photos/andong-jinmaek-soju/224423759599-01.png", motion: "pan-left" });
    expect(s.hook).toEqual({ source: "photo", ref: "library/photos/andong-jinmaek-soju/224423759599-02.png", motion: "zoom-in" });
  });

  it("수이진(review): 같은 글 무드컷 두 장", () => {
    const s = selectSlots({ postId: "224317733873", category: "whisky", storePick: false }, index, blocked);
    expect(s.product.ref).toBe("library/mood/whisky/224317733873-01.jpg");
    expect(s.hook.ref).toBe("library/mood/whisky/224317733873-02.jpg");
  });

  it("진도홍주(store_pick): 사진이 없으면 판매처 이미지 → 같은 글 무드컷", () => {
    const s = selectSlots({ postId: "224411225043", category: "traditional", storePick: true }, index, blocked);
    expect(s.product.source).toBe("shopping");
    expect(s.hook.ref).toBe("library/mood/traditional/224411225043-01.png");
  });
});

describe("selectSlots — 규칙", () => {
  it("판매처 이미지는 store_pick 이 아니면 쓰지 않는다", () => {
    const lib = LibraryIndex.parse({ version: 1, images: [img({ kind: "shopping", file: "library/shopping/p/a.jpg", category: "traditional" })] });
    const s = selectSlots({ postId: "1", category: "traditional", storePick: false }, lib, none);
    expect(s.product).toEqual({ source: "text_card", motion: "static" });
  });

  it("status review 와 blocked 이미지는 고르지 않는다", () => {
    const lib = LibraryIndex.parse({ version: 1, images: [img({ status: "review" }), img({ sha256: "b".repeat(64), file: "library/mood/whisky/y.jpg" })] });
    const bl = BlockedList.parse({ version: 1, images: [{ sha256: "b".repeat(64), origin: "https://example.com/y.jpg", postId: "1", reason: "테스트" }] });
    const s = selectSlots({ postId: "1", category: "whisky", storePick: false }, lib, bl);
    expect(s.product.source).toBe("text_card");
    expect(s.hook.source).toBe("text_card");
  });

  it("같은 글 이미지가 없으면 같은 카테고리 공용 무드컷, 다른 카테고리는 쓰지 않는다", () => {
    const lib = LibraryIndex.parse({ version: 1, images: [
      img({ postId: "2", file: "library/mood/wine/w.jpg", category: "wine", sha256: "c".repeat(64) }),
      img({ postId: "3", file: "library/mood/whisky/z.jpg", sha256: "d".repeat(64) }),
    ] });
    const s = selectSlots({ postId: "1", category: "whisky", storePick: false }, lib, none);
    expect(s.product.ref).toBe("library/mood/whisky/z.jpg");
    expect(s.hook.source).toBe("text_card");
  });

  it("다른 글에서 최근 쓴 공용 무드컷은 고르지 않는다", () => {
    const lib = LibraryIndex.parse({ version: 1, images: [img({ postId: "3", file: "library/mood/whisky/z.jpg", sha256: "d".repeat(64) })] });
    const s = selectSlots({ postId: "1", category: "whisky", storePick: false, recentRefs: ["library/mood/whisky/z.jpg"] }, lib, none);
    expect(s.product.source).toBe("text_card");
  });
});

describe("selectListSlots", () => {
  const lib = LibraryIndex.parse({ version: 1, images: [
    img({ kind: "photo", file: "library/photos/a/1.png", postId: "1", product: "A", sha256: "1".repeat(64) }),
    img({ kind: "mood", file: "library/mood/whisky/1.jpg", postId: "1", sha256: "2".repeat(64) }),
  ] });

  it("제품 카드는 그 제품의 실물 사진, 없으면 텍스트. 훅은 실물 사진을 빼고 고른다", () => {
    const s = selectListSlots({ postId: "1", category: "whisky", storePick: false }, ["A", "B"], lib, none);
    expect(s.picks.map((p) => p.ref ?? p.source)).toEqual(["library/photos/a/1.png", "text_card"]);
    expect(s.hook.ref).toBe("library/mood/whisky/1.jpg");
  });
});
