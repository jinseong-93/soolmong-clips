// CLI 순수 부분 테스트 — 시작 단계 결정, upload.md(대가성 문구·이미지 출처·상품 태그).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClipScript, PostData } from "@soolmong/schema";
import { describe, expect, it } from "vitest";
import { clipName, exportFiles, safeName } from "./export.ts";
import { startStage } from "./stages.ts";
import { buildUploadMd, DISCLOSURE, imageCredits } from "./upload.ts";

describe("startStage", () => {
  const dir = mkdtempSync(join(tmpdir(), "clip-"));
  it("산출물이 빠진 첫 단계부터 시작한다", () => {
    expect(startStage(dir)).toBe("ingest");
    for (const f of ["post.json", "script.json", "audio.wav", "timing.json"]) writeFileSync(join(dir, f), "");
    expect(startStage(dir)).toBe("tts"); // SNS 버전 음성 없음
    mkdirSync(join(dir, "sns"));
    for (const f of ["sns/audio.wav", "props.json", "out.mp4", "sns/out.mp4", "upload.md"]) writeFileSync(join(dir, f), "");
    expect(startStage(dir)).toBeNull();
  });
  it("--from 은 그 단계부터 강제하고, 모르는 단계면 멈춘다", () => {
    expect(startStage(dir, "script")).toBe("script");
    expect(() => startStage(dir, "voice")).toThrow("--from");
  });
});

const post = PostData.parse({
  version: 1, postId: "224423759599", url: "https://m.blog.naver.com/soolmong/224423759599", title: "안동 진맥소주",
  category: "traditional", products: [{ name: "안동 진맥소주 40도" }], tips: [], hashtags: ["술몽"], images: [],
  shoppingLinks: [{ url: "https://naver.me/xEXdhgGd" }], experienced: true, hasDisclosure: true,
});
const scenes = (bg: string, img: string) => [
  { id: "s1", kind: "hook", headline: "h", bg: { source: bg, ...(bg === "text_card" ? {} : { ref: `library/${bg === "photo" ? "photos" : bg}/a.png` }), motion: "zoom-in" }, narration: [{ say: "a" }] },
  { id: "s2", kind: "product", nickname: "n", name: "안동 진맥소주 40도", positioning: "p", image: { source: img, ...(img === "text_card" ? {} : { ref: `library/${img}/b.png` }), motion: "pan-left" }, narration: [{ say: "b" }] },
  { id: "s3", kind: "verdict", label: "술몽's 한줄평", text: "t", narration: [{ say: "c" }] },
  { id: "s4", kind: "datasheet", items: [{ label: "x", value: 4 }], narration: [{ say: "d", cue: "gauge:0" }] },
];
const script = (mode: "shopping" | "blog", bg = "photo", img = "shopping") => ClipScript.parse({
  version: 1, source: { postId: post.postId, url: "https://blog.naver.com/soolmong/224423759599", category: mode === "shopping" ? "traditional" : "whisky" },
  intent: mode === "shopping" ? "store_pick" : "review", template: "card-v1",
  monetization: mode === "shopping" ? { mode: "shopping_tag", productTagHint: "안동 진맥소주 40도" } : { mode: "blog_link", blogUrl: "https://blog.naver.com/soolmong/224423759599" },
  scenes: [...scenes(bg, img), { id: "s5", kind: "cta", variant: mode, narration: [{ say: "e" }] }],
  meta: { title: "제목", description: "요약 한 줄", tags: ["진맥소주", "술몽"] },
});

const section = (md: string, name: string) => md.split(`## ${name}\n`)[1]!.split("\n## ")[0]!;

