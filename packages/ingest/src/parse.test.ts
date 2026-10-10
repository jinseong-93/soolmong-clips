// 파서 회귀 테스트 — fixtures/ 7개 글을 사람이 대조한 기댓값(fixtures/expected/)과 비교합니다.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parsePost, ParseError } from "./parse.ts";

const FIXTURES = join(import.meta.dirname, "../../../fixtures");
const index = JSON.parse(readFileSync(join(FIXTURES, "index.json"), "utf8")) as { posts: { postId: string; title: string }[] };

type Expected = {
  category: string;
  experienced: boolean;
  hasDisclosure: boolean;
  products: unknown[];
  tips: { title: string; bullets: string[] }[]; // bullets 는 각 불릿의 앞부분
  hashtags: string[];
  shoppingLinks: string[];
};

describe.each(index.posts)("$postId $title", ({ postId }) => {
  const post = parsePost(readFileSync(join(FIXTURES, `${postId}.html`), "utf8"));
  const expected = JSON.parse(readFileSync(join(FIXTURES, "expected", `${postId}.json`), "utf8")) as Expected;

  it("글 정보", () => {
    expect(post.postId).toBe(postId);
    expect(post.url).toBe(`https://blog.naver.com/soolmong/${postId}`);
    expect(post.category).toBe(expected.category);
    expect(post.experienced).toBe(expected.experienced);
    expect(post.hasDisclosure).toBe(expected.hasDisclosure);
  });

  it("제품명·별명·포지셔닝·한줄평·데이터시트", () => {
    expect(post.products).toEqual(expected.products);
  });

  it("꿀팁", () => {
    expect(post.tips.map((t) => t.title)).toEqual(expected.tips.map((t) => t.title));
    for (const [i, tip] of expected.tips.entries()) {
      const bullets = post.tips[i]!.bullets;
      expect(bullets).toHaveLength(tip.bullets.length);
      tip.bullets.forEach((head, j) => expect(bullets[j]).toMatch(new RegExp(`^${RegExp.escape(head)}`)));
    }
  });

  it("해시태그", () => {
    expect(post.hashtags).toEqual(expected.hashtags);
  });

  it("쇼핑커넥트 링크", () => {
    expect(post.shoppingLinks.map((l) => l.url)).toEqual(expected.shoppingLinks);
  });
});

describe("쇼핑커넥트 판매처 이미지", () => {
  it("oglink 썸네일 프록시에서 판매처 원본 주소를 꺼낸다", () => {
    const post = parsePost(readFileSync(join(FIXTURES, "224423759599.html"), "utf8"));
    expect(post.shoppingLinks[0]).toEqual({
      url: "https://naver.me/xEXdhgGd",
      label: "진맥소주 40도 500ml 안동 맹개마을 통밀 증류주",
      ogImage: "https://shop-phinf.pstatic.net/20230314_124/1678720710166Wu1J1_PNG/79856543921788865_2132131759.png",
    });
  });
});

describe("데이터시트 이상 입력", () => {
  // 최소 HTML: 글 머리 + 데이터시트 인용구 하나
  const page = (lines: string[]) => `
    <meta property="og:url" content="https://blog.naver.com/soolmong/224000000001"/>
    <meta property="og:title" content="[와인] 테스트 와인"/>
    <div class="se-main-container">
      <div class="se-component se-quotation">${lines.map((l) => `<p class="se-text-paragraph">${l}</p>`).join("")}</div>
    </div>`;

  it("★ 이 있으면 파싱 오류", () => {
    expect(() => parsePost(page(["📝 술몽 데이터시트: 테스트", "· 당도: ★★★☆☆"]))).toThrow(ParseError);
    expect(() => parsePost(page(["📝 술몽 데이터시트: 테스트", "· 당도: ●●●★○"]))).toThrow(/★/);
  });

  it("게이지가 5칸이 아니면 파싱 오류", () => {
    expect(() => parsePost(page(["📝 술몽 데이터시트: 테스트", "· 당도: ●●●○"]))).toThrow(/5칸/);
  });

  it("서술형 데이터시트(와인 심화형)는 text 로 읽는다", () => {
    const post = parsePost(page(["📝 술몽 데이터시트: 테스트", "· 노즈: 체리, 바닐라", "· 팔레트: 부드러운 탄닌", "· 피니시: 길고 따뜻함"]));
    expect(post.products[0]!.datasheet).toEqual({
      title: "술몽 데이터시트: 테스트",
      kind: "text",
      items: [
        { label: "노즈", text: "체리, 바닐라" },
        { label: "팔레트", text: "부드러운 탄닌" },
        { label: "피니시", text: "길고 따뜻함" },
      ],
    });
  });

  it("지원하지 않는 머리말([꿀팁] 등)은 파싱 오류", () => {
    expect(() => parsePost(page(["📝 술몽 데이터시트: 테스트", "· 당도: ●●●○○"]).replace("[와인]", "[꿀팁]"))).toThrow(/머리말/);
  });
});
