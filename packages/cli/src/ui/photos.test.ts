// 사진 확인 화면 테스트 — 이미지 크기 읽기, 등록 계획(폴더·파일 이름·검사).
import { BlockedList, LibraryIndex } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { imageSize, inboxState, planRegistration, type InboxManifest } from "./photos.ts";

describe("imageSize", () => {
  it("png 헤더", () => {
    const b = Buffer.alloc(24);
    b.writeUInt32BE(0x89504e47, 0);
    b.writeUInt32BE(3024, 16);
    b.writeUInt32BE(4032, 20);
    expect(imageSize(b)).toEqual({ width: 3024, height: 4032 });
  });

  it("jpeg 는 앞 세그먼트를 건너뛰고 SOF 에서 읽는다", () => {
    const app0 = [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
    const sof0 = [0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0x00, 0x03, 0x00, 0x03];
    expect(imageSize(Buffer.from([0xff, 0xd8, ...app0, ...sof0, 0, 0]))).toEqual({ width: 768, height: 1024 });
  });

  it("모르는 형식은 멈춘다", () => {
    expect(() => imageSize(Buffer.alloc(32))).toThrow("이미지 크기");
  });
});

describe("planRegistration", () => {
  const sha = (n: number) => String(n).repeat(64).slice(0, 64);
  const m: InboxManifest = {
    postId: "224423759599", title: "진맥소주", category: "traditional", products: ["안동 진맥소주 40도"],
    images: [
      { file: "img-01.png", origin: "https://example.com/1.png", caption: null, sha256: sha(1) },
      { file: "img-02.png", origin: "https://example.com/2.png", caption: null, sha256: sha(2) },
      { file: "shop-01.png", origin: "https://example.com/s.png", caption: null, sha256: sha(3) },
    ],
  };
  const index = LibraryIndex.parse({ version: 1, images: [{
    file: "library/photos/andong-jinmaek-soju/224000000000-01.png", kind: "photo", postId: "224000000000", category: "traditional",
    product: "안동 진맥소주 40도", width: 1, height: 1, tags: [], status: "ok", origin: "https://example.com/0.png", sha256: sha(9),
  }] });
  const blocked = BlockedList.parse({ version: 1, images: [] });
  const size = { width: 3024, height: 4032 };
  const sizes = { "img-01.png": size, "img-02.png": size, "shop-01.png": size };

  it("종류별 폴더·파일 이름으로 등록하고, 같은 제품은 기존 폴더를 쓴다", () => {
    const r = planRegistration(m, [
      { file: "img-01.png", kind: "photo", product: "안동 진맥소주 40도" },
      { file: "img-02.png", kind: "mood" },
      { file: "shop-01.png", kind: "shopping", product: "새 제품" },
    ], index, blocked, sizes);
    expect(r.copies).toEqual([
      { from: "img-01.png", to: "library/photos/andong-jinmaek-soju/224423759599-01.png" },
      { from: "img-02.png", to: "library/mood/traditional/224423759599-02.png" },
      { from: "shop-01.png", to: "library/shopping/224423759599/224423759599-shop-01.png" },
    ]);
    expect(() => LibraryIndex.parse(r.index)).not.toThrow();
    expect(r.index.images[2]).not.toHaveProperty("product");
    expect(r.index.images.at(-1)).toMatchObject({ status: "ok", width: 3024, height: 4032, origin: "https://example.com/s.png" });
    expect(index.images).toHaveLength(1); // 입력은 바꾸지 않는다
  });

  it("금지는 blocked.json 에만 넣고, 이유가 필요하다", () => {
    const r = planRegistration(m, [{ file: "img-01.png", kind: "block", reason: "실존 라벨 AI 재현" }], index, blocked, {});
    expect(r.copies).toEqual([]);
    expect(r.blocked.images).toEqual([{ sha256: sha(1), origin: "https://example.com/1.png", postId: m.postId, reason: "실존 라벨 AI 재현" }]);
    expect(inboxState(m.images[0]!, r.index, r.blocked)).toEqual({ state: "blocked", reason: "실존 라벨 AI 재현" });
    expect(() => planRegistration(m, [{ file: "img-01.png", kind: "block", reason: " " }], index, blocked, {})).toThrow("금지 이유");
  });

  it("잘못된 선택은 멈춘다", () => {
    const plan = (c: Parameters<typeof planRegistration>[1], mm = m) => () => planRegistration(mm, c, index, blocked, sizes);
    expect(plan([{ file: "img-01.png", kind: "shopping", product: "x" }])).toThrow("판매처");
    expect(plan([{ file: "shop-01.png", kind: "photo", product: "x" }])).toThrow("판매처");
    expect(plan([{ file: "shop-01.png", kind: "shopping", product: "x" }], { ...m, category: "whisky" })).toThrow("전통주");
    expect(plan([{ file: "img-01.png", kind: "photo", product: "" }])).toThrow("제품명");
    expect(plan([{ file: "img-01.png", kind: "mood" }, { file: "img-01.png", kind: "mood" }])).toThrow("두 번");
    expect(plan([{ file: "img-01.png", kind: "mood" }], { ...m, category: null })).toThrow("카테고리");
    const registered = { ...m, images: [{ ...m.images[0]!, sha256: sha(9) }] };
    expect(plan([{ file: "img-01.png", kind: "mood" }], registered)).toThrow("이미");
  });
});