describe("buildUploadMd", () => {
  const naver = script("shopping");
  const sns = script("blog", "photo", "mood");

  it("네이버: 상품 태그 클립은 설명 첫 줄이 대가성 문구이고, 상품 태그 정보를 적는다", () => {
    const n = section(buildUploadMd(post, naver, sns), "네이버 클립");
    const desc = n.split("### 설명\n")[1]!.split("\n");
    expect(desc[0]).toBe(DISCLOSURE);
    expect(desc.slice(1, 4)).toEqual(["요약 한 줄", "https://blog.naver.com/soolmong/224423759599", "이미지 출처: 직접 촬영 / 제품 이미지: 마깨주 마켓 제공"]);
    expect(n).toContain("- 영상: `out.mp4`");
    expect(n).toContain("- 쇼핑커넥트 링크: https://naver.me/xEXdhgGd");
    expect(n).toContain("#진맥소주 #술몽");
  });

  it("SNS 섹션은 SNS 버전 영상을 쓰고, 대가성 문구·판매처 출처가 없다", () => {
    const md = buildUploadMd(post, naver, sns);
    for (const name of ["유튜브 쇼츠", "인스타그램 릴스", "틱톡"]) {
      const sec = section(md, name);
      expect(sec).toContain("- 영상: `sns/out.mp4`");
      expect(sec).not.toContain("수수료");
      expect(sec).not.toContain("판매처");
    }
    expect(section(md, "유튜브 쇼츠")).toContain("#Shorts #진맥소주 #술몽");
    expect(section(md, "인스타그램 릴스")).toContain("자세한 리뷰는 프로필 링크에서 확인하세요.");
    expect(section(md, "유튜브 쇼츠")).toContain("자세한 리뷰는 프로필 링크에서 확인하세요.");
    expect(section(md, "유튜브 쇼츠")).not.toContain("블로그: ");
    expect(section(md, "유튜브 쇼츠").split("### 태그\n")[1]!.trim()).toBe("진맥소주, 술몽");
    expect(section(md, "틱톡")).toContain("네이버에서 '술몽 블로그'를 검색하세요.");
    expect(section(md, "틱톡")).not.toContain("프로필 링크");
  });

  it("review 클립은 대가성 문구·상품 태그가 없고, SNS 섹션은 SNS 버전 영상을 쓴다", () => {
    const md = buildUploadMd({ ...post, category: "whisky", shoppingLinks: [] }, script("blog", "mood", "mood"), script("blog", "mood", "mood"));
    expect(md).not.toContain("수수료");
    expect(md).toContain("이미지 출처: AI 생성 이미지(분위기 컷)");
    expect(md).toContain("달지 않습니다");
    expect(section(md, "네이버 클립")).toContain("- 영상: `out.mp4`");
    expect(section(md, "틱톡")).toContain("- 영상: `sns/out.mp4`");
  });

  it("텍스트 카드만 쓰면 이미지 출처 줄이 없다", () => {
    expect(imageCredits(script("blog", "text_card", "text_card"))).toEqual([]);
  });
});

describe("clipName", () => {
  it("단독은 제품명, 2개는 vs, 3개는 가운뎃점", () => {
    const n = (...names: string[]) => clipName({ products: names.map((name) => ({ name })) });
    expect(n("일품진로")).toBe("일품진로");
    expect(n("산토리 가쿠빈", "짐빔 화이트")).toBe("산토리 가쿠빈 vs 짐빔 화이트");
    expect(n("A", "B", "C")).toBe("A·B·C");
  });
});

describe("exportFiles", () => {
  it("제품명으로 폴더·파일 이름을 만들고, 파일 이름에 못 쓰는 문자는 뺀다", () => {
    expect(exportFiles("안동 진맥소주 40도").map((f) => f.to)).toEqual([
      "안동 진맥소주 40도/안동 진맥소주 40도_네이버클립.mp4",
      "안동 진맥소주 40도/안동 진맥소주 40도_유튜브·인스타·틱톡.mp4",
      "안동 진맥소주 40도/안동 진맥소주 40도_업로드정보.md",
    ]);
    expect(safeName("A/B: 12년 \"한정\"")).toBe("A B 12년 한정");
  });
});
