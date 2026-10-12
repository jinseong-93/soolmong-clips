// 대시보드 데이터 테스트 — post-list md 파싱, upload.md 섹션 파싱, 업로드 기록 갱신.
import { ClipScript, PostData } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { buildUploadMd, DISCLOSURE } from "../upload.ts";
import { parsePostList, parseUploadMd, setUpload } from "./data.ts";

describe("parsePostList", () => {
  const md = [
    "| No. | 제목 | 등록일 | 조회수 | 💰 | URL |",
    "|---|---|---|---|---|---|",
    "| 03 | 5만원 이하 가성비 위스키 | 2026.01.23 | 466 | 💰 | https://blog.naver.com/soolmong/224156997089 |",
    "| 25 | 조니워커 라벨 계급도 | 2026.04.06 | 1,008 | | https://blog.naver.com/soolmong/224242292311 |",
    "",
    "| 순위 | 글 | 조회수 | 유형 |",
    "| 1 | 38 싱글몰트 입문 삼대장 | 1,273 | 입문 가이드 |",
  ].join("\n");

  it("글 표 줄만 읽고, 조회수 쉼표·💰 표시를 처리한다", () => {
    expect(parsePostList(md)).toEqual([
      { no: 3, postId: "224156997089", title: "5만원 이하 가성비 위스키", date: "2026-01-23", views: 466, shoppingConnect: true },
      { no: 25, postId: "224242292311", title: "조니워커 라벨 계급도", date: "2026-04-06", views: 1008, shoppingConnect: false },
    ]);
  });
});

describe("parseUploadMd", () => {
  const post = PostData.parse({
    version: 1, postId: "224423759599", url: "https://m.blog.naver.com/soolmong/224423759599", title: "안동 진맥소주",
    category: "traditional", products: [{ name: "안동 진맥소주 40도" }], tips: [], hashtags: ["술몽"], images: [],
    shoppingLinks: [{ url: "https://naver.me/xEXdhgGd" }], experienced: true, hasDisclosure: true,
  });
  const script = (mode: "shopping" | "blog") => ClipScript.parse({
    version: 1, source: { postId: post.postId, url: "https://blog.naver.com/soolmong/224423759599", category: "traditional" },
    intent: mode === "shopping" ? "store_pick" : "review", template: "card-v1",
    monetization: mode === "shopping" ? { mode: "shopping_tag", productTagHint: "안동 진맥소주 40도" } : { mode: "blog_link", blogUrl: "https://blog.naver.com/soolmong/224423759599" },
    scenes: [
      { id: "s1", kind: "hook", headline: "h", bg: { source: "text_card", motion: "zoom-in" }, narration: [{ say: "a" }] },
      { id: "s2", kind: "product", nickname: "n", name: "안동 진맥소주 40도", positioning: "p", image: { source: "text_card", motion: "pan-left" }, narration: [{ say: "b" }] },
      { id: "s3", kind: "verdict", label: "술몽's 한줄평", text: "t", narration: [{ say: "c" }] },
      { id: "s4", kind: "datasheet", items: [{ label: "x", value: 4 }], narration: [{ say: "d", cue: "gauge:0" }] },
      { id: "s5", kind: "cta", variant: mode, narration: [{ say: "e" }] },
    ],
    meta: { title: "제목", description: "요약 한 줄", tags: ["진맥소주", "술몽"] },
  });
  const sections = parseUploadMd(buildUploadMd(post, script("shopping"), script("blog")));

  it("buildUploadMd 의 네 플랫폼 섹션을 모두 읽는다", () => {
    expect(Object.keys(sections)).toEqual(["naver", "youtube", "instagram", "tiktok"]);
    expect(sections.naver!.video).toBe("out.mp4");
    expect(sections.tiktok!.video).toBe("sns/out.mp4");
  });

  it("### 항목을 복사할 칸으로 나눈다 (네이버 설명 첫 줄은 대가성 문구)", () => {
    expect(sections.naver!.fields.map((f) => f.label)).toEqual(["제목", "설명", "태그", "상품 태그 (수동 연결)"]);
    expect(sections.naver!.fields[1]!.text.split("\n")[0]).toBe(DISCLOSURE);
    expect(sections.youtube!.fields.map((f) => f.label)).toEqual(["제목", "설명", "태그"]);
    expect(sections.youtube!.fields[1]!.text).toContain("#Shorts");
    expect(sections.instagram!.fields.map((f) => f.label)).toEqual(["캡션"]);
  });
});

describe("setUpload", () => {
  const r = { postId: "1", platform: "youtube" as const, url: "https://youtu.be/a", date: "2026-10-12" };
  it("같은 글·플랫폼 기록은 바꾸고, url 이 비면 지운다", () => {
    const once = setUpload([], r);
    expect(setUpload(once, { ...r, url: "https://youtu.be/b" })).toEqual([{ ...r, url: "https://youtu.be/b" }]);
    expect(setUpload(once, { ...r, platform: "tiktok" })).toHaveLength(2);
    expect(setUpload(once, { ...r, url: "" })).toEqual([]);
  });
});
