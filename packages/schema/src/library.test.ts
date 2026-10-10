// 라이브러리 목록 검증 — library/index.json·blocked.json 이 계약을 지키는지 봅니다.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BlockedList, LibraryIndex } from "./index.ts";

const LIBRARY = join(import.meta.dirname, "../../../library");
const index = LibraryIndex.parse(JSON.parse(readFileSync(join(LIBRARY, "index.json"), "utf8")));
const blocked = BlockedList.parse(JSON.parse(readFileSync(join(LIBRARY, "blocked.json"), "utf8")));

describe("library", () => {
  it("파일 경로와 해시가 겹치지 않는다", () => {
    expect(new Set(index.images.map((i) => i.file)).size).toBe(index.images.length);
    expect(new Set(index.images.map((i) => i.sha256)).size).toBe(index.images.length);
  });

  it("금지 목록에 있는 이미지는 라이브러리에 없다", () => {
    const banned = new Set(blocked.images.map((b) => b.sha256));
    expect(index.images.filter((i) => banned.has(i.sha256))).toEqual([]);
  });

  it("폴더와 종류가 맞고, 실물·판매처 사진에는 제품명이 있다", () => {
    for (const img of index.images) {
      const dir = { photo: "photos", mood: "mood", shopping: "shopping" }[img.kind];
      expect(img.file.startsWith(`library/${dir}/`), img.file).toBe(true);
      if (img.kind !== "mood") expect(img.product, img.file).toBeDefined();
    }
  });

  it("판매처 이미지는 상품 태그를 다는 전통주에만 있다", () => {
    expect(index.images.filter((i) => i.kind === "shopping" && i.category !== "traditional")).toEqual([]);
  });
});
